import { buildSlugIndex, findIdBySlug, type SlugRow } from "./slug";
import type { DownloadLinkOption } from "./downloadLinks";
import { supabase } from "./supabase";
import { withReviewedContent } from "./catalogueContent";
import { withCreatorHostedMedia } from "./catalogueMedia";

export type HackCard = {
  id: string;
  created_at: string;
  title: string;
  author: string;
  base_game: string;
  platform: string;
  status: string;
  rating: number;
  cover_image: string;
  description: string;
};

export type HackDetail = {
  id: string;
  title: string;
  description: string;
  download_link: string;
  download_links?: DownloadLinkOption[];
  screenshots: unknown;
  features: unknown;
};

export type CatalogueData = {
  updatedAt: string;
  counts: { hacks: number; cheats: number; emulators: number };
  categories: Record<string, number>;
  hacks: HackCard[];
};

export type Cheat = {
  id: string;
  title: string;
  game: string;
  code: string;
  description: string;
};

export type Emulator = {
  id: string;
  name: string;
  platform: string;
  description: string;
};

const inFlight = new Map<string, Promise<unknown>>();
let catalogueCache: CatalogueData | null = null;
let catalogueSnapshot: CatalogueData | null = null;
let cheatsCache: Cheat[] | null = null;
let emulatorsCache: Emulator[] | null = null;
const detailCache = new Map<string, HackDetail>();

function fetchJson<T>(path: string): Promise<T> {
  let request = inFlight.get(path);
  if (!request) {
    request = fetch(`/data${path}`).then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status} for /data${path}`);
      return response.json() as Promise<T>;
    });
    inFlight.set(path, request);
    void request.then(
      () => inFlight.delete(path),
      () => inFlight.delete(path),
    );
  }
  return request as Promise<T>;
}

export async function getCatalogue(): Promise<CatalogueData> {
  if (catalogueCache) return catalogueCache;
  let snapshot = catalogueSnapshot;
  try {
    snapshot = await fetchJson<CatalogueData>("/catalogue.json");
    if (!Array.isArray(snapshot.hacks) || !snapshot.counts || !snapshot.categories) {
      throw new Error("Static catalogue data has an invalid shape.");
    }
    catalogueSnapshot = snapshot;
  } catch {
    snapshot = catalogueSnapshot;
  }

  const { data: rows, error } = await supabase.from("hacks")
    .select("id,created_at,title,author,description,base_game,platform,status,rating,cover_image")
    .order("created_at", { ascending: false })
    .order("id", { ascending: true })
    .abortSignal(AbortSignal.timeout(5000));
  if (error) {
    if (snapshot) {
      console.warn("Live hack catalogue unavailable; using the last published snapshot.", error.message);
      catalogueCache = snapshot;
      return snapshot;
    }
    throw error;
  }

  const hacks = (rows || []).map((row) => withReviewedContent(withCreatorHostedMedia(row)));
  const categoryCounts = new Map<string, number>();
  for (const hack of hacks) {
    const name = String(hack.base_game || "").trim();
    if (name) categoryCounts.set(name, (categoryCounts.get(name) || 0) + 1);
  }
  const categories = Object.fromEntries([...categoryCounts]
    .sort(([left, leftCount], [right, rightCount]) => rightCount - leftCount || left.localeCompare(right)));
  const data: CatalogueData = {
    updatedAt: new Date().toISOString(),
    counts: { hacks: hacks.length, cheats: snapshot?.counts.cheats || 0, emulators: snapshot?.counts.emulators || 0 },
    categories,
    hacks,
  };
  catalogueCache = data;
  return data;
}

export async function getHackCards(): Promise<HackCard[]> {
  return (await getCatalogue()).hacks;
}

export async function getCategoryCounts(): Promise<Record<string, number>> {
  return (await getCatalogue()).categories;
}

export async function getCounts(): Promise<CatalogueData["counts"]> {
  return (await getCatalogue()).counts;
}

export async function getHackDetail(id: string): Promise<HackDetail | null> {
  const cached = detailCache.get(id);
  if (cached) return cached;
  try {
    const { data, error } = await supabase.from("hacks")
      .select("id,title,description,download_link,download_links,screenshots,features")
      .eq("id", id)
      .abortSignal(AbortSignal.timeout(5000))
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const detail = withReviewedContent(withCreatorHostedMedia(data)) as HackDetail;
    detailCache.set(id, detail);
    return detail;
  } catch (requestError) {
    try {
      const detail = await fetchJson<HackDetail>(`/hacks/${encodeURIComponent(id)}.json`);
      detailCache.set(id, detail);
      return detail;
    } catch (fallbackError) {
      if (fallbackError instanceof Error && fallbackError.message.includes("HTTP 404")) return null;
      throw requestError;
    }
  }
}

export async function getCheats(): Promise<Cheat[]> {
  if (cheatsCache) return cheatsCache;
  const rows = await fetchJson<Cheat[]>("/cheats/index.json");
  if (!Array.isArray(rows)) throw new Error("Static cheats data has an invalid shape.");
  cheatsCache = rows;
  return rows;
}

export async function getEmulators(): Promise<Emulator[]> {
  if (emulatorsCache) return emulatorsCache;
  const rows = await fetchJson<Emulator[]>("/emulators/index.json");
  if (!Array.isArray(rows)) throw new Error("Static emulators data has an invalid shape.");
  emulatorsCache = rows;
  return rows;
}

export async function resolveSlugToId(slug: string | null | undefined): Promise<string | null> {
  if (!slug) return null;
  const cards = await getHackCards();
  const rows: SlugRow[] = cards.map((hack) => ({
    id: hack.id,
    title: hack.title,
    createdAt: hack.created_at,
  }));
  return findIdBySlug(buildSlugIndex(rows), rows, slug);
}

export function invalidate(announce = true) {
  catalogueCache = null;
  catalogueSnapshot = null;
  cheatsCache = null;
  emulatorsCache = null;
  detailCache.clear();
  inFlight.clear();
  if (announce && typeof window !== "undefined") {
    window.dispatchEvent(new Event("pokesmith:catalogue-invalidated"));
  }
}

export const catalogueStatic = {
  getCatalogue,
  getHackCards,
  getCategoryCounts,
  getCounts,
  getHackDetail,
  getCheats,
  getEmulators,
  resolveSlugToId,
  invalidate,
};
