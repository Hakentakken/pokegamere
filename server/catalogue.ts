import { withReviewedContent } from '../src/lib/catalogueContent.js';
import { withCreatorHostedMedia } from '../src/lib/catalogueMedia.js';
import type { PublicHack } from '../src/lib/catalogue';

export const HACK_FIELDS = 'id,title,created_at,author,description,base_game,platform,status,rating,cover_image,download_link,download_links,screenshots,features';
export const HACK_DETAIL_FIELDS = 'id,title,description,download_link,download_links,screenshots,features';
export type CatalogueConfig = { origin?: string; key?: string };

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
    signal: AbortSignal.timeout(15000),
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
  const rows = await queryHacks(fields, { order: 'created_at.desc,id.asc' }, config);
  const includeDescription = fields.split(',').includes('description');
  return rows.map((row) => withReviewedContent(withCreatorHostedMedia({
    ...row,
    description: includeDescription ? row.description || '' : '',
    download_link: '',
    download_links: [],
    screenshots: [],
    features: [],
  } as PublicHack)));
}

export async function fetchHackDetail(id: string, config?: CatalogueConfig): Promise<PublicHack | null> {
  const rows = await queryHacks(HACK_DETAIL_FIELDS, { id: `eq.${id}`, limit: '1' }, config);
  const row = rows[0];
  return row ? withReviewedContent(withCreatorHostedMedia(row)) : null;
}
