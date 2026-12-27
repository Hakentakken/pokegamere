import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import Screenshot from "./Screenshot";
import { isHttpDownloadUrl } from "../lib/downloadLinks";
import { DRIVE_PUBLIC_HINT, isImageRef } from "../lib/imageUrl";
import {
  buildTopListSlug,
  isMissingTopListsTableError,
  normalizeTopListRow,
  sortTopListItems,
  splitTopListItems,
  TOP_LIST_COLUMNS,
  topListBadgeLabel,
  type TopListItem,
  type TopListRecord,
} from "../lib/topLists";

type EditableItem = {
  rank: number;
  title: string;
  base_game: string;
  platform: string;
  description: string;
  cover_image: string;
  download_link: string;
};

const makeEmptyItem = (rank: number): EditableItem => ({
  rank,
  title: "",
  base_game: "",
  platform: "",
  description: "",
  cover_image: "",
  download_link: "",
});

const toEditableItems = (items: TopListItem[]): EditableItem[] =>
  sortTopListItems(items).map((item, idx) => ({
    rank: item.rank || idx + 1,
    title: item.title,
    base_game: item.base_game ?? "",
    platform: item.platform ?? "",
    description: item.description,
    cover_image: item.cover_image,
    download_link: item.download_link,
  }));

const inputCls = "input mt-2";
const labelCls = "type-overline mt-5 mb-1.5 block text-neutral-500";
const btnCls =
  "rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-oncolor transition duration-300 hover:bg-brand-600 hover:shadow-glow-sm active:translate-y-px";

export default function TopListsAdminTab({
  onCountChange,
}: {
  onCountChange?: (count: number) => void;
}) {
  const [lists, setLists] = useState<TopListRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [missingTable, setMissingTable] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Form state (used for both creating and editing)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [periodLabel, setPeriodLabel] = useState("");
  const [description, setDescription] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [isPublished, setIsPublished] = useState(true);
  const [items, setItems] = useState<EditableItem[]>([makeEmptyItem(1)]);
  const [honorableItems, setHonorableItems] = useState<EditableItem[]>([]);

  const loadLists = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    setMissingTable(false);
    try {
      const { data, error } = await supabase
        .from("top_lists")
        .select(TOP_LIST_COLUMNS)
        .order("created_at", { ascending: false });

      if (error) {
        if (isMissingTopListsTableError(error)) {
          setMissingTable(true);
          return;
        }
        setLoadError(error.message);
        return;
      }

      const normalized = (data ?? []).map((row) =>
        normalizeTopListRow(row as Record<string, unknown>),
      );
      setLists(normalized);
      onCountChange?.(normalized.length);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load Top 5/10 lists.");
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    void loadLists();
  }, [loadLists]);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setSlug("");
    setSlugTouched(false);
    setPeriodLabel("");
    setDescription("");
    setCoverImage("");
    setIsPublished(true);
    setItems([makeEmptyItem(1)]);
    setHonorableItems([]);
  };

  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (!slugTouched && !editingId) {
      setSlug(value.trim() ? buildTopListSlug(value) : "");
    }
  };

  const startEdit = (list: TopListRecord) => {
    setStatusMessage(null);
    setEditingId(list.id);
    setTitle(list.title);
    setSlug(list.slug);
    setSlugTouched(true);
    setPeriodLabel(list.period_label);
    setDescription(list.description);
    setCoverImage(list.cover_image);
    setIsPublished(list.is_published);
    const { ranked, honorable } = splitTopListItems(list.items);
    setItems(ranked.length > 0 ? toEditableItems(ranked) : [makeEmptyItem(1)]);
    setHonorableItems(toEditableItems(honorable));
    document.getElementById("top-list-editor")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const updateItem = (
    index: number,
    patch: Partial<EditableItem>,
  ) => {
    setItems((current) =>
      current.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  };

  const addItem = () => {
    setItems((current) => {
      const nextRank =
        current.reduce((max, item) => Math.max(max, Number(item.rank) || 0), 0) + 1;
      return [...current, makeEmptyItem(nextRank)];
    });
  };

  const removeItem = (index: number) => {
    setItems((current) => {
      const next = current.filter((_, idx) => idx !== index);
      return next.length > 0 ? next : [makeEmptyItem(1)];
    });
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    setItems((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const copy = [...current];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy.map((item, idx) => ({ ...item, rank: idx + 1 }));
    });
  };

  const autoNumberRanks = () => {
    setItems((current) => current.map((item, idx) => ({ ...item, rank: idx + 1 })));
  };

  const updateHonorable = (index: number, patch: Partial<EditableItem>) => {
    setHonorableItems((current) =>
      current.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    );
  };

  const addHonorable = () => {
    setHonorableItems((current) => [...current, makeEmptyItem(current.length + 1)]);
  };

  const removeHonorable = (index: number) => {
    setHonorableItems((current) =>
      current
        .filter((_, idx) => idx !== index)
        .map((item, idx) => ({ ...item, rank: idx + 1 })),
    );
  };

  const moveHonorable = (index: number, direction: -1 | 1) => {
    setHonorableItems((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const copy = [...current];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy.map((item, idx) => ({ ...item, rank: idx + 1 }));
    });
  };

  const validateEntries = (
    source: EditableItem[],
    honorable: boolean,
  ): { ok: true; items: TopListItem[] } | { ok: false; error: string } => {
    const label = honorable ? "Honorable mention" : "Ranked game";
    const cleaned: TopListItem[] = [];
    for (let i = 0; i < source.length; i++) {
      const item = source[i];
      const gameTitle = item.title.trim();
      const hasOtherData =
        item.description.trim() ||
        item.cover_image.trim() ||
        item.download_link.trim();

      if (!gameTitle && !hasOtherData) continue;
      if (!gameTitle) {
        return { ok: false, error: `${label} #${i + 1} is missing a title.` };
      }

      const cover = item.cover_image.trim();
      if (cover && !isImageRef(cover)) {
        return {
          ok: false,
          error: `Cover image URL for "${gameTitle}" is not a valid image link.`,
        };
      }

      const download = item.download_link.trim();
      if (download && !isHttpDownloadUrl(download)) {
        return {
          ok: false,
          error: `Download link for "${gameTitle}" must start with http:// or https://.`,
        };
      }

      const rankNum = honorable
        ? i + 1
        : Math.max(1, Math.round(Number(item.rank) || i + 1));

      cleaned.push({
        rank: rankNum,
        title: gameTitle,
        description: item.description.trim(),
        cover_image: cover,
        download_link: download,
        base_game: item.base_game.trim() || undefined,
        platform: item.platform.trim() || undefined,
        screenshots: [],
        ...(honorable ? { honorable: true } : {}),
      });
    }
    return { ok: true, items: honorable ? cleaned : sortTopListItems(cleaned) };
  };

  const handleSave = async () => {
    setStatusMessage(null);
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setStatusMessage({ type: "error", text: "Please enter a title for the Top 5/10 list." });
      return;
    }

    const finalSlug = buildTopListSlug(slug.trim() || trimmedTitle);
    const trimmedCover = coverImage.trim();
    if (trimmedCover && !isImageRef(trimmedCover)) {
      setStatusMessage({
        type: "error",
        text: "The main cover image URL does not look like a valid image link.",
      });
      return;
    }

    // Validate & clean ranked games + honorable mentions
    const rankedResult = validateEntries(items, false);
    if (!rankedResult.ok) {
      setStatusMessage({ type: "error", text: rankedResult.error });
      return;
    }

    const honorableResult = validateEntries(honorableItems, true);
    if (!honorableResult.ok) {
      setStatusMessage({ type: "error", text: honorableResult.error });
      return;
    }

    if (rankedResult.items.length === 0) {
      setStatusMessage({
        type: "error",
        text: "Add at least one ranked game before saving.",
      });
      return;
    }

    const payload = {
      title: trimmedTitle,
      slug: finalSlug,
      period_label: periodLabel.trim(),
      description: description.trim(),
      cover_image: trimmedCover,
      is_published: isPublished,
      items: [...rankedResult.items, ...honorableResult.items],
    };

    setSaving(true);
    try {
      if (editingId) {
        const { data, error } = await supabase
          .from("top_lists")
          .update(payload)
          .eq("id", editingId)
          .select(TOP_LIST_COLUMNS)
          .maybeSingle();

        if (error) {
          setStatusMessage({
            type: "error",
            text: isMissingTopListsTableError(error)
              ? "The top_lists table is missing. Run supabase/add-top-lists.sql in Supabase SQL Editor first."
              : error.code === "23505"
                ? `The URL slug "${finalSlug}" is already used by another list. Choose a different slug.`
                : `Could not update list: ${error.message}`,
          });
          return;
        }
        if (data) {
          const updated = normalizeTopListRow(data as Record<string, unknown>);
          setLists((current) =>
            current.map((entry) => (entry.id === updated.id ? updated : entry)),
          );
        }
        setStatusMessage({
          type: "success",
          text: `"${trimmedTitle}" updated! Changes are live on /top-5-10 immediately.`,
        });
        resetForm();
      } else {
        const { data, error } = await supabase
          .from("top_lists")
          .insert(payload)
          .select(TOP_LIST_COLUMNS)
          .maybeSingle();

        if (error) {
          setStatusMessage({
            type: "error",
            text: isMissingTopListsTableError(error)
              ? "The top_lists table is missing. Run supabase/add-top-lists.sql in Supabase SQL Editor first."
              : error.code === "23505"
                ? `The URL slug "${finalSlug}" is already used by another list. Choose a different slug.`
                : `Could not save list: ${error.message}`,
          });
          return;
        }
        if (data) {
          const created = normalizeTopListRow(data as Record<string, unknown>);
          setLists((current) => {
            const next = [created, ...current];
            onCountChange?.(next.length);
            return next;
          });
        }
        setStatusMessage({
          type: "success",
          text: `"${trimmedTitle}" saved! Published lists appear live on /top-5-10 immediately.`,
        });
        resetForm();
      }
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Could not save Top 5/10 list.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (list: TopListRecord) => {
    if (!confirm(`Delete "${list.title}"? This cannot be undone.`)) return;
    setStatusMessage(null);
    const { error } = await supabase.from("top_lists").delete().eq("id", list.id);
    if (error) {
      setStatusMessage({ type: "error", text: `Delete failed: ${error.message}` });
      return;
    }
    setLists((current) => {
      const next = current.filter((item) => item.id !== list.id);
      onCountChange?.(next.length);
      return next;
    });
    if (editingId === list.id) resetForm();
    setStatusMessage({ type: "success", text: `Deleted "${list.title}".` });
  };

  if (loading) {
    return <p className="py-10 text-sm text-neutral-400">Loading Top 5/10 lists…</p>;
  }

  return (
    <div className="space-y-8">
      {missingTable && (
        <div
          role="alert"
          className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-5 text-sm text-amber-100"
        >
          <p className="font-semibold text-amber-200">
            One-time Supabase setup required
          </p>
          <p className="mt-1.5 leading-relaxed text-amber-100/90">
            The <code className="rounded bg-black/30 px-1.5 py-0.5">public.top_lists</code> table
            does not exist yet. Open Supabase → SQL Editor, run{" "}
            <code className="rounded bg-black/30 px-1.5 py-0.5">supabase/add-top-lists.sql</code>,
            then click Refresh below.
          </p>
          <button
            type="button"
            onClick={() => void loadLists()}
            className="mt-3 rounded-lg border border-amber-300/40 bg-amber-400/15 px-3.5 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
          >
            Refresh after running SQL
          </button>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-4 text-sm text-rose-200"
        >
          Could not load Top 5/10 lists: {loadError}
        </div>
      )}

      {statusMessage && (
        <div
          role={statusMessage.type === "error" ? "alert" : "status"}
          className={`rounded-xl border p-4 text-sm ${
            statusMessage.type === "error"
              ? "border-rose-400/35 bg-rose-500/10 text-rose-200"
              : "border-emerald-400/35 bg-emerald-500/10 text-emerald-200"
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Existing Lists */}
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-white">
            Existing Top 5/10 Lists ({lists.length})
          </h2>
          <Link
            to="/top-5-10"
            className="text-sm text-brand-400 underline underline-offset-4 hover:text-brand-300"
          >
            View public Top 5/10 page →
          </Link>
        </div>

        {lists.length === 0 ? (
          <div className="panel rounded-xl px-6 py-10 text-center text-sm text-neutral-400">
            No Top 5/10 lists created yet. Create your first one below.
          </div>
        ) : (
          <div className="space-y-3">
            {lists.map((list) => (
              <div
                key={list.id}
                className="glass flex flex-wrap items-center justify-between gap-4 rounded-xl p-4 transition-[border-color,background-color] duration-300 hover:border-white/20 hover:bg-white/[0.04]"
              >
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  {list.cover_image ? (
                    <Screenshot
                      src={list.cover_image}
                      alt={list.title}
                      variant="preview"
                      unavailableLabel="No cover"
                    />
                  ) : (
                    <div
                      className="flex h-20 w-32 shrink-0 items-center justify-center rounded-lg border border-dashed border-white/10 bg-white/[0.02] font-mono text-[10px] uppercase tracking-wider text-neutral-600"
                    >
                      No cover
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    {(() => {
                      const { ranked, honorable } = splitTopListItems(list.items);
                      return (
                        <>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-brand/20 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-brand-300">
                              {topListBadgeLabel(ranked.length)}
                            </span>
                            {honorable.length > 0 && (
                              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                                +{honorable.length} HM
                              </span>
                            )}
                            <span
                              className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                                list.is_published
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : "bg-white/10 text-neutral-400"
                              }`}
                            >
                              {list.is_published ? "Published" : "Draft"}
                            </span>
                            {list.period_label && (
                              <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                                {list.period_label}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 truncate font-semibold text-white">{list.title}</p>
                          <p className="truncate font-mono text-[11px] text-neutral-500">
                            /top-5-10/{list.slug} · {ranked.length}{" "}
                            {ranked.length === 1 ? "ranked" : "ranked"}
                            {honorable.length > 0
                              ? ` · ${honorable.length} honorable`
                              : ""}
                          </p>
                        </>
                      );
                    })()}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  {list.is_published && (
                    <Link
                      to={`/top-5-10/${list.slug}`}
                      className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-sm font-medium text-neutral-200 transition hover:bg-white/10"
                    >
                      View
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => startEdit(list)}
                    className="rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 py-1.5 text-sm font-medium text-sky-300 transition hover:bg-sky-400/20"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(list)}
                    className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-sm font-medium text-rose-300 transition hover:bg-rose-500/20"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create / Edit Form */}
      <section id="top-list-editor" className="scroll-mt-24">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              {editingId ? `Edit List: ${title || "Untitled"}` : "Create a New Top 5/10 List"}
            </h2>
            <p className="mt-1 text-xs text-neutral-400">
              Add 5, 10, or as many ranked games as you want. Google Drive share links and direct image URLs are both supported.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-white/15 px-3.5 py-1.5 text-sm text-neutral-300 transition hover:bg-white/10"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="panel p-6 sm:p-8">
          <div className="grid gap-x-6 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="top-list-title">
                List Title *
              </label>
              <input
                id="top-list-title"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="e.g. Top 5 of the Month — December"
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls} htmlFor="top-list-period">
                Period / Tag (optional)
              </label>
              <input
                id="top-list-period"
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                placeholder="e.g. December 2026 or Weekly Pick"
                className={inputCls}
              />
            </div>
          </div>

          <label className={labelCls} htmlFor="top-list-slug">
            URL Slug
          </label>
          <input
            id="top-list-slug"
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value);
            }}
            placeholder="top-5-of-december"
            className={inputCls}
          />
          <p className="mt-1 font-mono text-[10px] text-neutral-500">
            Public URL: /top-5-10/{slug ? buildTopListSlug(slug) : "your-list-slug"}
          </p>

          <label className={labelCls} htmlFor="top-list-description">
            Intro Description
          </label>
          <textarea
            id="top-list-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="Short intro shown at the top of this Top 5/10 page..."
            className={inputCls}
          />

          <label className={labelCls} htmlFor="top-list-cover">
            Main Cover Image URL
          </label>
          <p className="mb-2 font-mono text-[10px] leading-relaxed text-neutral-500">
            {DRIVE_PUBLIC_HINT}
          </p>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <input
                id="top-list-cover"
                value={coverImage}
                onChange={(e) => setCoverImage(e.target.value)}
                placeholder="https://drive.google.com/file/d/... or direct image URL"
                className="input"
              />
            </div>
            {coverImage.trim() !== "" ? (
              <Screenshot
                src={coverImage}
                alt="Main list cover preview"
                variant="preview"
                unavailableLabel="Cover unavailable"
              />
            ) : (
              <div
                className="h-20 w-32 shrink-0 rounded-lg border border-dashed border-white/10 bg-white/[0.02]"
                aria-hidden="true"
              />
            )}
          </div>

          <label className="mt-6 inline-flex cursor-pointer items-center gap-3 text-sm text-neutral-200">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-ink-900 accent-brand"
            />
            Publish immediately (visible on /top-5-10)
          </label>

          {/* Ranked Games Builder */}
          <div className="mt-10 border-t border-white/10 pt-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Ranked Games ({items.length})
                </h3>
                <p className="text-xs text-neutral-500">
                  Add as many games as you want. Visitors see them ordered by Rank (#1, #2, #3…).
                </p>
              </div>
              <button
                type="button"
                onClick={autoNumberRanks}
                className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-neutral-300 transition hover:bg-white/10"
              >
                Auto-number 1..{items.length}
              </button>
            </div>

            <div className="mt-5 space-y-6">
              {items.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-white/10 bg-white/[0.02] p-5"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-400">
                        Rank #
                        <input
                          type="number"
                          min={1}
                          value={item.rank}
                          onChange={(e) =>
                            updateItem(idx, { rank: Math.max(1, Number(e.target.value) || 1) })
                          }
                          className="w-16 rounded-lg border border-white/15 bg-ink-900 px-2.5 py-1.5 text-sm font-bold text-white"
                        />
                      </label>
                      <span className="truncate text-sm font-semibold text-white">
                        {item.title.trim() || `Game Slot ${idx + 1}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => moveItem(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Move game ${idx + 1} up`}
                        className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-neutral-300 transition hover:bg-white/10 disabled:opacity-35"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, 1)}
                        disabled={idx === items.length - 1}
                        aria-label={`Move game ${idx + 1} down`}
                        className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-neutral-300 transition hover:bg-white/10 disabled:opacity-35"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="rounded-lg border border-rose-400/25 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="sm:col-span-3">
                      <label className="block text-xs uppercase tracking-wider text-neutral-400">
                        Game Title *
                        <input
                          value={item.title}
                          onChange={(e) => updateItem(idx, { title: e.target.value })}
                          placeholder="e.g. Pokémon Unbound"
                          className="input mt-1.5"
                        />
                      </label>
                    </div>
                    <div className="sm:col-span-1">
                      <label className="block text-xs uppercase tracking-wider text-neutral-400">
                        Base Game (optional)
                        <input
                          value={item.base_game}
                          onChange={(e) => updateItem(idx, { base_game: e.target.value })}
                          placeholder="e.g. FireRed"
                          className="input mt-1.5"
                        />
                      </label>
                    </div>
                    <div className="sm:col-span-1">
                      <label className="block text-xs uppercase tracking-wider text-neutral-400">
                        Platform (optional)
                        <input
                          value={item.platform}
                          onChange={(e) => updateItem(idx, { platform: e.target.value })}
                          placeholder="e.g. GBA"
                          className="input mt-1.5"
                        />
                      </label>
                    </div>
                    <div className="sm:col-span-1">
                      <label className="block text-xs uppercase tracking-wider text-neutral-400">
                        Download URL
                        <input
                          type="url"
                          value={item.download_link}
                          onChange={(e) => updateItem(idx, { download_link: e.target.value })}
                          placeholder="https://..."
                          className="input mt-1.5"
                        />
                      </label>
                    </div>
                  </div>

                  <label className="mt-4 block text-xs uppercase tracking-wider text-neutral-400">
                    Short Description
                    <textarea
                      value={item.description}
                      onChange={(e) => updateItem(idx, { description: e.target.value })}
                      rows={2}
                      placeholder="Why this hack earned this rank..."
                      className="input mt-1.5"
                    />
                  </label>

                  {/* Ranked Game Cover Image */}
                  <div className="mt-4">
                    <span className="block text-xs uppercase tracking-wider text-neutral-400">
                      Cover Image URL
                    </span>
                    <div className="mt-1.5 flex items-start gap-3">
                      <input
                        value={item.cover_image}
                        onChange={(e) => updateItem(idx, { cover_image: e.target.value })}
                        placeholder="https://drive.google.com/file/d/... or direct image URL"
                        className="input flex-1"
                      />
                      {item.cover_image.trim() !== "" ? (
                        <Screenshot
                          src={item.cover_image}
                          alt={`${item.title || "Game"} cover preview`}
                          variant="preview"
                          unavailableLabel="Cover unavailable"
                        />
                      ) : (
                        <div
                          className="h-20 w-32 shrink-0 rounded-lg border border-dashed border-white/10 bg-white/[0.02]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addItem}
              className="mt-5 w-full rounded-xl border border-dashed border-brand/40 bg-brand/5 py-3 text-sm font-semibold text-brand-300 transition hover:border-brand/70 hover:bg-brand/10"
            >
              + Add Ranked Game (#{items.length + 1})
            </button>
          </div>

          {/* Honorable Mentions Builder */}
          <div className="mt-10 border-t border-white/10 pt-7">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Honorable Mentions ({honorableItems.length})
              </h3>
              <p className="text-xs text-neutral-500">
                Optional bonus picks shown below #1 on the public page — same fields as ranked games.
              </p>
            </div>

            {honorableItems.length > 0 && (
              <div className="mt-5 space-y-6">
                {honorableItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-amber-400/20 bg-amber-500/[0.03] p-5"
                  >
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                      <div className="flex items-center gap-3">
                        <span className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-wider text-amber-300">
                          HM {idx + 1}
                        </span>
                        <span className="truncate text-sm font-semibold text-white">
                          {item.title.trim() || `Honorable Mention ${idx + 1}`}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => moveHonorable(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move honorable mention ${idx + 1} up`}
                          className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-neutral-300 transition hover:bg-white/10 disabled:opacity-35"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => moveHonorable(idx, 1)}
                          disabled={idx === honorableItems.length - 1}
                          aria-label={`Move honorable mention ${idx + 1} down`}
                          className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-neutral-300 transition hover:bg-white/10 disabled:opacity-35"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => removeHonorable(idx)}
                          className="rounded-lg border border-rose-400/25 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20"
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div className="sm:col-span-3">
                        <label className="block text-xs uppercase tracking-wider text-neutral-400">
                          Game Title *
                          <input
                            value={item.title}
                            onChange={(e) => updateHonorable(idx, { title: e.target.value })}
                            placeholder="e.g. Pokémon Gaia"
                            className="input mt-1.5"
                          />
                        </label>
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-xs uppercase tracking-wider text-neutral-400">
                          Base Game (optional)
                          <input
                            value={item.base_game}
                            onChange={(e) => updateHonorable(idx, { base_game: e.target.value })}
                            placeholder="e.g. FireRed"
                            className="input mt-1.5"
                          />
                        </label>
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-xs uppercase tracking-wider text-neutral-400">
                          Platform (optional)
                          <input
                            value={item.platform}
                            onChange={(e) => updateHonorable(idx, { platform: e.target.value })}
                            placeholder="e.g. GBA"
                            className="input mt-1.5"
                          />
                        </label>
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-xs uppercase tracking-wider text-neutral-400">
                          Download URL
                          <input
                            type="url"
                            value={item.download_link}
                            onChange={(e) => updateHonorable(idx, { download_link: e.target.value })}
                            placeholder="https://..."
                            className="input mt-1.5"
                          />
                        </label>
                      </div>
                    </div>

                    <label className="mt-4 block text-xs uppercase tracking-wider text-neutral-400">
                      Short Description
                      <textarea
                        value={item.description}
                        onChange={(e) => updateHonorable(idx, { description: e.target.value })}
                        rows={2}
                        placeholder="Why this hack deserves an honorable mention..."
                        className="input mt-1.5"
                      />
                    </label>

                    <div className="mt-4">
                      <span className="block text-xs uppercase tracking-wider text-neutral-400">
                        Cover Image URL
                      </span>
                      <div className="mt-1.5 flex items-start gap-3">
                        <input
                          value={item.cover_image}
                          onChange={(e) => updateHonorable(idx, { cover_image: e.target.value })}
                          placeholder="https://drive.google.com/file/d/... or direct image URL"
                          className="input flex-1"
                        />
                        {item.cover_image.trim() !== "" ? (
                          <Screenshot
                            src={item.cover_image}
                            alt={`${item.title || "Honorable mention"} cover preview`}
                            variant="preview"
                            unavailableLabel="Cover unavailable"
                          />
                        ) : (
                          <div
                            className="h-20 w-32 shrink-0 rounded-lg border border-dashed border-white/10 bg-white/[0.02]"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={addHonorable}
              className="mt-5 w-full rounded-xl border border-dashed border-amber-400/35 bg-amber-500/5 py-3 text-sm font-semibold text-amber-300 transition hover:border-amber-400/65 hover:bg-amber-500/10"
            >
              + Add Honorable Mention
            </button>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || missingTable}
              className={`${btnCls} flex-1 py-3 disabled:cursor-not-allowed disabled:opacity-50`}
            >
              {saving
                ? "Saving Top 5/10 List…"
                : editingId
                  ? "Save Changes"
                  : "Save Top 5/10 List"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-white/15 px-5 py-3 text-sm font-medium text-neutral-300 transition hover:bg-white/10"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
