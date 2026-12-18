import { render, publicBackend } from '../server-dist/entry-server.js';
import template from '../dist/index.html';
import { fetchCatalogue, fetchHackDetail, HACK_FIELDS, isFallbackCatalogue, type CatalogueConfig } from '../server/catalogue';
import { FEED_URL, renderFeed } from '../server/discovery';
import { buildSlugIndex, findIdBySlug } from '../src/lib/slug';
import snapshots from '../server-dist/cloudflare-snapshots.json';
import { VoteGateway } from './voteGateway';
export { VoteGateway } from './voteGateway';

type Env = {
  ASSETS: Fetcher;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  VOTE_GATEWAY: DurableObjectNamespace;
  RATINGS_READ_LIMITER?: RateLimit;
  RATINGS_WRITE_LIMITER?: RateLimit;
  IMAGE_LIMITER?: RateLimit;
  SITE_PAGE_LIMITER?: RateLimit;
  DEPLOYMENT?: { id: string };
};

const htmlTemplate = template.replace(/<title>[\s\S]*?<\/title>/, '')
  .replace(/<meta\s+name="description"[\s\S]*?\/>/, '');
const xmlEscape = (value: string) => value.replace(/[&<>"']/g,
  char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!);

const IMAGE_CACHE_CONTROL = 'public, max-age=31536000, s-maxage=31536000, immutable';

function catalogueDigest(rows: object[]) {
  const stableRows = rows.map(row => Object.fromEntries(Object.entries(row).sort(([left], [right]) => left.localeCompare(right))));
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(stableRows)))
    .then(bytes => Array.from(new Uint8Array(bytes)).map(byte => byte.toString(16).padStart(2, '0')).join(''));
}

async function cachedImageResponse(request: Request, config: CatalogueConfig, env: Env, ctx: ExecutionContext) {
  const url = new URL(request.url);
  if (!config.origin) return new Response('Image service unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  const rawPath = url.pathname.slice('/img/'.length);
  const segments = rawPath.split('/');
  if (url.search || segments.length < 2 || segments[0] !== 'hacks') {
    return new Response('Invalid image path', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  let objectPath: string;
  try {
    const decoded = segments.map((segment) => decodeURIComponent(segment));
    if (decoded.some((segment) => !segment || segment === '.' || segment === '..' || segment.includes('\\') || segment.includes('/'))) {
      return new Response('Invalid image path', { status: 400, headers: { 'Cache-Control': 'no-store' } });
    }
    objectPath = decoded.map(encodeURIComponent).join('/');
  } catch {
    return new Response('Invalid image path', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const cacheKey = new Request(new URL(request.url), { method: 'GET' });
  const cached = await caches.default.match(cacheKey);
  if (cached) return cached;

  if (!env.VOTE_GATEWAY) return new Response('Image service unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  const budget = await env.VOTE_GATEWAY.get(env.VOTE_GATEWAY.idFromName('pokesmith-ratings-global-v1'))
    .fetch(new Request('https://vote-gateway/image-budget', { method: 'POST' }));
  if (!budget.ok) return new Response(budget.body, { status: budget.status, headers: budget.headers });

  const source = new URL(`/storage/v1/object/public/${objectPath}`, config.origin);
  const upstream = await fetch(source, { headers: { Accept: 'image/*' } });
  const contentType = upstream.headers.get('Content-Type') || '';
  if (!upstream.ok || !contentType.toLowerCase().startsWith('image/')) {
    if (upstream.status === 404) {
      const missing = new Response('Image unavailable', {
        status: 404,
        headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300', 'X-Content-Type-Options': 'nosniff' },
      });
      ctx.waitUntil(caches.default.put(cacheKey, missing.clone()));
      return missing;
    }
    return new Response('Image unavailable', { status: upstream.ok ? 502 : upstream.status, headers: { 'Cache-Control': 'no-store' } });
  }

  const headers = new Headers(upstream.headers);
  headers.set('Cache-Control', IMAGE_CACHE_CONTROL);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.delete('Set-Cookie');
  const response = new Response(upstream.body, { status: upstream.status, headers });
  ctx.waitUntil(caches.default.put(cacheKey, response.clone()));
  return response;
}

const API_JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
};
const API_ORIGIN = 'https://www.pokesmith.com';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_REACTIONS = new Set(['love', 'enjoy', 'meh', 'dislike']);

async function ratingsApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (url.hostname !== 'www.pokesmith.com' || url.search) return apiJson({ error: 'Not found.' }, 404);
  if (request.method !== 'GET' && request.method !== 'POST') {
    return apiJson({ error: 'Method not allowed.' }, 405, { Allow: 'GET, POST' });
  }

  const isRead = request.method === 'GET' && url.pathname === '/api/ratings/stats';
  const isWrite = request.method === 'POST' && url.pathname === '/api/ratings/vote';
  if (!isRead && !isWrite) return apiJson({ error: 'Not found.' }, 404);

  if (isRead) {
    const origin = request.headers.get('Origin');
    const fetchSite = request.headers.get('Sec-Fetch-Site');
    if ((origin && origin !== API_ORIGIN) || (fetchSite && fetchSite !== 'same-origin')) {
      return apiJson({ error: 'Request origin rejected.' }, 403);
    }
  }

  let body: Record<string, unknown> | undefined;
  if (isWrite) {
    if (request.headers.get('Origin') !== API_ORIGIN) return apiJson({ error: 'Request origin rejected.' }, 403);
    if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) {
      return apiJson({ error: 'Expected JSON.' }, 415);
    }
    const contentLength = Number(request.headers.get('Content-Length') || 0);
    if (contentLength > 1024) return apiJson({ error: 'Request is too large.' }, 413);
    let rawBody: string;
    try {
      rawBody = await readLimitedBody(request, 1024);
      body = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return apiJson({ error: 'Invalid request.' }, 400);
    }
    if (!isValidVote(body)) return apiJson({ error: 'Invalid vote.' }, 400);
  }

  const limiter = isRead ? env.RATINGS_READ_LIMITER : env.RATINGS_WRITE_LIMITER;
  if (limiter) {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const { success } = await limiter.limit({ key: ip });
    if (!success) return apiJson({ error: 'Too many requests. Please wait and try again.' }, 429, { 'Retry-After': '60' });
  }

  if (!env.VOTE_GATEWAY) return apiJson({ error: 'Ratings are temporarily unavailable.' }, 503);
  const id = env.VOTE_GATEWAY.idFromName('pokesmith-ratings-global-v1');
  const gateway = env.VOTE_GATEWAY.get(id);
  const forwarded = isRead
    ? new Request('https://vote-gateway/stats', { method: 'GET' })
    : new Request('https://vote-gateway/vote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  try {
    const response = await gateway.fetch(forwarded);
    return new Response(response.body, { status: response.status, headers: response.headers });
  } catch {
    return apiJson({ error: 'Ratings are temporarily unavailable.' }, 503, { 'Retry-After': '60' });
  }
}

async function readLimitedBody(request: Request, maxBytes: number): Promise<string> {
  if (!request.body) throw new Error('Missing body.');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error('Request body exceeds limit.');
    }
    chunks.push(value);
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { combined.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(combined);
}

function isValidVote(body: Record<string, unknown>): boolean {
  if (typeof body.hackId !== 'string' || !UUID_PATTERN.test(body.hackId)) return false;
  if (typeof body.voterId !== 'string' || !UUID_PATTERN.test(body.voterId)) return false;
  if (body.action === 'rating') return Number.isInteger(body.rating) && Number(body.rating) >= 1 && Number(body.rating) <= 5;
  if (body.action === 'reaction') return body.reaction === null || (typeof body.reaction === 'string' && VALID_REACTIONS.has(body.reaction));
  return false;
}

function apiJson(body: unknown, status: number, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...API_JSON_HEADERS, ...extraHeaders } });
}

async function dynamicResponse(request: Request, config: CatalogueConfig, env: Env, ctx: ExecutionContext) {
  const url = new URL(request.url);
  const pathname = url.pathname;
  if (pathname.startsWith('/api/ratings/')) return ratingsApi(request, env);
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' } });
  if (pathname === '/index.html') return new Response(null, { status: 301, headers: { Location: '/' + url.search } });
  if (pathname.startsWith('/img/')) {
    if (env.IMAGE_LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const { success } = await env.IMAGE_LIMITER.limit({ key: ip });
      if (!success) return new Response('Too many image requests. Please wait and try again.', { status: 429, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } });
    }
    return cachedImageResponse(request, config, env, ctx);
  }

  if (pathname === '/feed.xml' || pathname === '/api/feed') {
    const rows = await fetchCatalogue('id,title,description,created_at', config);
    return new Response(renderFeed(rows), { headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'no-store',
      Link: `<${FEED_URL}>; rel="self"`,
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
      headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=60' },
    });
  }
  if (pathname.startsWith('/api/') || pathname.startsWith('/_render/') || /\.[a-zA-Z0-9]+$/.test(pathname)
    || pathname.startsWith('/assets/') || pathname.startsWith('/rom-patcher-js/') || pathname.startsWith('/webapp/')) {
    return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  const rows = pathname === '/' || /^\/hacks?(\/|$)/.test(pathname) ? await fetchCatalogue(HACK_FIELDS, config) : null;
  const snapshot = (snapshots.pages as Record<string, string>)[pathname];
  if (snapshot) {
    const hash = rows ? await catalogueDigest(rows) : null;
    if (!rows || isFallbackCatalogue(rows) || hash === snapshots.catalogueHash) {
      const saved = await env.ASSETS.fetch(new Request(new URL(snapshot, request.url)));
      if (saved.status === 200) return new Response(saved.body, { headers: {
        'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=60',
      } });
    }
  }
  let renderRows = rows;
  const detailRoute = pathname.match(/^\/(?:hacks|hack)\/([^/]+)\/?$/);
  if (rows && detailRoute) {
    const param = decodeURIComponent(detailRoute[1]);
    const index = buildSlugIndex(rows.map(row => ({ id: String(row.id), title: row.title, createdAt: row.created_at })));
    const id = rows.some((row) => String(row.id) === param)
      ? param
      : findIdBySlug(index, rows.map(row => ({ id: String(row.id), title: row.title, createdAt: row.created_at })), param);
    if (id) {
      let detail: Awaited<ReturnType<typeof fetchHackDetail>> = null;
      try {
        detail = await fetchHackDetail(id, config);
      } catch (error) {
        console.error('Live hack detail read failed; trying the deployed detail snapshot.', error instanceof Error ? error.message : 'unknown error');
        const detailResponse = await env.ASSETS.fetch(new Request(new URL(`/data/hacks/${encodeURIComponent(id)}.json`, request.url)));
        if (detailResponse.ok) detail = await detailResponse.json() as Awaited<ReturnType<typeof fetchHackDetail>>;
        else throw error;
      }
      if (detail) renderRows = rows.map((row) => String(row.id) === id ? { ...row, ...detail, detail_loaded: true } : row);
    }
  }
  const result = render(pathname + url.search, renderRows);
  if (result.location) return new Response(null, { status: result.status, headers: { Location: result.location, 'Cache-Control': 'public, max-age=300' } });
  const html = htmlTemplate.replace('</head>', `${result.head}</head>`)
    .replace('<div id="root"></div>', `<div id="root">${result.html}</div><script id="pokesmith-data" type="application/json">${result.data}</script>`);
  return new Response(html, { status: result.status, headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': result.status === 200 && !/^\/(admin|login)(\/|$)/.test(pathname) ? 'public, max-age=0, s-maxage=60' : 'no-store',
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
    const pageRequest = ['GET', 'HEAD'].includes(request.method)
      && !url.pathname.startsWith('/api/')
      && !url.pathname.startsWith('/img/')
      && (!/\.[a-zA-Z0-9]+$/.test(url.pathname) || url.pathname === '/index.html' || url.pathname.startsWith('/_render/'));
    if (pageRequest && env.SITE_PAGE_LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const { success } = await env.SITE_PAGE_LIMITER.limit({ key: ip });
      if (!success) return new Response('Too many page requests. Please wait and try again.', { status: 429, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } });
    }
    const config = { origin: env.SUPABASE_URL || publicBackend.origin, key: env.SUPABASE_ANON_KEY || publicBackend.key };
    // Public catalogue content is fetched live and cached briefly at the edge.
    // Analytics cookies must not force every visitor to re-render. Authorization
    // requests bypass shared caching; admin/login/API responses are never shared.
    const cacheable = ['GET', 'HEAD'].includes(request.method)
      && !request.headers.has('Authorization')
      && !/^\/(admin|login|api|img)(\/|$)/.test(url.pathname) && url.pathname !== '/feed.xml';
    const cacheUrl = new URL(request.url);
    cacheUrl.search = '';
    // Old cached HTML must not refer to asset hashes from an earlier deployment.
    cacheUrl.searchParams.set('__pokesmith_build', env.DEPLOYMENT?.id || 'local');
    const cacheKey = new Request(cacheUrl, { method: 'GET' });
    try {
      let response = cacheable ? await caches.default.match(cacheKey) : undefined;
      if (!response) {
        response = await dynamicResponse(request, config, env, ctx);
        if (cacheable && response.status === 200 && response.headers.get('Cache-Control')?.includes('s-maxage=60')) {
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
