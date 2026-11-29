import { render, publicBackend } from '../server-dist/entry-server.js';
import template from '../dist/index.html';
import { fetchCatalogue, HACK_FIELDS, type CatalogueConfig } from '../server/catalogue';
import { FEED_URL, HUB_URL, renderFeed } from '../server/discovery';
import { notifyPublication, type PublishingEnv } from './notify';
import { buildSlugIndex } from '../src/lib/slug';
import snapshots from '../server-dist/cloudflare-snapshots.json';

type Env = PublishingEnv & {
  ASSETS: Fetcher;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  DEPLOYMENT?: { id: string };
};

const htmlTemplate = template.replace(/<title>[\s\S]*?<\/title>/, '')
  .replace(/<meta\s+name="description"[\s\S]*?\/>/, '');
const xmlEscape = (value: string) => value.replace(/[&<>"']/g,
  char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!);

async function dynamicResponse(request: Request, config: CatalogueConfig, env: Env) {
  const url = new URL(request.url);
  const pathname = url.pathname;
  if (pathname === '/api/notify-discovery') return notifyPublication(request, config, env);
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' } });
  if (pathname === '/index.html') return new Response(null, { status: 301, headers: { Location: '/' + url.search } });

  if (pathname === '/feed.xml' || pathname === '/api/feed') {
    const rows = await fetchCatalogue('id,title,description,created_at', config);
    return new Response(renderFeed(rows), { headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'no-store',
      Link: `<${FEED_URL}>; rel="self", <${HUB_URL}>; rel="hub"`,
    } });
  }
  if (pathname === '/sitemap-hacks.xml' || pathname === '/api/sitemap-hacks') {
    const rows = await fetchCatalogue('id,title,created_at', config);
    const index = buildSlugIndex(rows.map(row => ({ id: String(row.id), title: row.title, createdAt: row.created_at })));
    const entries = rows.map(row => {
      const slug = index.get(String(row.id));
      if (!slug) return '';
      const date = row.created_at && Number.isFinite(Date.parse(row.created_at))
        ? `<lastmod>${new Date(row.created_at).toISOString().slice(0, 10)}</lastmod>` : '';
      return `<url><loc>https://www.pokesmith.com/hacks/${xmlEscape(slug)}</loc>${date}</url>`;
    });
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`, {
      headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300, s-maxage=300' },
    });
  }
  if (pathname.startsWith('/api/') || pathname.startsWith('/_render/') || /\.[a-zA-Z0-9]+$/.test(pathname)
    || pathname.startsWith('/assets/') || pathname.startsWith('/rom-patcher-js/') || pathname.startsWith('/webapp/')) {
    return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  const rows = pathname === '/' || /^\/hacks?(\/|$)/.test(pathname) ? await fetchCatalogue(HACK_FIELDS, config) : null;
  const snapshot = (snapshots.pages as Record<string, string>)[pathname];
  if (snapshot) {
    const hash = rows ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(rows)))))
      .map(byte => byte.toString(16).padStart(2, '0')).join('') : null;
    if (!rows || hash === snapshots.catalogueHash) {
      const saved = await env.ASSETS.fetch(new Request(new URL(snapshot, request.url)));
      if (saved.status === 200) return new Response(saved.body, { headers: {
        'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=300',
      } });
    }
  }
  const result = render(pathname + url.search, rows);
  if (result.location) return new Response(null, { status: result.status, headers: { Location: result.location, 'Cache-Control': 'public, max-age=300' } });
  const html = htmlTemplate.replace('</head>', `${result.head}</head>`)
    .replace('<div id="root"></div>', `<div id="root">${result.html}</div><script id="pokesmith-data" type="application/json">${result.data}</script>`);
  return new Response(html, { status: result.status, headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': result.status === 200 && !/^\/(admin|login)(\/|$)/.test(pathname) ? 'public, max-age=0, s-maxage=300' : 'no-store',
  } });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.hostname === 'pokesmith.com' || (url.hostname === 'www.pokesmith.com' && url.protocol !== 'https:')) {
      url.hostname = 'www.pokesmith.com';
      url.protocol = 'https:';
      return Response.redirect(url.href, 301);
    }
    const config = { origin: env.SUPABASE_URL || publicBackend.origin, key: env.SUPABASE_ANON_KEY || publicBackend.key };
    // Public responses always use the anon database key and never personalize
    // from cookies. Analytics cookies must not force every visitor to re-render.
    // Auth headers bypass caching, and admin/login/API responses are never shared.
    const cacheable = ['GET', 'HEAD'].includes(request.method)
      && !request.headers.has('Authorization')
      && !/^\/(admin|login|api)(\/|$)/.test(url.pathname) && url.pathname !== '/feed.xml';
    const cacheUrl = new URL(request.url);
    cacheUrl.search = '';
    // Old cached HTML must not refer to asset hashes from an earlier deployment.
    cacheUrl.searchParams.set('__pokesmith_build', env.DEPLOYMENT?.id || 'local');
    const cacheKey = new Request(cacheUrl, { method: 'GET' });
    try {
      let response = cacheable ? await caches.default.match(cacheKey) : undefined;
      if (!response) {
        response = await dynamicResponse(request, config, env);
        if (cacheable && response.status === 200 && response.headers.get('Cache-Control')?.includes('s-maxage=300')) {
          ctx.waitUntil(caches.default.put(cacheKey, response.clone()));
        }
      }
      return request.method === 'HEAD' ? new Response(null, response) : response;
    } catch (error) {
      console.error('Request unavailable:', error instanceof Error ? error.message : 'unknown error');
      return new Response(request.method === 'HEAD' ? null : 'PokeSmith is temporarily unavailable. Please try again shortly.', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '300' },
      });
    }
  },
} satisfies ExportedHandler<Env>;
