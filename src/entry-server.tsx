import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import App from './App';
import { CatalogueContext, catalogueIndex, type PublicHack } from './lib/catalogue';
import { SeoContext, SITE_URL, type SeoOptions } from './lib/seo';
import { findIdBySlug } from './lib/slug';
import { CheatsContext } from './lib/cheats';
import cheatsSnapshot from '../public/data/cheats/index.json';
import { PublishedRankingsContext, type TopListRecord } from './lib/topLists';

// This public credential is already exposed to browsers and remains governed
// by RLS. It is used for public catalogue reads, never as an admin secret.
export const publicBackend = {
  origin: import.meta.env.VITE_SUPABASE_URL as string,
  key: (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) as string,
};

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const safeJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

export function render(url: string, catalogue: PublicHack[] | null, rankings: TopListRecord[] | null = null) {
  const path = new URL(url, SITE_URL).pathname;
  const cheats = path.replace(/\/+$/, '') === '/cheats' ? cheatsSnapshot : null;
  const rows = catalogue || [];
  const index = catalogueIndex(rows);
  const detail = path.match(/^\/(hacks|hack)\/([^/]+)\/?$/);
  let status = 200;
  const isTopListDetail = /^\/top-5-10\/[^/]+\/?$/.test(path);
  if (detail) {
    let param: string;
    try { param = decodeURIComponent(detail[2]); }
    catch { param = ''; status = 400; }
    const id = status === 400 ? null : rows.find(h => h.id === param)?.id || findIdBySlug(index, rows, param);
    if (status !== 400 && !id) status = 404;
    else if (id && path !== `/hacks/${index.get(id)}`) return { status: 301, location: `/hacks/${index.get(id)}` };
  } else if (!isTopListDetail && !['/', '/hacks', '/top-5-10', '/cheats', '/emulators', '/qa', '/about', '/privacy', '/terms', '/contact', '/editorial', '/guides', '/login', '/admin'].includes(path)) status = 404;
  const seo: { current?: SeoOptions } = {};
  const html = renderToString(
    <SeoContext.Provider value={seo}>
      <CatalogueContext.Provider value={catalogue}>
        <CheatsContext.Provider value={cheats}>
          <PublishedRankingsContext.Provider value={rankings}>
            <StaticRouter location={url}><App /></StaticRouter>
          </PublishedRankingsContext.Provider>
        </CheatsContext.Provider>
      </CatalogueContext.Provider>
    </SeoContext.Provider>,
  );
  const meta = seo.current || { title: 'PokéSmith' };
  if (status === 404) {
    meta.title = 'Not found | PokéSmith';
    meta.robots = 'noindex, follow';
  }
  if (path === '/admin' || path === '/login') meta.robots = 'noindex, nofollow';
  const title = meta.title.endsWith('PokéSmith') ? meta.title : `${meta.title} | PokéSmith`;
  const canonical = new URL(meta.canonicalPath || path, SITE_URL).href;
  const head = `<title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(meta.description || '')}">
    <meta name="robots" content="${escapeHtml(meta.robots || 'index, follow')}">
    <link rel="canonical" href="${escapeHtml(canonical)}">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(meta.description || '')}">
    <meta property="og:url" content="${escapeHtml(canonical)}">
    <meta property="og:type" content="${escapeHtml(meta.ogType || 'website')}">
    <meta property="og:site_name" content="PokéSmith">
    <meta name="twitter:card" content="${meta.image ? 'summary_large_image' : 'summary'}">
    <meta name="twitter:title" content="${escapeHtml(title)}">
    <meta name="twitter:description" content="${escapeHtml(meta.description || '')}">
    ${meta.image ? `<meta property="og:image" content="${escapeHtml(meta.image)}"><meta name="twitter:image" content="${escapeHtml(meta.image)}">` : ''}
    ${meta.image && meta.imageAlt ? `<meta property="og:image:alt" content="${escapeHtml(meta.imageAlt)}"><meta name="twitter:image:alt" content="${escapeHtml(meta.imageAlt)}">` : ''}
    ${meta.jsonLd ? `<script id="pokesmith-jsonld" type="application/ld+json">${safeJson(meta.jsonLd)}</script>` : ''}
    ${cheats !== null ? `<script id="pokesmith-cheats" type="application/json">${safeJson(cheats)}</script>` : ''}
    ${rankings !== null ? `<script id="pokesmith-rankings" type="application/json">${safeJson(rankings)}</script>` : ''}`;
  return { status, html, head, data: safeJson(catalogue) };
}
