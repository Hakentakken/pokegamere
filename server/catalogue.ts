import catalogueJson from '../public/data/catalogue.json' assert { type: 'json' };
import { withReviewedContent } from '../src/lib/catalogueContent.js';
import { withCreatorHostedMedia } from '../src/lib/catalogueMedia.js';
import type { PublicHack } from '../src/lib/catalogue';

// Public rows are imported at build time from the committed static export.
// This module performs no Supabase requests, regardless of the caller.
export const HACK_FIELDS = 'id,title,created_at,author,description,base_game,platform,status,rating,cover_image,download_link,download_links,screenshots,features';
export type CatalogueConfig = { origin?: string };

type CardRow = (typeof catalogueJson.hacks)[number];

export async function fetchCatalogue(_fields = HACK_FIELDS, _config?: CatalogueConfig): Promise<PublicHack[]> {
  void _config;
  const includeDescription = _fields.split(',').includes('description');
  return catalogueJson.hacks.map((row: CardRow) => withReviewedContent(withCreatorHostedMedia({
    ...row,
    description: includeDescription ? row.description || '' : '',
    download_link: '',
    download_links: [],
    screenshots: [],
    features: [],
  } as PublicHack)));
}
