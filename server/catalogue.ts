import catalogueJson from '../public/data/catalogue.json' assert { type: 'json' };
import { withReviewedContent } from '../src/lib/catalogueContent.js';
import { withCreatorHostedMedia } from '../src/lib/catalogueMedia.js';
import type { PublicHack } from '../src/lib/catalogue';

export const HACK_FIELDS = 'id,title,created_at,author,description,base_game,platform,status,rating,cover_image,download_link,download_links,screenshots,features';
export const HACK_DETAIL_FIELDS = 'id,title,description,download_link,download_links,screenshots,features';
export type CatalogueConfig = { origin?: string; key?: string };
const fallbackCatalogues = new WeakSet<PublicHack[]>();
const CATALOGUE_RETRY_BACKOFF_MS = 15_000;
let catalogueRetryAt = 0;

export function isFallbackCatalogue(rows: PublicHack[]) {
  return fallbackCatalogues.has(rows);
}

function backendConfig(config?: CatalogueConfig): Required<CatalogueConfig> {
  const origin = config?.origin || process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const key = config?.key || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  if (!origin || !key) throw new Error('Supabase catalogue credentials are not configured.');
  return { origin: origin.replace(/\/$/, ''), key };
}

async function queryHacks(fields: string, filters: Record<string, string>, config?: CatalogueConfig) {
  const backend = backendConfig(config);
  const url = new URL('/rest/v1/hacks', backend.origin);
  url.searchParams.set('select', fields);
  for (const [key, value] of Object.entries(filters)) url.searchParams.set(key, value);
  const response = await fetch(url, {
    headers: { apikey: backend.key, Authorization: `Bearer ${backend.key}` },
    signal: AbortSignal.timeout(2500),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 400);
    throw new Error(`Supabase catalogue request failed (${response.status})${detail ? `: ${detail}` : ''}`);
  }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) throw new Error('Supabase returned an invalid catalogue response.');
  return rows as PublicHack[];
}

export async function fetchCatalogue(fields = HACK_FIELDS, config?: CatalogueConfig): Promise<PublicHack[]> {
  const includeDescription = fields.split(',').includes('description');
  let rows: PublicHack[];
  let usedFallback = false;
  if (Date.now() < catalogueRetryAt) {
    rows = catalogueJson.hacks as PublicHack[];
    usedFallback = true;
  } else {
    try {
      rows = await queryHacks(fields, { order: 'created_at.desc,id.asc' }, config);
      catalogueRetryAt = 0;
    } catch (error) {
      console.error('Live catalogue read failed; serving the last deployed catalogue snapshot.', error instanceof Error ? error.message : 'unknown error');
      catalogueRetryAt = Date.now() + CATALOGUE_RETRY_BACKOFF_MS;
      rows = catalogueJson.hacks as PublicHack[];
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
  } as PublicHack)));
  if (usedFallback) fallbackCatalogues.add(catalogue);
  return catalogue;
}

export async function fetchHackDetail(id: string, config?: CatalogueConfig): Promise<PublicHack | null> {
  const rows = await queryHacks(HACK_DETAIL_FIELDS, { id: `eq.${id}`, limit: '1' }, config);
  const row = rows[0];
  return row ? withReviewedContent(withCreatorHostedMedia(row)) : null;
}
