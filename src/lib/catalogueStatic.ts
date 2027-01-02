import { buildSlugIndex, findIdBySlug, type SlugRow } from "./slug";
import type { DownloadLinkOption } from "./downloadLinks";
import { withReviewedContent } from "./catalogueContent";
import { withCreatorHostedMedia } from "./catalogueMedia";

export type HackCard = {
  id: string;
  created_at: string;
  updated_at?: string;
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
  created_at?: string;
  updated_at?: string;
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
let catalogueFetchedAt = 0;
let catalogueGeneration = 0;
let catalogueRetryAt = 0;
let cheatsCache: Cheat[] | null = null;
let emulatorsCache: Emulator[] | null = null;
const detailCache = new Map<string, { value: HackDetail; fetchedAt: number }>();
const CATALOGUE_TTL_MS = 5 * 60 * 1000;
const MAX_STALE_MS = 15 * 60 * 1000;
const DESCRIPTION_INDEX_TTL_MS = 5 * 60 * 1000;
type DescriptionIndexRow = { id: string; normalizedDescription: string };
let descriptionIndexCache: { rows: DescriptionIndexRow[]; fetchedAt: number } | null = null;
const MAX_DETAIL_CACHE_ENTRIES = 40;

const normalizeSearch = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

function fetchJson<T>(path: string): Promise<T> {
  let request = inFlight.get(path);
  if (!request) {
    request = fetch(path).then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${path}`);
      return response.json() as Promise<T>;
    });
    inFlight.set(path, request);
    void request.then(
      () => { if (inFlight.get(path) === request) inFlight.delete(path); },
      () => { if (inFlight.get(path) === request) inFlight.delete(path); },
    );
  }
  return request as Promise<T>;
}

function hasCatalogueShape(data: unknown): data is CatalogueData {
  if (!data || typeof data !== "object") return false;
  const candidate = data as Partial<CatalogueData>;
  return Array.isArray(candidate.hacks)
    && !!candidate.counts
    && typeof candidate.counts === "object"
    && !!candidate.categories
    && typeof candidate.categories === "object";
}

export async function getCatalogue(): Promise<CatalogueData> {
  if (catalogueCache && Date.now() - catalogueFetchedAt < CATALOGUE_TTL_MS) return catalogueCache;
  const lastGood = catalogueCache;
  const lastGoodAt = catalogueFetchedAt;
  const generation = catalogueGeneration;
  if (Date.now() < catalogueRetryAt) {
    if (lastGood && Date.now() - lastGoodAt < MAX_STALE_MS) return lastGood;
    throw new Error("The Cloudflare catalogue is temporarily unavailable; retry shortly.");
  }
  try {
    const data = await fetchJson<CatalogueData>(import.meta.env.POKESMITH_STATIC_READS ? "/data/catalogue.json" : "/api/catalogue");
    if (!hasCatalogueShape(data)) {
      throw new Error("Cloudflare catalogue data has an invalid shape.");
    }
    if (generation === catalogueGeneration) {
      catalogueCache = data;
      catalogueFetchedAt = Date.now();
      catalogueRetryAt = 0;
    }
    return data;
  } catch (apiError) {
    if (import.meta.env.POKESMITH_STATIC_READS) {
      if (generation === catalogueGeneration) catalogueRetryAt = Date.now() + 30_000;
      if (lastGood && Date.now() - lastGoodAt < MAX_STALE_MS) return lastGood;
      throw apiError;
    }
    // Local static previews do not run the Cloudflare Worker, and a Worker/API
    // outage should not block public detail pages when the bundled snapshot is
    // available. `/data/catalogue.json` is a public static asset, so this
    // fallback does not spend additional Worker or database requests.
    try {
      const snapshot = await fetchJson<CatalogueData>("/data/catalogue.json");
      if (!hasCatalogueShape(snapshot)) {
        throw new Error("Bundled catalogue snapshot has an invalid shape.");
      }
      if (generation === catalogueGeneration) {
        catalogueCache = snapshot;
        catalogueFetchedAt = Date.now();
        catalogueRetryAt = 0;
      }
      return snapshot;
    } catch (snapshotError) {
      if (generation === catalogueGeneration) catalogueRetryAt = Date.now() + 30 * 1000;
      if (generation === catalogueGeneration && lastGood && Date.now() - lastGoodAt < MAX_STALE_MS) {
        console.warn("Public catalogue unavailable; using the last in-memory catalogue.", apiError);
        return lastGood;
      }
      throw snapshotError;
    }
  }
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
  if (cached && Date.now() - cached.fetchedAt < CATALOGUE_TTL_MS) {
    detailCache.delete(id);
    detailCache.set(id, cached);
    return cached.value;
  }
  const generation = catalogueGeneration;
  try {
    const path = import.meta.env.POKESMITH_STATIC_READS
      ? `/data/hacks/${encodeURIComponent(id)}.json`
      : `/api/catalogue/${encodeURIComponent(id)}`;
    const data = await fetchJson<HackDetail>(path);
    if (data.id !== id) throw new Error("Unexpected catalogue detail ID.");
    const detail = withReviewedContent(withCreatorHostedMedia(data));
    if (generation === catalogueGeneration) {
      detailCache.set(id, { value: detail, fetchedAt: Date.now() });
      if (detailCache.size > MAX_DETAIL_CACHE_ENTRIES) {
        const oldestKey = detailCache.keys().next().value;
        if (oldestKey !== undefined) detailCache.delete(oldestKey);
      }
    }
    return detail;
  } catch (requestError) {
    if (generation === catalogueGeneration && cached && Date.now() - cached.fetchedAt < MAX_STALE_MS) {
      console.warn("Cloudflare hack detail unavailable; using the last in-memory public detail.", requestError);
      return cached.value;
    }
    if (import.meta.env.POKESMITH_STATIC_READS) {
      if (requestError instanceof Error && requestError.message.includes("HTTP 404")) return null;
      throw requestError;
    }
    try {
      const staticDetail = await fetchJson<HackDetail>(`/data/hacks/${encodeURIComponent(id)}.json`);
      if (!staticDetail || staticDetail.id !== id) throw new Error("Bundled hack detail did not match the requested ID.");
      const detail = withReviewedContent(withCreatorHostedMedia(staticDetail));
      if (generation === catalogueGeneration) {
        detailCache.set(id, { value: detail, fetchedAt: Date.now() });
        if (detailCache.size > MAX_DETAIL_CACHE_ENTRIES) {
          const oldestKey = detailCache.keys().next().value;
          if (oldestKey !== undefined) detailCache.delete(oldestKey);
        }
      }
      return detail;
    } catch {
      // Only a missing API record *and* missing bundled detail is a real 404.
      // A transient/stale Worker response must not turn a known catalogue card
      // into the public "Hack not found" page.
      if (requestError instanceof Error && requestError.message.includes("HTTP 404")) return null;
      throw requestError;
    }
  }
}

export async function searchDescriptionIds(query: string): Promise<string[]> {
  const normalizedQuery = normalizeSearch(query);
  if (!normalizedQuery) return [];

  let cache = descriptionIndexCache;
  if (!cache || Date.now() - cache.fetchedAt >= DESCRIPTION_INDEX_TTL_MS) {
    const response = import.meta.env.POKESMITH_STATIC_READS
      ? (await getHackCards()).map(row => ({ id: row.id, normalizedDescription: normalizeSearch(row.description || "") }))
      : await fetchJson<DescriptionIndexRow[]>("/api/catalogue/search-index");
    if (!Array.isArray(response) || response.some((row) =>
      !row || typeof row.id !== "string" || typeof row.normalizedDescription !== "string")) {
      throw new Error("Cloudflare returned an invalid description search index.");
    }
    cache = { rows: response, fetchedAt: Date.now() };
    descriptionIndexCache = cache;
  }
  return cache.rows
    .filter((row) => row.normalizedDescription.includes(normalizedQuery))
    .map((row) => row.id);
}

export async function getCheats(): Promise<Cheat[]> {
  if (cheatsCache) return cheatsCache;
  const rows = await fetchJson<Cheat[]>("/data/cheats/index.json");
  if (!Array.isArray(rows)) throw new Error("Static cheats data has an invalid shape.");
  cheatsCache = rows;
  return rows;
}

export async function getEmulators(): Promise<Emulator[]> {
  if (emulatorsCache) return emulatorsCache;
  const rows = await fetchJson<Emulator[]>("/data/emulators/index.json");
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
  catalogueGeneration++;
  catalogueCache = null;
  catalogueFetchedAt = 0;
  catalogueRetryAt = 0;
  detailCache.clear();
  descriptionIndexCache = null;
  for (const path of inFlight.keys()) {
    if (path === "/api/catalogue" || path.startsWith("/api/catalogue/")) inFlight.delete(path);
  }
  if (announce && typeof window !== "undefined") {
    window.dispatchEvent(new Event("pokesmith:catalogue-invalidated"));
  }
}

export function isCatalogueStale() {
  if (Date.now() < catalogueRetryAt) return false;
  return !catalogueCache || Date.now() - catalogueFetchedAt >= CATALOGUE_TTL_MS;
}

export const catalogueStatic = {
  getCatalogue,
  getHackCards,
  getCategoryCounts,
  getCounts,
  getHackDetail,
  searchDescriptionIds,
  getCheats,
  getEmulators,
  resolveSlugToId,
  invalidate,
  isCatalogueStale,
};
