import { buildSlugIndex, findIdBySlug, type SlugRow } from "./slug";
import type { DownloadLinkOption } from "./downloadLinks";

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
  const data = await fetchJson<CatalogueData>("/catalogue.json");
  if (!Array.isArray(data.hacks) || !data.counts || !data.categories) {
    throw new Error("Static catalogue data has an invalid shape.");
  }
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
    const detail = await fetchJson<HackDetail>(`/hacks/${encodeURIComponent(id)}.json`);
    detailCache.set(id, detail);
    return detail;
  } catch (error) {
    if (error instanceof Error && error.message.includes("HTTP 404")) return null;
    throw error;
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

export function invalidate() {
  catalogueCache = null;
  cheatsCache = null;
  emulatorsCache = null;
  detailCache.clear();
  inFlight.clear();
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
