import { useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import PageWrapper from "../components/PageWrapper";
import PageHero from "../components/PageHero";
import CoverImage from "../components/CoverImage";
import CtaBand from "../components/CtaBand";
import Skeleton from "../components/Skeleton";
import { useSeo } from "../lib/seo";
import { DUR, EASE, useReducedMotionSafe } from "../lib/motion";
import {
  fetchPublishedTopLists,
  PublishedRankingsContext,
  formatTopListDate,
  isMissingTopListsTableError,
  splitTopListItems,
  topListBadgeLabel,
  type TopListRecord,
} from "../lib/topLists";

type FilterKind = "all" | "top5" | "top10" | "other";

const FILTER_OPTIONS: { key: FilterKind; label: string }[] = [
  { key: "all", label: "All Lists" },
  { key: "top5", label: "Top 5" },
  { key: "top10", label: "Top 10" },
  { key: "other", label: "Custom" },
];

export default function TopLists() {
  const reduced = useReducedMotionSafe();
  useSeo({
    title: "Top 5/10 Pokémon ROM Hacks",
    description:
      "Curated monthly, weekly, and themed Top 5 and Top 10 Pokémon ROM hack rankings with cover art, screenshots, descriptions, and direct release links.",
    canonicalPath: "/top-5-10",
  });

  const initial = useContext(PublishedRankingsContext);
  const [lists, setLists] = useState<TopListRecord[]>(initial ?? []);
  const [loading, setLoading] = useState(initial === null);
  const [setupMissing, setSetupMissing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [query, setQuery] = useState("");
  const [filterKind, setFilterKind] = useState<FilterKind>("all");

  useEffect(() => {
    if (initial !== null) return;
    let active = true;
    void fetchPublishedTopLists()
      .then((rows) => {
        if (active) setLists(rows);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (isMissingTopListsTableError(err)) {
          setSetupMissing(true);
        } else {
          setErrorMsg(
            err instanceof Error ? err.message : "Could not load rankings right now.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initial]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return lists.filter((list) => {
      const rankedCount = splitTopListItems(list.items).ranked.length;
      if (filterKind === "top5" && rankedCount !== 5) return false;
      if (filterKind === "top10" && rankedCount !== 10) return false;
      if (
        filterKind === "other" &&
        (rankedCount === 5 || rankedCount === 10)
      ) {
        return false;
      }
      if (!term) return true;
      return [list.title, list.period_label, list.description]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [lists, query, filterKind]);

  const showSpotlight = !loading && !query.trim() && filterKind === "all" && filtered.length > 0;
  const featured = showSpotlight ? filtered[0] : null;
  const gridLists = showSpotlight ? filtered.slice(1) : filtered;

  const trackLight = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") return;
    const el = event.currentTarget;
    const box = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${event.clientX - box.left}px`);
    el.style.setProperty("--my", `${event.clientY - box.top}px`);
  };

  return (
    <PageWrapper>
      <PageHero
        eyebrow="Curated Rankings"
        title="Top 5/10"
        lede="Hand-picked countdowns — monthly highlights, weekly standouts, and themed collections of Pokémon ROM hacks, each ranked with screenshots and quick release links."
        aside={
          <div className="glass rounded-3xl border border-white/10 p-6">
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-brand-400">
              Edition Archive
            </p>
            <p className="mt-3 font-display text-4xl font-bold text-white">
              {loading ? "—" : lists.length}
            </p>
            <p className="mt-1 text-sm text-neutral-400">
              {lists.length === 1 ? "Curated ranking published" : "Curated rankings published"}
            </p>
            <div className="mt-5 flex flex-wrap gap-2 border-t border-white/10 pt-4">
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-neutral-300">
                Monthly Picks
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-neutral-300">
                Ranked Lists
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[10px] uppercase tracking-widest text-neutral-300">
                With Screenshots
              </span>
            </div>
          </div>
        }
      />

      <div className="shell band-tight">
        {/* Search & Filter Toolbar */}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: reduced ? 0 : DUR.component,
            delay: reduced ? 0 : 0.08,
            ease: EASE.out,
          }}
          className="glass flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl px-5 py-4"
        >
          <div className="relative w-full sm:w-72 lg:w-80">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-neutral-500"
            >
              <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
              <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search rankings (e.g. December, GBA)..."
              aria-label="Search Top 5/10 lists"
              className="input pl-11 [&::-webkit-search-cancel-button]:appearance-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter list size">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setFilterKind(opt.key)}
                aria-pressed={filterKind === opt.key}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold tracking-wide transition ${
                  filterKind === opt.key
                    ? "bg-brand text-oncolor shadow-glow-sm"
                    : "border border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <span
            aria-live="polite"
            className="ml-auto font-mono text-[11px] uppercase tracking-widest text-neutral-500"
          >
            {filtered.length} {filtered.length === 1 ? "list" : "lists"}
          </span>
        </motion.div>

        {/* Loading state */}
        {loading && (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading rankings">
            {Array.from({ length: 3 }, (_, idx) => (
              <Skeleton key={idx} className="h-[24rem] w-full rounded-2xl" />
            ))}
          </div>
        )}

        {/* Setup / Error states */}
        {!loading && setupMissing && (
          <div className="glass mt-10 rounded-3xl border border-amber-400/25 bg-amber-500/5 px-6 py-16 text-center">
            <p className="font-mono text-xs uppercase tracking-[0.22em] text-amber-300">
              Almost Ready
            </p>
            <h2 className="mt-3 font-display text-2xl font-bold text-white">
              Top 5/10 database table is not set up yet.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-neutral-400">
              Run <code className="rounded bg-white/10 px-1.5 py-0.5 text-neutral-200">supabase/add-top-lists.sql</code> in
              the Supabase SQL Editor, then publish your first ranking from the Admin Panel.
            </p>
          </div>
        )}

        {!loading && !setupMissing && errorMsg && (
          <div className="glass mt-10 rounded-3xl border border-rose-400/25 bg-rose-500/5 px-6 py-14 text-center">
            <h2 className="font-display text-2xl font-bold text-white">
              Unable to load rankings right now.
            </h2>
            <p className="mt-2 text-sm text-rose-200/80">{errorMsg}</p>
          </div>
        )}

        {/* Empty state */}
        {!loading && !setupMissing && !errorMsg && lists.length === 0 && (
          <div className="glass mt-10 rounded-3xl border border-white/10 px-6 py-20 text-center">
            <p className="font-mono text-xs uppercase tracking-[0.22em] text-brand-400">
              Top 5/10
            </p>
            <h2 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">
              New rankings are coming soon.
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-neutral-400">
              We are curating our first countdown of standout Pokémon ROM hacks. Check back shortly
              or explore the full library in the meantime.
            </p>
            <Link to="/hacks" className="btn-hero-ghost mt-7 inline-flex">
              Browse all ROM hacks
            </Link>
          </div>
        )}

        {/* No filter matches */}
        {!loading && !setupMissing && !errorMsg && lists.length > 0 && filtered.length === 0 && (
          <div className="glass mt-10 rounded-3xl border border-white/10 px-6 py-16 text-center">
            <p className="font-display text-2xl font-semibold text-white">
              No rankings match that search.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilterKind("all");
              }}
              className="btn-hero-ghost mt-6"
            >
              Show all rankings
            </button>
          </div>
        )}

        {/* Featured latest ranking spotlight */}
        {featured && (
          <motion.article
            onPointerMove={trackLight}
            initial={reduced ? false : { opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : DUR.section, ease: EASE.out }}
            className="group glass edge-lit relative mt-10 overflow-hidden rounded-3xl border border-white/10 transition-[border-color,box-shadow] duration-500 hover:border-brand/40 hover:shadow-panel"
          >
            <span className="light-layer" aria-hidden="true" />
            <Link
              to={`/top-5-10/${featured.slug}`}
              className="grid items-stretch lg:grid-cols-[1.25fr_1fr]"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden lg:aspect-auto lg:min-h-[24rem]">
                <CoverImage
                  src={featured.cover_image}
                  alt={featured.title}
                  priority
                  zoom
                  className="absolute inset-0 h-full w-full"
                  imgClassName="transition-transform duration-[1100ms] ease-cinematic group-hover:scale-[1.06]"
                  scrimClassName="bg-gradient-to-t from-black/80 via-black/20 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-black/10 lg:to-ink-950/75"
                />
                <div className="absolute top-4 left-4 z-10 flex flex-wrap gap-2">
                  <span className="rounded-full bg-brand px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-oncolor shadow-glow-sm">
                    Latest · {topListBadgeLabel(splitTopListItems(featured.items).ranked.length)}
                  </span>
                  {featured.period_label && (
                    <span className="rounded-full border border-white/20 bg-ink-950/75 px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-white backdrop-blur">
                      {featured.period_label}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col justify-center p-7 sm:p-10">
                <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-brand-400">
                  Featured Countdown
                  {formatTopListDate(featured.created_at) ? ` · ${formatTopListDate(featured.created_at)}` : ""}
                </p>
                <h2 className="mt-3 font-display text-3xl font-bold leading-tight text-white transition-colors group-hover:text-brand-400 sm:text-4xl">
                  {featured.title}
                </h2>
                {featured.description && (
                  <p className="mt-4 line-clamp-3 text-base leading-relaxed text-neutral-300">
                    {featured.description}
                  </p>
                )}

                <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-neutral-400">
                  {(() => {
                    const { ranked, honorable } = splitTopListItems(featured.items);
                    return (
                      <>
                        <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono uppercase tracking-wider text-neutral-200">
                          {ranked.length} {ranked.length === 1 ? "game" : "games"} ranked
                          {honorable.length > 0 ? ` + ${honorable.length} HM` : ""}
                        </span>
                        {ranked.slice(0, 3).map((item) => (
                          <span key={`${item.rank}-${item.title}`} className="truncate text-neutral-400">
                            #{item.rank} {item.title}
                          </span>
                        ))}
                      </>
                    );
                  })()}
                </div>

                <div className="mt-8">
                  <span className="inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-oncolor transition duration-300 group-hover:bg-brand-600 group-hover:shadow-glow-sm">
                    Open full ranking
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                      <path d="M2 7h10M8.5 3.5 12 7l-3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                </div>
              </div>
            </Link>
          </motion.article>
        )}

        {/* All other rankings grid */}
        {gridLists.length > 0 && (
          <section className="mt-12" aria-labelledby="all-rankings-heading">
            <div className="mb-6 flex items-end justify-between gap-4">
              <h2
                id="all-rankings-heading"
                className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl"
              >
                {featured ? "More Top 5/10 Editions" : "Matching Rankings"}
              </h2>
            </div>

            <div className="grid items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {gridLists.map((list, index) => (
                <motion.article
                  key={list.id}
                  onPointerMove={trackLight}
                  initial={reduced ? false : { opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "0px 0px -8% 0px" }}
                  transition={{
                    duration: reduced ? 0 : DUR.section,
                    delay: reduced ? 0 : Math.min(index, 5) * 0.06,
                    ease: EASE.out,
                  }}
                  className="group glass edge-lit relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 transition-[border-color,box-shadow,transform] duration-500 ease-cinematic hover:-translate-y-1 hover:border-white/25 hover:shadow-panel"
                >
                  <span className="light-layer" aria-hidden="true" />
                  <Link
                    to={`/top-5-10/${list.slug}`}
                    className="relative block aspect-[16/10] w-full overflow-hidden"
                    aria-label={`Open ${list.title}`}
                  >
                    <CoverImage
                      src={list.cover_image}
                      alt={list.title}
                      zoom
                      className="absolute inset-0 h-full w-full"
                      imgClassName="transition-transform duration-[1100ms] ease-cinematic group-hover:scale-[1.07]"
                      scrimClassName="bg-gradient-to-t from-black/80 via-black/20 to-transparent"
                    />
                    <span className="absolute top-3 left-3 z-10 rounded-full bg-brand px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-oncolor shadow-lg">
                      {topListBadgeLabel(splitTopListItems(list.items).ranked.length)}
                    </span>
                    {list.period_label && (
                      <span className="absolute top-3 right-3 z-10 rounded-full border border-white/20 bg-ink-950/75 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-white backdrop-blur">
                        {list.period_label}
                      </span>
                    )}
                  </Link>

                  <div className="flex flex-1 flex-col gap-3 p-5">
                    <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500">
                      {(() => {
                        const { ranked, honorable } = splitTopListItems(list.items);
                        return `${ranked.length} ${ranked.length === 1 ? "game" : "games"}${
                          honorable.length > 0 ? ` + ${honorable.length} HM` : ""
                        }`;
                      })()}
                      {formatTopListDate(list.created_at) ? ` · ${formatTopListDate(list.created_at)}` : ""}
                    </p>
                    <h3 className="font-display text-xl font-bold leading-snug text-white transition-colors group-hover:text-brand-400">
                      <Link to={`/top-5-10/${list.slug}`}>{list.title}</Link>
                    </h3>
                    {list.description && (
                      <p className="line-clamp-2 text-sm leading-relaxed text-neutral-400">
                        {list.description}
                      </p>
                    )}

                    <div className="mt-auto pt-3">
                      <Link
                        to={`/top-5-10/${list.slug}`}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-oncolor transition duration-300 hover:bg-brand-600 hover:shadow-glow-sm"
                      >
                        View ranking
                        <span aria-hidden="true">→</span>
                      </Link>
                    </div>
                  </div>
                </motion.article>
              ))}
            </div>
          </section>
        )}
      </div>

      <CtaBand
        eyebrow="Want to explore everything?"
        title="Browse the full catalogue"
        lede="Filter hundreds of Pokémon ROM hacks by original game, platform, rating, and release date."
        primary={{ label: "Explore ROM Hacks", to: "/hacks" }}
        secondary={{ label: "Read the Guides", to: "/guides" }}
      />
    </PageWrapper>
  );
}
