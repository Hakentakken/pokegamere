import { supabase } from "./supabase";
import type { PublicHack } from "./catalogue";
import { withCreatorHostedMedia } from "./catalogueMedia";

export const CATALOGUE_CHANGED_EVENT = "pokesmith:catalogue-changed";

const HACK_COLUMNS =
  "id, created_at, title, author, description, base_game, platform, status, rating, cover_image, download_link, download_links, screenshots, features";

/** Load the current public hack rows; the generated JSON remains the fallback. */
export async function getLiveHackCatalogue(): Promise<PublicHack[]> {
  const rows: PublicHack[] = [];
  const pageSize = 500;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("hacks")
      .select(HACK_COLUMNS)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw error;
    if (!Array.isArray(data)) throw new Error("Supabase returned an invalid hacks catalogue.");

    rows.push(...(data as PublicHack[]).map((row) => ({ ...withCreatorHostedMedia(row), detail_loaded: true })));
    if (data.length < pageSize) return rows;
  }
}

export function notifyCatalogueChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CATALOGUE_CHANGED_EVENT));
  }
}
