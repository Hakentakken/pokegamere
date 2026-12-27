import { supabase } from "./supabase";
import { isHttpDownloadUrl } from "./downloadLinks";
import { parseImageList } from "./imageList";
import { isImageRef } from "./imageUrl";
import { slugify } from "./slug";

export type TopListItem = {
  rank: number;
  title: string;
  description: string;
  cover_image: string;
  screenshots: string[];
  download_link: string;
  base_game?: string;
  platform?: string;
  honorable?: boolean;
};

export type TopListRecord = {
  id: string;
  created_at: string;
  updated_at?: string;
  title: string;
  slug: string;
  period_label: string;
  description: string;
  cover_image: string;
  items: TopListItem[];
  is_published: boolean;
};

export const TOP_LIST_COLUMNS =
  "id, created_at, updated_at, title, slug, period_label, description, cover_image, items, is_published";

/** True when Supabase reports that `public.top_lists` has not been created yet. */
export function isMissingTopListsTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; message?: unknown };
  const code = String(record.code ?? "");
  const message = String(record.message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    (message.includes("top_lists") && message.includes("does not exist")) ||
    (message.includes("top_lists") && message.includes("schema cache"))
  );
}

/** Builds a clean, URL-safe slug for a Top 5/10 list title. */
export function buildTopListSlug(title: string): string {
  return slugify(title) || `top-list-${Date.now().toString(36)}`;
}

/** Sorts ranked items ascending by `rank`, preserving original order on ties. */
export function sortTopListItems(items: TopListItem[]): TopListItem[] {
  return items
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => a.item.rank - b.item.rank || a.idx - b.idx)
    .map(({ item }) => item);
}

/** Safely parses a raw JSON/array `items` column into sorted `TopListItem[]`. */
export function parseTopListItems(raw: unknown): TopListItem[] {
  let source: unknown = raw;
  if (typeof source === "string") {
    try {
      source = JSON.parse(source);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(source)) return [];

  const parsed: TopListItem[] = [];
  source.forEach((entry, index) => {
    if (!entry || typeof entry !== "object") return;
    const record = entry as Record<string, unknown>;
    const title = typeof record.title === "string" ? record.title.trim() : "";
    if (!title) return;

    const rawRank = Number(record.rank);
    const rank = Number.isFinite(rawRank) && rawRank > 0 ? Math.round(rawRank) : index + 1;
    const description = typeof record.description === "string" ? record.description.trim() : "";
    const coverImage = typeof record.cover_image === "string" ? record.cover_image.trim() : "";
    const downloadLink = typeof record.download_link === "string" ? record.download_link.trim() : "";
    const baseGame = typeof record.base_game === "string" ? record.base_game.trim() : "";
    const platform = typeof record.platform === "string" ? record.platform.trim() : "";
    const honorable = Boolean(record.honorable);
    const screenshots = parseImageList(record.screenshots);

    parsed.push({
      rank,
      title,
      description,
      cover_image: coverImage && isImageRef(coverImage) ? coverImage : "",
      screenshots,
      download_link: downloadLink && isHttpDownloadUrl(downloadLink) ? downloadLink : "",
      base_game: baseGame || undefined,
      platform: platform || undefined,
      honorable: honorable || undefined,
    });
  });

  return sortTopListItems(parsed);
}

/** Splits a list's items into ranked entries and honorable mentions. */
export function splitTopListItems(items: TopListItem[]): {
  ranked: TopListItem[];
  honorable: TopListItem[];
} {
  const ranked: TopListItem[] = [];
  const honorable: TopListItem[] = [];
  for (const item of items) {
    if (item.honorable) honorable.push(item);
    else ranked.push(item);
  }
  return { ranked: sortTopListItems(ranked), honorable: sortTopListItems(honorable) };
}

/** Normalizes a Supabase row into a strongly typed `TopListRecord`. */
export function normalizeTopListRow(row: Record<string, unknown>): TopListRecord {
  return {
    id: String(row.id ?? ""),
    created_at: typeof row.created_at === "string" ? row.created_at : "",
    updated_at: typeof row.updated_at === "string" ? row.updated_at : undefined,
    title: typeof row.title === "string" ? row.title : "Untitled List",
    slug: typeof row.slug === "string" ? row.slug : "",
    period_label: typeof row.period_label === "string" ? row.period_label : "",
    description: typeof row.description === "string" ? row.description : "",
    cover_image: typeof row.cover_image === "string" ? row.cover_image : "",
    items: parseTopListItems(row.items),
    is_published: Boolean(row.is_published ?? true),
  };
}

/** Human-friendly badge label based on how many ranked games a list has. */
export function topListBadgeLabel(count: number): string {
  if (count === 5) return "TOP 5";
  if (count === 10) return "TOP 10";
  if (count > 0) return `TOP ${count}`;
  return "LIST";
}

/** Formats an ISO date string into a concise label like "Dec 2026". */
export function formatTopListDate(iso?: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

/** Fetches all published Top 5/10 lists for the public index page. */
export async function fetchPublishedTopLists(): Promise<TopListRecord[]> {
  const { data, error } = await supabase
    .from("top_lists")
    .select(TOP_LIST_COLUMNS)
    .eq("is_published", true)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data ?? []).map((row) => normalizeTopListRow(row as Record<string, unknown>));
}

/** Fetches one published Top 5/10 list by its slug (or UUID fallback). */
export async function fetchTopListBySlug(slug: string): Promise<TopListRecord | null> {
  const clean = slug.trim().toLowerCase();
  if (!clean) return null;

  const { data, error } = await supabase
    .from("top_lists")
    .select(TOP_LIST_COLUMNS)
    .eq("slug", clean)
    .eq("is_published", true)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return normalizeTopListRow(data as Record<string, unknown>);
}
