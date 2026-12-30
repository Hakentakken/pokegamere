import { createContext, useContext } from 'react';
import { buildSlugIndex } from './slug';
import { withReviewedContent } from './catalogueContent';
import type { DownloadLinkOption } from './downloadLinks';

export type PublicHack = {
  id: string; title: string; created_at: string;
  updated_at?: string;
  author: string; description: string; base_game: string; platform: string;
  status: string; rating: number; cover_image: string; download_link: string;
  download_links?: DownloadLinkOption[];
  screenshots: unknown; features: unknown;
  /** True when all detail fields were loaded from Supabase or a detail snapshot. */
  detail_loaded?: boolean;
};

export type CatalogueCardRow = Pick<PublicHack,
  "id" | "title" | "created_at" | "author" | "description" | "base_game" | "platform" | "status" | "rating" | "cover_image"
>;

export type HackRecord = {
  id: string;
  slug?: string;
  title: string;
  author: string;
  rating: number;
  baseGame: string;
  platform: string;
  status: string;
  coverImage: string;
  description: string;
};

export const CatalogueContext = createContext<PublicHack[] | null>(null);
export const useCatalogue = () => useContext(CatalogueContext);
export const catalogueIndex = (rows: Pick<PublicHack, "id" | "title" | "created_at">[]) => buildSlugIndex(rows.map(row => ({ ...row, createdAt: row.created_at })));
export function catalogueCards(rows: CatalogueCardRow[]) {
  const index = catalogueIndex(rows);
  return rows.map(withReviewedContent).map(h => ({
    id: h.id, slug: index.get(h.id), title: h.title, author: h.author || '',
    description: h.description || '', rating: h.rating || 0, baseGame: h.base_game || '',
    platform: h.platform || '', status: h.status || '', coverImage: h.cover_image || '', createdAt: h.created_at,
  }));
}
