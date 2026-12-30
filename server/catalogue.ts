import catalogueJson from '../public/data/catalogue.json' assert { type: 'json' };
import { cardSummary, withReviewedContent } from '../src/lib/catalogueContent.js';
import { withCreatorHostedMedia } from '../src/lib/catalogueMedia.js';
import type { PublicHack } from '../src/lib/catalogue';

// Fetch descriptions for cards, then return summaries to listing and SSR clients.
// Description search and detail reads retain the full copy.
export const HACK_LISTING_FIELDS = 'id,title,created_at,updated_at,author,base_game,platform,status,rating,cover_image,description';
export const HACK_FIELDS = HACK_LISTING_FIELDS;
export const HACK_DETAIL_FIELDS = 'id,created_at,updated_at,title,author,description,base_game,platform,status,rating,cover_image,download_link,download_links,screenshots,features';
export const HACK_SEARCH_FIELDS = 'id,title,status,description';
export const HACK_SITEMAP_FIELDS = 'id,title,created_at,updated_at';
export const HACK_FEED_FIELDS = 'id,title,description,created_at';
export type CatalogueConfig = { origin?: string; key?: string; snapshotOnly?: boolean };
const fallbackCatalogues = new WeakSet<PublicHack[]>();
const snapshotHackIds = new Set((catalogueJson.hacks as PublicHack[]).map((hack) => String(hack.id)));
const CATALOGUE_RETRY_BACKOFF_MS = 5 * 60 * 1000;
const MAX_SNAPSHOT_AGE_MS = 7 * 24 * 60 * 60 * 1000;
let catalogueRetryAt = 0;

export function isFallbackCatalogue(rows: PublicHack[]) {
  return fallbackCatalogues.has(rows);
}

export function getCatalogueSnapshotCounts() {
  return catalogueJson.counts;
}
export function getCatalogueSnapshotUpdatedAt() {
  return catalogueJson.updatedAt;
}
export function hasCatalogueSnapshotHack(id: string) {
  return snapshotHackIds.has(id);
}
export function getFallbackCatalogueCacheControl() {
  const updatedAt = Date.parse(catalogueJson.updatedAt);
  const age = Date.now() - updatedAt;
  const ttl = Math.min(3600, Math.floor((MAX_SNAPSHOT_AGE_MS - age) / 1000));
  if (!Number.isFinite(updatedAt) || age > MAX_SNAPSHOT_AGE_MS || ttl < 1) return 'no-store';
  return `public, max-age=0, s-maxage=${ttl}`;
}

function backendConfig(config?: CatalogueConfig): { origin: string; key: string } {
  const origin = config?.origin || process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const key = config?.key || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  if (!origin || !key) throw new Error('Supabase catalogue credentials are not configured.');
  return { origin: origin.replace(/\/$/, ''), key };
}

function fallbackRows() {
  const updatedAt = Date.parse(catalogueJson.updatedAt);
  if (!Number.isFinite(updatedAt) || Date.now() - updatedAt > MAX_SNAPSHOT_AGE_MS) {
    throw new Error('The deployed catalogue snapshot is older than the seven-day stale-content limit.');
  }
  return catalogueJson.hacks as PublicHack[];
}

async function queryHacks(fields: string, filters: Record<string, string>, config?: CatalogueConfig) {
  const backend = backendConfig(config);
  const pageSize = filters.limit ? Number(filters.limit) : 500;
  const paged = !filters.limit;
  const rows: PublicHack[] = [];
  let offset = Number(filters.offset || 0);
  let pages = 0;
  const maxPages = 20;
  while (true) {
    const url = new URL('/rest/v1/hacks', backend.origin);
    url.searchParams.set('select', fields);
    for (const [key, value] of Object.entries(filters)) url.searchParams.set(key, value);
    if (paged) {
      url.searchParams.set('limit', String(pageSize));
      url.searchParams.set('offset', String(offset));
    }
    const response = await fetch(url, {
      headers: { apikey: backend.key, Authorization: `Bearer ${backend.key}` },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 400);
      throw new Error(`Supabase catalogue request failed (${response.status})${detail ? `: ${detail}` : ''}`);
    }
    const page: unknown = await response.json();
    if (!Array.isArray(page)) throw new Error('Supabase returned an invalid catalogue response.');
    rows.push(...page as PublicHack[]);
    if (!paged || page.length < pageSize) return rows;
    pages += 1;
    if (pages >= maxPages) throw new Error(`Supabase catalogue exceeded the ${maxPages}-page safety limit.`);
    offset += pageSize;
  }
}

export async function fetchCatalogue(fields = HACK_FIELDS, config?: CatalogueConfig): Promise<PublicHack[]> {
  const includeDescription = fields.split(',').includes('description');
  let rows: PublicHack[];
  let usedFallback = false;
  if (config?.snapshotOnly) {
    rows = fallbackRows();
    usedFallback = true;
  } else if (Date.now() < catalogueRetryAt) {
    rows = fallbackRows();
    usedFallback = true;
  } else {
    try {
      rows = await queryHacks(fields, { order: 'created_at.desc,id.asc' }, config);
      catalogueRetryAt = 0;
    } catch (error) {
      console.error('Live catalogue read failed; serving the last deployed catalogue snapshot.', error instanceof Error ? error.message : 'unknown error');
      catalogueRetryAt = Date.now() + CATALOGUE_RETRY_BACKOFF_MS;
      rows = fallbackRows();
      usedFallback = true;
    }
  }
  const catalogue = rows.map((row) => withReviewedContent(withCreatorHostedMedia({
    ...row,
    description: includeDescription ? row.description || '' : '',
    download_link: '',
    download_links: [],
    screenshots: [],
    features: [],
  } as PublicHack))).map(row => fields === HACK_LISTING_FIELDS
    ? { ...row, description: cardSummary(row.description) }
    : row);
  if (usedFallback) fallbackCatalogues.add(catalogue);
  return catalogue;
}

export async function fetchHackDetail(id: string, config?: CatalogueConfig): Promise<PublicHack | null> {
  if (config?.snapshotOnly) {
    const row = (catalogueJson.hacks as PublicHack[]).find((hack) => String(hack.id) === id);
    return row ? withReviewedContent(withCreatorHostedMedia(row)) : null;
  }
  const rows = await queryHacks(HACK_DETAIL_FIELDS, { id: `eq.${id}`, limit: '1' }, config);
  const row = rows[0];
  return row ? withReviewedContent(withCreatorHostedMedia(row)) : null;
}
