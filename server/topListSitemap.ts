import type { CatalogueConfig } from './catalogue';

type PublishedList = { slug: string; created_at?: string; updated_at?: string; is_published: boolean };

export async function fetchPublishedListRoutes(config: CatalogueConfig): Promise<PublishedList[]> {
  if (!config.origin || !config.key) throw new Error('Top list sitemap credentials are missing.');
  const rows: PublishedList[] = [];
  const pageSize = 500;
  for (let page = 0; page < 20; page++) {
    const url = new URL('/rest/v1/top_lists', config.origin);
    url.search = new URLSearchParams({
      select: 'slug,created_at,updated_at,is_published', is_published: 'eq.true',
      order: 'id.asc', limit: String(pageSize), offset: String(page * pageSize),
    }).toString();
    const response = await fetch(url, {
      headers: { apikey: config.key, Authorization: `Bearer ${config.key}` },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) throw new Error(`Published top lists unavailable (${response.status}).`);
    const batch: unknown = await response.json();
    if (!Array.isArray(batch)) throw new Error('Invalid published top list response.');
    rows.push(...batch);
    if (batch.length < pageSize) return rows;
  }
  throw new Error('Top list sitemap exceeded the pagination limit.');
}

export function withPublishedListRoutes(baseXml: string, lists: PublishedList[]) {
  // Replace the exported list entries so unpublished/deleted/renamed lists
  // disappear immediately, while static pages stay in the existing sitemap.
  const withoutLists = baseXml.replace(/\s*<url>\s*<loc>https:\/\/www\.pokesmith\.com\/top-5-10\/[^<]*<\/loc>[\s\S]*?<\/url>/g, '');
  const seen = new Set<string>();
  const entries = lists.filter(list => list.is_published === true && typeof list.slug === 'string' && list.slug.trim())
    .filter(list => !seen.has(list.slug) && !!seen.add(list.slug))
    .map(list => {
      const date = list.updated_at || list.created_at;
      const lastmod = date && Number.isFinite(Date.parse(date)) ? `<lastmod>${new Date(date).toISOString()}</lastmod>` : '';
      const slug = encodeURIComponent(list.slug).replace(/'/g, '%27');
      return `  <url><loc>https://www.pokesmith.com/top-5-10/${slug}</loc>${lastmod}</url>`;
    });
  return withoutLists.replace('</urlset>', `${entries.join('\n')}\n</urlset>`);
}
