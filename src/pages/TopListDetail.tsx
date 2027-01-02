import { useContext, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import PageWrapper from "../components/PageWrapper";
import CoverImage from "../components/CoverImage";
import DownloadLink from "../components/DownloadLink";
import Loader from "../components/Loader";
import CtaBand from "../components/CtaBand";
import { getDownloadSourceHost } from "../lib/downloadLinks";
import { useSeo } from "../lib/seo";
import { DUR, EASE, useReducedMotionSafe } from "../lib/motion";
import {
  fetchTopListBySlug,
  PublishedRankingsContext,
  formatTopListDate,
  isMissingTopListsTableError,
  splitTopListItems,
  topListBadgeLabel,
  type TopListRecord,
} from "../lib/topLists";

function rankAccent(rank: number): string {
  if (rank === 1) return "border-amber-400/50 bg-amber-400/15 text-amber-300";
  if (rank === 2) return "border-slate-300/45 bg-slate-300/15 text-slate-200";
  if (rank === 3) return "border-orange-400/45 bg-orange-400/15 text-orange-300";
  return "border-brand/40 bg-brand/15 text-brand-300";
}

export default function TopListDetail() {
  const { slug } = useParams();
  const reduced = useReducedMotionSafe();

  const initial = useContext(PublishedRankingsContext);
  const seeded = initial?.find(row => row.slug === slug);
  const [list, setList] = useState<TopListRecord | null>(seeded ?? null);
  const [loading, setLoading] = useState(Boolean(slug) && initial === null);
  const [notFound, setNotFound] = useState(!slug || (initial !== null && !seeded));
  const [errorMsg, setErrorMsg] = useState("");

  useSeo({
    title: list ? list.title : "Top 5/10 Ranking",
    description: list?.description || "Curated ranked list of Pokémon ROM hacks with screenshots and release links.",
    canonicalPath: slug ? `/top-5-10/${slug}` : "/top-5-10",
    image: list?.cover_image || undefined,
    imageAlt: list?.title || undefined,
  });

  useEffect(() => {
    if (!slug || initial !== null) return;
    let active = true;

    void fetchTopListBySlug(slug)
      .then((record) => {
        if (!active) return;
        if (!record) setNotFound(true);
        else setList(record);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (isMissingTopListsTableError(err)) {
          setNotFound(true);
        } else {
          setErrorMsg(
            err instanceof Error ? err.message : "Could not load this ranking.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, initial]);

  if (loading) {
    return (
      <PageWrapper>
        <div className="flex flex-col items-center justify-center gap-3 py-32">
          <Loader />
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-neutral-500">
            Loading ranking…
          </p>
        </div>
      </PageWrapper>
    );
  }

  if (errorMsg) {
    return (
      <PageWrapper>
        <div className="shell py-24 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-rose-400">Error</p>
          <h1 className="mt-3 font-display text-3xl font-bold text-white">
            Could not load this ranking.
          </h1>
          <p className="mt-3 text-sm text-neutral-400">{errorMsg}</p>
          <Link to="/top-5-10" className="btn-hero-ghost mt-8 inline-flex">
            ← Back to Top 5/10
          </Link>
        </div>
      </PageWrapper>
    );
  }

  if (notFound || !list) {
    return (
      <PageWrapper>
        <div className="shell py-24 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-brand-400">404</p>
          <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">
            Ranking not found.
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-neutral-400">
            This Top 5/10 list may have been removed or is not published yet.
          </p>
          <Link to="/top-5-10" className="btn-hero-ghost mt-8 inline-flex">
            ← Browse all Top 5/10 lists
          </Link>
        </div>
      </PageWrapper>
    );
  }

  const { ranked, honorable } = splitTopListItems(list.items);
  const countdownItems = [...ranked].reverse();

  return (
    <PageWrapper>
      {/* Hero with Main Cover Image */}
      <header className="relative isolate overflow-hidden border-b border-white/10">
        {list.cover_image && (
          <div className="pointer-events-none absolute inset-0 -z-10 opacity-30">
            <CoverImage
              src={list.cover_image}
              alt=""
              priority
              zoom={false}
              className="h-full w-full"
              imgClassName="blur-md scale-105"
              scrimClassName="bg-gradient-to-b from-ink-950/60 via-ink-950/80 to-ink-950"
            />
          </div>
        )}

        <div className="shell py-14 sm:py-20">
          <Link
            to="/top-5-10"
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-neutral-400 transition hover:text-brand-400"
          >
            <span aria-hidden="true">←</span>
            All Top 5/10 Lists
          </Link>

          <div className="mt-8 grid items-center gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-12">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-full bg-brand px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-oncolor shadow-glow-sm">
                  {topListBadgeLabel(ranked.length)}
                </span>
                {honorable.length > 0 && (
                  <span className="rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    +{honorable.length} Honorable
                  </span>
                )}
                {list.period_label && (
                  <span className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-neutral-200">
                    {list.period_label}
                  </span>
                )}
                {formatTopListDate(list.created_at) && (
                  <span className="font-mono text-[11px] uppercase tracking-wider text-neutral-400">
                    {formatTopListDate(list.created_at)}
                  </span>
                )}
              </div>

              <h1 className="mt-5 font-display text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
                {list.title}
              </h1>

              {list.description && (
                <p className="mt-5 max-w-2xl text-base leading-relaxed text-neutral-300 sm:text-lg">
                  {list.description}
                </p>
              )}

              {/* Quick Jump Ranking Bar */}
              {(countdownItems.length > 0 || honorable.length > 0) && (
                <nav
                  aria-label="Jump to ranked game"
                  className="mt-7 flex flex-wrap gap-2"
                >
                  {countdownItems.map((item) => (
                    <a
                      key={`${item.rank}-${item.title}`}
                      href={`#rank-${item.rank}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-neutral-200 transition hover:border-brand/50 hover:bg-brand/10 hover:text-white"
                    >
                      <span className="font-mono font-bold text-brand-400">#{item.rank}</span>
                      <span className="max-w-[10rem] truncate">{item.title}</span>
                    </a>
                  ))}
                  {honorable.length > 0 && (
                    <a
                      href="#honorable-mentions"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:border-amber-400/60 hover:bg-amber-500/20"
                    >
                      <span className="font-mono font-bold text-amber-300">HM</span>
                      <span>Honorable Mentions ({honorable.length})</span>
                    </a>
                  )}
                </nav>
              )}
            </div>

            {/* Main List Cover Card */}
            <div className="overflow-hidden rounded-3xl border border-white/15 bg-ink-900 shadow-panel">
              <div className="relative aspect-[16/10] w-full">
                <CoverImage
                  src={list.cover_image}
                  alt={list.title}
                  priority
                  zoom
                  className="h-full w-full"
                />
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Ranked Games List */}
      <section className="shell band-tight" aria-label="Ranked games">
        {countdownItems.length === 0 ? (
          <div className="glass rounded-3xl border border-white/10 px-6 py-16 text-center">
            <p className="text-neutral-400">No games have been added to this ranking yet.</p>
          </div>
        ) : (
          <div className="mx-auto flex max-w-4xl flex-col gap-10">
            {countdownItems.map((item, index) => (
              <motion.article
                key={`${item.rank}-${item.title}-${index}`}
                id={`rank-${item.rank}`}
                initial={reduced ? false : { opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "0px 0px -8% 0px" }}
                transition={{
                  duration: reduced ? 0 : DUR.section,
                  delay: reduced ? 0 : Math.min(index, 3) * 0.05,
                  ease: EASE.out,
                }}
                className="glass scroll-mt-28 overflow-hidden rounded-3xl border border-white/10 transition-colors hover:border-white/20"
              >
                {/* Header: Rank Badge + Game Title + Meta */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-5 sm:px-8">
                  <div className="flex items-center gap-4">
                    <span
                      className={`inline-flex h-12 min-w-12 items-center justify-center rounded-2xl border px-3 font-mono text-lg font-bold tracking-tight ${rankAccent(item.rank)}`}
                    >
                      #{item.rank}
                    </span>
                    <div>
                      <h2 className="font-display text-2xl font-bold leading-snug text-white sm:text-3xl">
                        {item.title}
                      </h2>
                      {(item.base_game || item.platform) && (
                        <div className="mt-1.5 flex flex-wrap gap-2">
                          {item.base_game && (
                            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-neutral-300">
                              Base: {item.base_game}
                            </span>
                          )}
                          {item.platform && (
                            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-neutral-300">
                              {item.platform}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Body: Cover Image + Description + Download + Screenshots */}
                <div className="space-y-6 p-6 sm:p-8">
                  {/* Ranked Game Cover Image */}
                  {item.cover_image && (
                    <div className="overflow-hidden rounded-2xl border border-white/10 bg-ink-900">
                      <div className="relative aspect-[16/9] w-full">
                        <CoverImage
                          src={item.cover_image}
                          alt={`${item.title} cover image`}
                          priority={index === 0}
                          zoom
                          className="h-full w-full"
                        />
                      </div>
                    </div>
                  )}

                  {/* Small Description */}
                  {item.description && (
                    <p className="whitespace-pre-line text-base leading-relaxed text-neutral-300">
                      {item.description}
                    </p>
                  )}

                  {/* Download Button */}
                  {item.download_link && (
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500">
                          External Release Link
                        </p>
                        <p className="mt-0.5 truncate text-sm text-neutral-300">
                          Source: {getDownloadSourceHost(item.download_link)}
                        </p>
                      </div>
                      <DownloadLink
                        href={item.download_link}
                        target="_blank"
                        className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-oncolor transition duration-300 hover:bg-brand-600 hover:shadow-glow-sm active:translate-y-px"
                      >
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                          <path
                            d="M8 2.5v7.75m0 0L4.75 7m3.25 3.25L11.25 7M3 12.75h10"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        Download #{item.rank}
                      </DownloadLink>
                    </div>
                  )}
                </div>
              </motion.article>
            ))}
          </div>
        )}

        {/* Honorable Mentions — always shown below #1 */}
        {honorable.length > 0 && (
          <section
            id="honorable-mentions"
            className="mx-auto mt-16 max-w-4xl scroll-mt-28 border-t border-white/10 pt-12"
            aria-labelledby="honorable-mentions-heading"
          >
            <div className="mb-8 text-center">
              <p className="font-mono text-xs uppercase tracking-[0.22em] text-amber-300">
                Bonus Picks
              </p>
              <h2
                id="honorable-mentions-heading"
                className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl"
              >
                Honorable Mentions
              </h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-neutral-400">
                Games that just missed the main ranking and are still well worth playing.
              </p>
            </div>

            <div className="flex flex-col gap-8">
              {honorable.map((item, index) => (
                <motion.article
                  key={`hm-${item.rank}-${item.title}-${index}`}
                  initial={reduced ? false : { opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "0px 0px -8% 0px" }}
                  transition={{
                    duration: reduced ? 0 : DUR.section,
                    delay: reduced ? 0 : Math.min(index, 3) * 0.05,
                    ease: EASE.out,
                  }}
                  className="glass overflow-hidden rounded-3xl border border-amber-400/20 transition-colors hover:border-amber-400/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-5 sm:px-8">
                    <div className="flex items-center gap-4">
                      <span className="inline-flex h-11 min-w-12 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-400/15 px-3 font-mono text-sm font-bold uppercase tracking-wider text-amber-300">
                        HM
                      </span>
                      <div>
                        <h3 className="font-display text-2xl font-bold leading-snug text-white sm:text-3xl">
                          {item.title}
                        </h3>
                        {(item.base_game || item.platform) && (
                          <div className="mt-1.5 flex flex-wrap gap-2">
                            {item.base_game && (
                              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-neutral-300">
                                Base: {item.base_game}
                              </span>
                            )}
                            {item.platform && (
                              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-neutral-300">
                                {item.platform}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-6 p-6 sm:p-8">
                    {item.cover_image && (
                      <div className="overflow-hidden rounded-2xl border border-white/10 bg-ink-900">
                        <div className="relative aspect-[16/9] w-full">
                          <CoverImage
                            src={item.cover_image}
                            alt={`${item.title} cover image`}
                            zoom
                            className="h-full w-full"
                          />
                        </div>
                      </div>
                    )}

                    {item.description && (
                      <p className="whitespace-pre-line text-base leading-relaxed text-neutral-300">
                        {item.description}
                      </p>
                    )}

                    {item.download_link && (
                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.025] p-4 sm:p-5">
                        <div className="min-w-0">
                          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500">
                            External Release Link
                          </p>
                          <p className="mt-0.5 truncate text-sm text-neutral-300">
                            Source: {getDownloadSourceHost(item.download_link)}
                          </p>
                        </div>
                        <DownloadLink
                          href={item.download_link}
                          target="_blank"
                          className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-semibold text-ink-950 transition duration-300 hover:bg-amber-400 active:translate-y-px"
                        >
                          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                            <path
                              d="M8 2.5v7.75m0 0L4.75 7m3.25 3.25L11.25 7M3 12.75h10"
                              stroke="currentColor"
                              strokeWidth="1.6"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                          Download
                        </DownloadLink>
                      </div>
                    )}
                  </div>
                </motion.article>
              ))}
            </div>
          </section>
        )}
      </section>

      <CtaBand
        eyebrow="More Rankings"
        title="Check out other Top 5/10 editions"
        lede="Explore past monthly picks, themed countdowns, or dive into the full ROM hack catalogue."
        primary={{ label: "All Top 5/10 Lists", to: "/top-5-10" }}
        secondary={{ label: "Browse Full Library", to: "/hacks" }}
      />
    </PageWrapper>
  );
}
