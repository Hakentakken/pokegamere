import { useState } from "react";
import { motion } from "framer-motion";
import {
  REACTIONS,
  useDownloadUnlocked,
  useHackStats,
  type Reaction,
} from "../../lib/hackStats";

const STAR_PATH =
  "M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.6z";

const HOVER_LABELS: Record<number, string> = {
  1: "Not for me",
  2: "Needs work",
  3: "Decent",
  4: "Great",
  5: "Masterpiece",
};

type Props = {
  hackId: string;
  title: string;
  catalogueRating?: number;
};

/**
 * "Player verdict" — the community rating + reaction row for one hack.
 *
 * Locked until the visitor clicks a download button for this game
 * (useDownloadUnlocked); afterwards they can rate 1–5 and pick one
 * reaction, and change their mind any time. Before the SQL migration is
 * applied (or if Supabase is unreachable) the panel falls back to the
 * catalogue rating and explains that player ratings open soon.
 */
export default function HackRatingPanel({ hackId, title, catalogueRating = 0 }: Props) {
  const { stats, myVotes, usingCommunityRatings, statsReady, applyRating, applyReaction } =
    useHackStats();
  const unlocked = useDownloadUnlocked(hackId);
  const row = stats.get(hackId);
  const mine = myVotes.get(hackId);
  const myRating = mine?.rating ?? null;
  const myReaction = mine?.reaction ?? null;

  const [hover, setHover] = useState<number | null>(null);
  const [busy, setBusy] = useState<"rating" | "reaction" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justRated, setJustRated] = useState(false);

  const average = row && row.rating_count > 0 && row.rating_avg != null ? Number(row.rating_avg) : null;
  const shownCount = row?.rating_count ?? 0;
  const totalReactions =
    (row?.love_count ?? 0) + (row?.enjoy_count ?? 0) + (row?.meh_count ?? 0) + (row?.dislike_count ?? 0);

  const reactionCount = (key: Reaction) =>
    key === "love" ? row?.love_count ?? 0
    : key === "enjoy" ? row?.enjoy_count ?? 0
    : key === "meh" ? row?.meh_count ?? 0
    : row?.dislike_count ?? 0;

  const handleRate = async (value: number) => {
    setError(null);
    setBusy("rating");
    try {
      await applyRating(hackId, value);
      setJustRated(true);
    } catch {
      setError("Couldn't save your rating — please try again in a moment.");
    } finally {
      setBusy(null);
    }
  };

  const handleReact = async (key: Reaction) => {
    setError(null);
    setBusy("reaction");
    try {
      await applyReaction(hackId, myReaction === key ? null : key);
    } catch {
      setError("Couldn't save your reaction — please try again in a moment.");
    } finally {
      setBusy(null);
    }
  };

  const communityOff = statsReady && !usingCommunityRatings;

  return (
    <section aria-labelledby="player-verdict" className="relative border-t border-white/10">
      <div className="shell band-tight">
        <div className="glass relative overflow-hidden rounded-3xl p-8 sm:p-10">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-0 h-64 w-64 rounded-full bg-brand-600/15 blur-3xl"
          />
          <div className="relative grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
            {/* Left: headline average */}
            <div>
              <span className="eyebrow">
                <span className="h-px w-8 bg-brand/70" aria-hidden="true" />
                Player verdict
              </span>
              <h2
                id="player-verdict"
                className="type-display mt-6 font-display font-bold text-balance text-white"
              >
                {average != null ? (
                  <>
                    {average.toFixed(1)} from {shownCount}{" "}
                    {shownCount === 1 ? "player" : "players"}
                  </>
                ) : (
                  "Be the first to rate it"
                )}
              </h2>
              <p className="mt-4 leading-relaxed text-neutral-400">
                {average != null
                  ? `Real ratings from visitors who downloaded ${title}.`
                  : usingCommunityRatings
                    ? `Anyone who downloads ${title} can leave the first rating — and a reaction below.`
                    : `Catalogue rating ${catalogueRating || 0} / 5 for now. Player ratings open soon.`}
              </p>
              <div className="mt-6 flex items-center gap-0.5 text-gold-400" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((n) => {
                  const filled = average != null ? n <= Math.round(average) : n <= Math.round(catalogueRating || 0);
                  return (
                    <svg
                      key={n}
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill={filled ? "currentColor" : "none"}
                      stroke="currentColor"
                      strokeWidth="1.4"
                    >
                      <path d={STAR_PATH} />
                    </svg>
                  );
                })}
                <span className="ml-2 text-sm text-neutral-500">
                  {average != null ? `${average.toFixed(1)} / 5` : `${catalogueRating || 0} / 5 catalogue`}
                </span>
              </div>
              {totalReactions > 0 && (
                <p className="mt-3 font-mono text-[11px] tracking-[0.2em] text-neutral-500 uppercase">
                  {totalReactions} {totalReactions === 1 ? "reaction" : "reactions"} so far
                </p>
              )}
            </div>

            {/* Right: interactive rating + reactions */}
            <div>
              {!unlocked ? (
                <div className="flex h-full flex-col justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-6 sm:p-8" role="status">
                  <p className="font-display text-lg font-bold text-white">
                    <span aria-hidden="true">🔒 </span>Download to unlock rating &amp; reactions
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-400">
                    Hit any download button for {title} above and this panel unlocks right away —
                    rate the game 1–5 stars and leave a reaction. No account needed, and you can
                    change your vote any time.
                  </p>
                  <a href="#downloads" className="btn-hero-ghost mt-5 self-start text-sm">
                    Jump to download ↓
                  </a>
                </div>
              ) : communityOff ? (
                <div className="flex h-full flex-col justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-6 sm:p-8" role="status">
                  <p className="font-display text-lg font-bold text-white">Ratings open soon</p>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-400">
                    Player ratings aren&apos;t live yet — check back after the next catalogue
                    update. The catalogue rating on this page still applies.
                  </p>
                </div>
              ) : (
                <RatingControls
                  title={title}
                  myRating={myRating}
                  myReaction={myReaction}
                  busy={busy}
                  error={error}
                  justRated={justRated}
                  hover={hover}
                  setHover={setHover}
                  onRate={(v) => void handleRate(v)}
                  onReact={(k) => void handleReact(k)}
                  reactionCount={reactionCount}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

type ControlsProps = {
  title: string;
  myRating: number | null;
  myReaction: Reaction | null;
  busy: "rating" | "reaction" | null;
  error: string | null;
  justRated: boolean;
  hover: number | null;
  setHover: (n: number | null) => void;
  onRate: (v: number) => void;
  onReact: (k: Reaction) => void;
  reactionCount: (k: Reaction) => number;
};

function RatingControls(p: ControlsProps) {
  const displayStars = p.hover ?? p.myRating ?? 0;
  const hoverLabel = p.hover ? HOVER_LABELS[p.hover] : null;
  return (
    <div>
      <p className="type-overline text-neutral-500">
        {p.myRating ? "You rated this" : "Rate this game"}
        {p.justRated && !p.error && (
          <span className="ml-2 normal-case tracking-normal text-emerald-400">
            — thanks! Change it any time.
          </span>
        )}
      </p>
      <div
        className="mt-3 flex items-center gap-1"
        role="radiogroup"
        aria-label={`Rate ${p.title} from 1 to 5 stars`}
        onMouseLeave={() => p.setHover(null)}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <motion.button
            key={n}
            type="button"
            role="radio"
            aria-checked={p.myRating === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}${HOVER_LABELS[n] ? ` — ${HOVER_LABELS[n]}` : ""}`}
            disabled={p.busy === "rating"}
            onMouseEnter={() => p.setHover(n)}
            onFocus={() => p.setHover(n)}
            onBlur={() => p.setHover(null)}
            onClick={() => p.onRate(n)}
            whileTap={{ scale: 0.82 }}
            className={`p-1 transition-colors duration-200 disabled:opacity-50 ${
              n <= displayStars ? "text-gold-400" : "text-neutral-600 hover:text-gold-400"
            }`}
          >
            <svg
              width="34"
              height="34"
              viewBox="0 0 24 24"
              fill={n <= displayStars ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="1.3"
              aria-hidden="true"
            >
              <path d={STAR_PATH} />
            </svg>
          </motion.button>
        ))}
        <span className="ml-3 min-w-24 text-sm text-neutral-400" aria-live="polite">
          {hoverLabel ?? (p.myRating ? `Your rating: ${p.myRating}/5` : "")}
        </span>
      </div>

      <p className="type-overline mt-8 text-neutral-500">
        {p.myReaction ? "Your reaction" : "How did it land?"}
      </p>


      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={`React to ${p.title}`}>
        {REACTIONS.map(({ key, emoji, label }) => {
          const active = p.myReaction === key;
          const count = p.reactionCount(key);
          return (
            <motion.button
              key={key}
              type="button"
              aria-pressed={active}
              aria-label={`${label}${count > 0 ? ` — ${count} ${count === 1 ? "vote" : "votes"}` : ""}`}
              disabled={p.busy === "reaction"}
              onClick={() => p.onReact(key)}
              whileTap={{ scale: 0.94 }}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition duration-300 disabled:opacity-50 ${
                active
                  ? "border-brand/60 bg-brand/15 text-white shadow-glow-sm"
                  : "border-white/12 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white"
              }`}
            >
              <span aria-hidden="true">{emoji}</span>
              {label}
              {count > 0 && (
                <span className={`font-mono text-xs ${active ? "text-brand-300" : "text-neutral-500"}`}>
                  {count}
                </span>
              )}
            </motion.button>
          );
        })}
      </div>

      {p.error && (
        <p className="mt-4 text-sm text-red-400" role="alert">
          {p.error}
        </p>
      )}
      <p className="mt-5 font-mono text-[10px] leading-relaxed tracking-[0.18em] text-neutral-600 uppercase">
        No account needed · one vote per browser · change or clear any time
      </p>
    </div>
  );
}
