import { useEffect, useState } from "react";
import { slugForId } from "../lib/hackSlugs";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import CoverImage from "./CoverImage";
import { MetaChips, Stars } from "./HackMeta";
import { DUR, EASE, useMotionPrefs } from "../lib/motion";
import { effectiveRating, useHackStats } from "../lib/hackStats";

type Props = {
  id: string;
  /** Canonical URL slug for this hack (`/hacks/<slug>`). Falls back to the legacy id URL. */
  slug?: string;
  title: string;
  author: string;
  rating: number;
  baseGame: string;
  platform: string;
  status: string;
  coverImage: string;
  description: string;
  /** grid = equal tiles · rail = landscape (16:9) showcase cards · compact = dense list */
  variant?: "grid" | "rail" | "compact";
  /** Position in a grid — drives the directional entrance. */
  index?: number;
  showActions?: boolean;
  /** Add a restrained 3D hover tilt for collection grids. */
  tilt?: boolean;
};

/**
 * Slight, per-name type step-down for the title: as a name gets longer it
 * drops one size so it still fits the two lines the card reserves — a small
 * shrink beats shrinking until the type is tiny, and short names keep the
 * default size untouched.
 */
const titleSizeFor = (title: string | null | undefined) => {
  const len = title?.length ?? 0;
  return len > 64 ? "text-sm" : len > 48 ? "text-base" : "text-lg";
};

/**
 * Game card — one component, three compositions.
 *
 * Artwork, title and one release-details action lead to the same complete
 * record. The 3D tilt is opt-in for collection grids, so compact rails stay
 * lightweight and browsing controls remain easy to use.
 */
export default function HackCard({
  id, slug, title, author, rating, baseGame, platform, status, coverImage, description,
  variant = "grid", index = 0, showActions = true, tilt = false,
}: Props) {
  const { reduced, coarse } = useMotionPrefs();
  const { stats } = useHackStats();
  const shown = effectiveRating(stats, id, rating);
  const useTilt = tilt && !reduced && !coarse;
  const [resolvedSlug, setResolvedSlug] = useState(slug);
  useEffect(() => { let active = true; if (!slug) void slugForId(id, title).then(value => { if (active) setResolvedSlug(value); }); return () => { active = false; }; }, [id, title, slug]);
  const to = (slug || resolvedSlug) ? `/hacks/${slug || resolvedSlug}` : `/hack/${id}`;

  // Pointer-tracked light: CSS custom properties only — no React state, no re-render
  const trackLight = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") return;
    const el = event.currentTarget;
    const box = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${event.clientX - box.left}px`);
    el.style.setProperty("--my", `${event.clientY - box.top}px`);
  };

  const rail = variant === "rail";
  const compact = variant === "compact";
  // Thumbnails are landscape 16:9 (1280×720 art) — the old portrait rail
  // frame made cards excessively tall. The frame ratio owns the crop and
  // `CoverImage` object-fits into it, so any source size fills the box
  // cleanly without stretching or distorting.
  const frame = rail || compact ? "aspect-[16/9]" : "aspect-[16/10]";

  return (
    <motion.article
      onPointerMove={trackLight}
      initial={reduced || coarse ? false : { opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      whileHover={useTilt ? { y: -7, rotateX: 2.5, rotateY: -1.5, z: 18 } : undefined}
      viewport={{ once: true, margin: "0px 0px -8% 0px" }}
      transition={{ duration: reduced || coarse ? 0 : DUR.section, delay: reduced || coarse ? 0 : Math.min(index, 5) * 0.07, ease: EASE.out }}
      style={useTilt ? { transformPerspective: 1050, transformStyle: "preserve-3d" } : undefined}
      className={`group glass edge-lit relative flex h-full flex-col overflow-hidden rounded-2xl transition-[border-color,box-shadow,transform] duration-500 ease-cinematic hover:-translate-y-1 hover:border-white/20 hover:shadow-panel ${useTilt ? "hack-card-3d" : ""} ${
        // Rail cards are deliberately wide: they must overflow the container so
        // the showcase rail is actually scrollable on desktop, not just on mobile.
        rail ? "w-[min(19rem,80vw)] sm:w-[22rem] lg:w-[25rem]" : ""
      }`}
    >
      <span className="light-layer" aria-hidden="true" />

      {/* ARTWORK — the primary action */}
      <Link to={to} className={`relative block w-full overflow-hidden text-left ${frame}`} aria-label={`Open ${title}`}>
        <CoverImage
          src={coverImage}
          alt={title}
          zoom
          className="absolute inset-0 h-full w-full"
          imgClassName={`hack-card-art transition-[opacity,transform] duration-[1200ms] ease-cinematic group-hover:scale-[1.08] ${useTilt ? "hack-card-art--depth" : ""}`}
          scrimClassName="bg-gradient-to-t from-black/85 via-black/25 to-transparent"
        />

        {status && (
          <span className="absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/90 px-3 py-1 text-[10px] font-semibold tracking-wider text-oncolor uppercase shadow-lg backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-oncolor" aria-hidden="true" />
            {status}
          </span>
        )}

        {/* View cue — on hover / focus, never permanently in the way */}
        <span aria-hidden="true" className="absolute right-3 bottom-3 z-10 flex translate-y-1 items-center gap-1.5 rounded-full border border-white/20 bg-ink-950/70 px-3 py-1.5 text-[10px] font-semibold tracking-[0.18em] text-white uppercase opacity-0 backdrop-blur transition-[opacity,transform] duration-500 ease-cinematic group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100">
          Explore
          <svg width="11" height="11" viewBox="0 0 14 14" fill="none">
            <path d="M2 7h10M8.5 3.5 12 7l-3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </Link>

      {/* CONTENT */}
      <div className={`hack-card-copy flex flex-1 flex-col ${rail ? "gap-3 p-5" : compact ? "gap-2 p-4" : "gap-3 p-4"}`}>
        <div>
          {/*
            Two title lines are reserved (`min-h` = 2 × text-lg/leading-snug = 49.5px)
            and the size steps down slightly as a name grows, so short names keep a
            stable baseline while a long name simply continues below it. The title is
            never clamped or cut: `break-words` wraps unbroken strings so even a very
            long ROM-hack name fits the card and stays fully readable, and the native
            tooltip still exposes it verbatim.
          */}
          <h3
            title={title && title.length > 40 ? title : undefined}
            className={`font-display leading-snug font-bold text-white break-words min-h-[49.5px] transition-colors duration-300 group-hover:text-brand-400 ${titleSizeFor(title)}`}
          >
            <Link to={to} className="transition-colors duration-300">{title}</Link>
          </h3>
          <p className="mt-0.5 text-sm text-neutral-500">by {author || "Unknown"}</p>
        </div>

        <MetaChips baseGame={baseGame} platform={platform} />
        <Stars rating={shown.value} votes={shown.votes} />

        {!compact && (
          <p className="line-clamp-2 text-sm leading-relaxed text-neutral-400">{description || "No description available."}</p>
        )}

        {showActions && (
          <div className="mt-auto flex gap-2 pt-2">
            <Link to={to} className="flex min-h-[46px] flex-1 items-center justify-center rounded-lg bg-brand px-4 py-3 text-center text-sm font-semibold text-oncolor transition duration-300 hover:bg-brand-600 hover:shadow-glow-sm active:translate-y-px">
              Release details & setup
            </Link>
          </div>
        )}
      </div>
    </motion.article>
  );
}
