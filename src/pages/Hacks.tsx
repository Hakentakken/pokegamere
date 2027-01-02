import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import PokeballDeck from "../components/PokeballDeck";
import PageWrapper from "../components/PageWrapper";
import PageHero from "../components/PageHero";
import CtaBand from "../components/CtaBand";
import HackCard from "../components/HackCard";
import Skeleton from "../components/Skeleton";
import PubFutureAd from "../components/PubFutureAd";
import { catalogueStatic } from "../lib/catalogueStatic";
import { useSeo } from "../lib/seo";
import { DUR, EASE, useReducedMotionSafe } from "../lib/motion";

import { useCatalogue, catalogueCards, type HackRecord } from "../lib/catalogue";
import { PLATFORM_GROUPS, platformGroupFor } from "../lib/platforms";
import { baseGameFamily, matchesBaseGameFamily } from "../lib/baseGameFamilies";
import { buildSlugIndex } from "../lib/slug";

type Hack = HackRecord & { createdAt: string };
const PAGE_SIZE = 12;
const NO_DESCRIPTION_MATCHES = new Set<string>();

/**
 * Search normalisation — NFD-decomposes and strips combining marks so "é"
 * and "e" match each other, lowercases, collapses every run of whitespace to
 * a single space and trims the ends, so "  PokéMon   GAIA " still matches a
 * stored "Pokemon Gaia". Applied to both the query and the fields and matched
 * with `includes`, so matching is case-, accent- and whitespace-tolerant
 * anywhere inside a word or a sentence, on either side.
 */
const normalize = (value: string | null | undefined) =>
  (value || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/**
 * Upload time in epoch ms — missing or unparseable timestamps fall back to 0,
 * so rows without a date simply sink to the bottom of a newest-first sort
 * instead of producing a NaN comparator (which would scramble the list).
 */
const uploadTime = (hack: Hack) => {
  const t = Date.parse(hack.createdAt);
  return Number.isNaN(t) ? 0 : t;
};

const randomRank = (id: string, seed: string) => {
  let hash = 2166136261;
  for (const character of `${seed}:${id}`) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  return hash >>> 0;
};

/**
 * The library.
 *
 * The catalogue remains the same static, cached dataset: family filters
 * consolidate inconsistent game labels, homepage links can preselect a family
 * or platform, and search narrows these records in memory as the visitor types.
 */
export default function Hacks() {
  const reduced = useReducedMotionSafe();
  const initial = useCatalogue();
  useSeo({
    title: "Browse Pokémon ROM Hacks",
    description:
      "Browse the full catalogue of fan-made Pokémon adventures and modifications by base game, rating and release date.",
    canonicalPath: "/hacks",
  });
  const [hacks, setHacks] = useState<Hack[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchParams] = useSearchParams();
  // Static HTML is shared by referral URLs. Apply URL filters after hydration.
  const [filter, setFilter] = useState(import.meta.env.POKESMITH_STATIC_READS ? "All" : searchParams.get("base") || "All");
  const [platformFilter, setPlatformFilter] = useState(import.meta.env.POKESMITH_STATIC_READS ? "all" : searchParams.get("platform") || "all");
  const [pagination, setPagination] = useState({ key: "", count: PAGE_SIZE });
  const [sort, setSort] = useState(() => {
    if (import.meta.env.POKESMITH_STATIC_READS) return "name";
    const requested = searchParams.get("sort");
    return ["name", "rating", "date", "random"].includes(requested || "") ? requested! : "name";
  });
  const randomSeed = searchParams.get("seed") || "default";
  useEffect(() => {
    if (!import.meta.env.POKESMITH_STATIC_READS) return;
    setFilter(searchParams.get("base") || "All");
    setPlatformFilter(searchParams.get("platform") || "all");
    const requested = searchParams.get("sort") || "name";
    setSort(["name", "rating", "date", "random"].includes(requested) ? requested : "name");
  }, [searchParams]);
  const [query, setQuery] = useState("");
  const [descriptionMatches, setDescriptionMatches] = useState<{ term: string; ids: Set<string> }>({
    term: "",
    ids: NO_DESCRIPTION_MATCHES,
  });
  const searchRef = useRef<HTMLInputElement>(null);
  const records = useMemo(() => initial ? catalogueCards(initial) : hacks, [initial, hacks]);
  const recordsLoading = loading && !initial;

  /** Clear the query and hand focus back to the field, so typing can continue. */
  const clearSearch = () => {
    setQuery("");
    searchRef.current?.focus();
  };

  useEffect(() => {
    if (initial) return;
    let active = true;
    void catalogueStatic.getCatalogue()
      .then((catalogue) => {
        const slugs = buildSlugIndex(catalogue.hacks.map((hack) => ({
          id: hack.id,
          title: hack.title,
          createdAt: hack.created_at,
        })));
        const formatted: Hack[] = catalogue.hacks.map((hack) => ({
          id: String(hack.id),
          slug: slugs.get(String(hack.id)),
          title: hack.title,
          author: hack.author,
          rating: hack.rating || 0,
          baseGame: hack.base_game || "",
          platform: hack.platform || "",
          status: hack.status || "",
          coverImage: hack.cover_image || "",
          description: hack.description || "",
          createdAt: hack.created_at || "",
        }));
        if (active) setHacks(formatted);
      })
      .catch((error: unknown) => {
        if (active) console.error(error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [initial]);

  /** Base games present in the catalogue, so the filter never hides a game. */
  const baseGames = useMemo(() => {
    const found = new Set(records.map((hack) => baseGameFamily(hack.baseGame)));
    return [...found].sort((a, b) => a.localeCompare(b));
  }, [records]);
  const availablePlatformGroups = useMemo(
    () => new Set(records.map((hack) => platformGroupFor(hack.platform))),
    [records],
  );

  // If the URL asked for a game that does not exist, fall back to "All".
  const activeFilter = filter !== "All" && !baseGames.includes(baseGameFamily(filter)) && !recordsLoading
    ? "All"
    : filter === "All" ? "All" : baseGameFamily(filter);
  const activePlatform = PLATFORM_GROUPS.some((platform) => platform.key === platformFilter && availablePlatformGroups.has(platform.key))
    ? platformFilter
    : "all";

  /** The active query, normalised once so every field compares the same way. */
  const searchTerm = normalize(query);

  useEffect(() => {
    if (!searchTerm) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void catalogueStatic.searchDescriptionIds(searchTerm)
        .then((ids) => { if (active) setDescriptionMatches({ term: searchTerm, ids: new Set(ids) }); })
        .catch((error: unknown) => {
          if (active) {
            console.warn("Description search is temporarily unavailable.", error);
            setDescriptionMatches({ term: searchTerm, ids: NO_DESCRIPTION_MATCHES });
          }
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchTerm]);

  const descriptionMatchIds = descriptionMatches.term === searchTerm
    ? descriptionMatches.ids
    : NO_DESCRIPTION_MATCHES;
  const filtered = records.filter((hack) => {
    // The base-game filter and the search box narrow the list together.
    if (activeFilter !== "All" && !matchesBaseGameFamily(hack.baseGame, activeFilter)) return false;
    if (activePlatform !== "all" && platformGroupFor(hack.platform) !== activePlatform) return false;
    if (!searchTerm) return true;
    return descriptionMatchIds.has(hack.id) || [
      hack.title,
      hack.baseGame,
      hack.author,
      hack.platform,
      hack.status,
    ].some((field) => normalize(field).includes(searchTerm));
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sort === "name") return a.title.localeCompare(b.title);
    if (sort === "rating") return b.rating - a.rating;
    if (sort === "random") return randomRank(a.id, randomSeed) - randomRank(b.id, randomSeed) || a.title.localeCompare(b.title);
    // Newest upload first (same direction as every other page's created_at
    // order); title breaks ties so equal timestamps keep a stable order.
    if (sort === "date")
      return uploadTime(b) - uploadTime(a) || a.title.localeCompare(b.title);
    return 0;
  });

  const paginationKey = `${searchTerm}::${activeFilter}::${activePlatform}::${sort}::${sorted.map((hack) => hack.id).join("|")}`;
  const visibleCount = pagination.key === paginationKey ? pagination.count : PAGE_SIZE;
  const visibleHacks = sorted.slice(0, visibleCount);
  const moreCount = Math.max(0, sorted.length - visibleHacks.length);
  const hasRefinements = Boolean(searchTerm) || activeFilter !== "All" || activePlatform !== "all";

  return (
    <PageWrapper>
      <PageHero
        eyebrow="Library"
        title="ROM Hacks"
        lede="Fan-made Pokémon adventures — compare original games, platforms and ratings, then explore each release in detail."
      />

      <div className="shell band-tight">
        {/* Filters toolbar */}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduced ? 0 : DUR.component, delay: reduced ? 0 : 0.1, ease: EASE.out }}
          className="glass relative z-10 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl px-5 py-4"
        >
          {/* SEARCH — instant filter across every searchable field */}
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
              ref={searchRef}
              type="search"
              placeholder="Search by name, game, author..."
              aria-label="Search ROM hacks by title, base game, author or description"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && query) clearSearch();
              }}
              className="input pl-11 pr-9 [&::-webkit-search-cancel-button]:appearance-none"
            />

            {query && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-neutral-500 transition-colors duration-300 hover:bg-white/10 hover:text-white"
              >
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                  <path d="M1 1l8 8M9 1 1 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>

          <span className="type-overline text-neutral-500">Refine</span>

          <select
            aria-label="Filter by original game or project type"
            className="input w-auto cursor-pointer"
            value={activeFilter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="All">All games &amp; project types</option>
            {baseGames.map((game) => (
              <option key={game} value={game}>
                {game}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by platform"
            className="input w-auto cursor-pointer"
            value={activePlatform}
            onChange={(e) => setPlatformFilter(e.target.value)}
          >
            <option value="all">All Platforms</option>
            {PLATFORM_GROUPS.filter((platform) => availablePlatformGroups.has(platform.key)).map((platform) => (
              <option key={platform.key} value={platform.key}>{platform.label}</option>
            ))}
          </select>

          <select
            aria-label="Sort hacks"
            className="input w-auto cursor-pointer"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="name">Sort by Name</option>
            <option value="rating">Sort by Rating</option>
            <option value="date">Sort by Latest</option>
            <option value="random">Random Order</option>
          </select>

          <span
            aria-live="polite"
            className="ml-auto font-mono text-[11px] tracking-widest text-neutral-500 uppercase"
          >
            {sorted.length} {sorted.length === 1 ? "hack" : "hacks"}
          </span>
        </motion.div>

        {hasRefinements && (
          <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Active filters">
            <span className="mr-1 text-xs font-medium uppercase tracking-[0.16em] text-neutral-500">Showing</span>
            {searchTerm && (
              <button type="button" onClick={() => setQuery("")} className="max-w-full truncate rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs text-neutral-300 hover:border-brand/50 hover:text-white">
                “{query}” <span aria-hidden="true">×</span>
              </button>
            )}
            {activeFilter !== "All" && (
              <button type="button" onClick={() => setFilter("All")} className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs text-neutral-300 hover:border-brand/50 hover:text-white">
                {activeFilter} <span aria-hidden="true">×</span>
              </button>
            )}
            {activePlatform !== "all" && (
              <button type="button" onClick={() => setPlatformFilter("all")} className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs text-neutral-300 hover:border-brand/50 hover:text-white">
                {PLATFORM_GROUPS.find((platform) => platform.key === activePlatform)?.label} <span aria-hidden="true">×</span>
              </button>
            )}
            <button type="button" onClick={() => { setQuery(""); setFilter("All"); setPlatformFilter("all"); }} className="ml-1 text-xs text-brand-300 underline decoration-brand-300/40 underline-offset-4 hover:text-white">
              Clear filters
            </button>
          </div>
        )}
      </div>

      {(recordsLoading || sorted.length > 0) && (
        <PokeballDeck
          hacks={sorted}
          loading={recordsLoading}
          shuffleKey={`${activeFilter}::${activePlatform}::${sort}`}
          eyebrow="The collection · filtered deck"
          title="Deal your next adventure."
          description="Every card leads to a new world. Narrow the collection with filters, or shuffle the full deck and let chance choose your next story."
        />
      )}

      <section className="relative isolate overflow-hidden border-t border-white/10" aria-labelledby="hack-results-heading">
        <div className="shell band">
          <div className="mb-10 flex flex-col gap-5 md:mb-12 md:flex-row md:items-end md:justify-between">
            <div className="max-w-3xl">
              <p className="eyebrow">The complete collection · {sorted.length} {sorted.length === 1 ? "release" : "releases"}</p>
              <h2 id="hack-results-heading" className="mt-4 font-display text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl">Compare the adventures.</h2>
              <p className="type-lede mt-4 max-w-2xl">Browse every matching project with its artwork, creator, original game, platform, rating and description. Open a release to check its setup and download details.</p>
            </div>
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-neutral-500">Page {Math.max(1, Math.ceil(visibleHacks.length / PAGE_SIZE))} of {Math.max(1, Math.ceil(sorted.length / PAGE_SIZE))} · {PAGE_SIZE} cards at a time</p>
          </div>

          {recordsLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 xl:gap-6" aria-label="Loading adventure cards">
              {Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-[31rem] w-full rounded-2xl" />)}
            </div>
          ) : sorted.length === 0 ? (
            <div className="glass rounded-3xl border border-white/10 px-6 py-16 text-center">
              <p className="font-display text-2xl font-semibold text-white">No adventures match those filters.</p>
              <p className="mt-3 text-sm text-neutral-400">Try a shorter search or clear one of the selected filters.</p>
              <button type="button" onClick={() => { setQuery(""); setFilter("All"); setPlatformFilter("all"); }} className="btn-hero-ghost mt-6">Reset the collection</button>
            </div>
          ) : (
            <>
              <div className="hack-results-grid grid items-stretch gap-5 sm:grid-cols-2 xl:grid-cols-3 xl:gap-6">
                {visibleHacks.map((hack, index) => (
                  <HackCard key={hack.id} {...hack} variant="grid" index={index % PAGE_SIZE} tilt />
                ))}
              </div>

              {moreCount > 0 && (
                <div className="mt-12 flex flex-col items-center gap-3 text-center">
                  <p className="text-sm text-neutral-500">Showing {visibleHacks.length} of {sorted.length} matching adventures</p>
                  <button type="button" onClick={() => setPagination({ key: paginationKey, count: Math.min(visibleCount + PAGE_SIZE, sorted.length) })} className="btn-hero-ghost">
                    Load {Math.min(PAGE_SIZE, moreCount)} more cards
                  </button>
                </div>
              )}
              {moreCount === 0 && sorted.length > PAGE_SIZE && (
                <p className="mt-10 text-center text-xs font-mono uppercase tracking-[0.16em] text-neutral-600">You have reached the end of the collection</p>
              )}
            </>
          )}
        </div>
      </section>

      <PubFutureAd
        unit="6b265bfb9f1f19003d92b8aa"
        id="pf-26244-1"
        slotClassName="min-h-[250px] w-[300px] max-w-full"
        className="border-t border-white/10"
      />

      <section className="relative isolate overflow-hidden border-t border-white/10 bg-ink-900/25" aria-labelledby="hack-player-guide">
        <div className="shell band">
          <div className="max-w-3xl">
            <p className="eyebrow">Before you start a new save</p>
            <h2 id="hack-player-guide" className="mt-4 font-display text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl">Three checks make a better playthrough.</h2>
            <p className="type-lede mt-4">Fan modifications come as patch files for a base game you own or as standalone fan games, each with different requirements. A quick check before visiting the creator's release page can save time and protect your progress.</p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              { number: "01", title: "Match the original game", text: "A patch usually expects a clean copy of a specific game and region. Check the release notes before applying it.", to: "/guides#formats", action: "Understand patch formats" },
              { number: "02", title: "Check your platform", text: "Confirm whether the project is made for a handheld emulator, a desktop setup or a standalone fan-game engine.", to: "/emulators", action: "Explore emulator options" },
              { number: "03", title: "Keep your save safe", text: "Back up your save before changing versions, applying cheats or moving a game between devices.", to: "/guides#saves", action: "Read the save guide" },
            ].map((item, index) => (
              <motion.article key={item.number} initial={reduced ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} whileHover={reduced ? undefined : { y: -6, rotateX: 2, rotateY: index % 2 ? -1.5 : 1.5, z: 14 }} viewport={{ once: true, margin: "0px 0px -10% 0px" }} transition={{ duration: reduced ? 0 : 0.45, delay: reduced ? 0 : index * 0.08 }} style={{ transformPerspective: 950, transformStyle: "preserve-3d" }} className="group rounded-3xl border border-white/10 bg-white/[0.025] p-6 transition-colors hover:border-white/20 hover:bg-white/[0.045] sm:p-7">
                <span className="font-mono text-xs tracking-[0.18em] text-brand-300">FIELD NOTE {item.number}</span>
                <h3 className="mt-6 font-display text-xl font-semibold text-white sm:text-2xl">{item.title}</h3>
                <p className="mt-3 min-h-20 text-sm leading-relaxed text-neutral-400">{item.text}</p>
                <Link to={item.to} className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-neutral-200 transition-colors hover:text-brand-300 focus-visible:outline focus-visible:outline-brand">
                  {item.action}<span aria-hidden="true">→</span>
                </Link>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      <CtaBand
        eyebrow="Not sure where to start?"
        title="Get the basics first"
        lede="Patching takes two minutes once you know how. The Q&A covers the rest."
        primary={{ label: "Read the Q&A", to: "/qa" }}
        secondary={{ label: "Getting started", to: "/qa" }}
      />
    </PageWrapper>
  );
}

