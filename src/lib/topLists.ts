import { supabase } from "./supabase";
import { createContext } from "react";
import { normalizeTopListRow, TOP_LIST_COLUMNS, type TopListRecord } from "./topListContent";
export * from "./topListContent";

export const PublishedRankingsContext = createContext<TopListRecord[] | null>(null);

/** Fetches all published Top 5/10 lists for the public index page. */
export async function fetchPublishedTopLists(): Promise<TopListRecord[]> {
  if (import.meta.env.POKESMITH_STATIC_READS) {
    const response = await fetch("/data/published-rankings.json");
    if (!response.ok) throw new Error("Published rankings are unavailable.");
    const rows: TopListRecord[] = await response.json();
    return rows.filter(row => row.is_published === true);
  }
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
  if (import.meta.env.POKESMITH_STATIC_READS) {
    return (await fetchPublishedTopLists()).find(row => row.slug === clean) ?? null;
  }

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
