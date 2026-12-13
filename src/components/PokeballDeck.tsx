import { lazy, Suspense, useCallback, useMemo, useRef, useState, type MouseEvent } from "react";
import { AnimatePresence, motion, useInView } from "framer-motion";
import { Link } from "react-router-dom";
import CoverImage from "./CoverImage";
import SceneBoundary from "./SceneBoundary";
import type { HackRecord } from "../lib/catalogue";
import { useMotionPrefs, usePageVisible } from "../lib/motion";
import { effectiveRating, useHackStats } from "../lib/hackStats";

const PokeballScene = lazy(() => import("./PokeballScene"));

type Props = {
  hacks: HackRecord[];
  loading?: boolean;
  /** Changes when search, sort or filters change, so the deck re-deals. */
  shuffleKey: string;
  eyebrow: string;
  title: string;
  description: string;
};

type DeckOrder = { scope: string; ids: string[] };
type Selection = { scope: string; index: number };

function hackHref(hack: HackRecord) {
  return hack.slug ? `/hacks/${hack.slug}` : `/hack/${hack.id}`;
}

/** A filter-aware trading-card carousel staged on a CSS 3D Poké Ball. */
export default function PokeballDeck({
  hacks,
  loading = false,
  shuffleKey,
  eyebrow,
  title,
  description,
}: Props) {
  const { reduced, coarse } = useMotionPrefs();
  const { stats } = useHackStats();
  const pageVisible = usePageVisible();
  const [manualOrder, setManualOrder] = useState<DeckOrder | null>(null);
  const [selection, setSelection] = useState<Selection>({ scope: shuffleKey, index: 0 });
  const [direction, setDirection] = useState(1);
  const [shuffleCount, setShuffleCount] = useState(0);
  const ballRef = useRef<HTMLButtonElement>(null);
  const ballVisible = useInView(ballRef, { once: false, margin: "180px 0px" });
  const sceneEnabled = useInView(ballRef, { once: true, margin: "180px 0px" });
  const [ballReady, setBallReady] = useState(false);
  const markBallReady = useCallback(() => setBallReady(true), []);

  const byId = useMemo(() => new Map(hacks.map((hack) => [hack.id, hack])), [hacks]);
  const scope = `${shuffleKey}:${hacks.map((hack) => hack.id).join(",")}`;
  const orderedHacks = useMemo(() => {
    if (manualOrder?.scope !== scope) return hacks;
    return manualOrder.ids.flatMap((id) => {
      const hack = byId.get(id);
      return hack ? [hack] : [];
    });
  }, [byId, hacks, manualOrder, scope]);

  const total = orderedHacks.length;
  const currentIndex = selection.scope === scope && total
    ? selection.index % total
    : 0;
  const active = orderedHacks[currentIndex] ?? null;
  const activeShown = active ? effectiveRating(stats, active.id, active.rating) : null;
  const reduce = reduced;

  const move = (step: -1 | 1) => {
    if (total < 2) return;
    setDirection(step);
    setSelection({ scope, index: (currentIndex + step + total) % total });
  };

  const shuffle = () => {
    if (total < 2) return;
    const next = [...orderedHacks];
    for (let i = next.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    // Make every shuffle visibly deal a different release, even when the
    // random permutation happens to leave the current card on top.
    if (active && next[0]?.id === active.id) [next[0], next[1]] = [next[1], next[0]];
    setDirection(Math.random() < 0.5 ? -1 : 1);
    setManualOrder({ scope, ids: next.map((hack) => hack.id) });
    setSelection({ scope, index: 0 });
    setShuffleCount((count) => count + 1);
  };

  const shuffleFromCardEdge = (event: MouseEvent<HTMLElement>) => {
    const target = event.target;
    if (target instanceof Element && target.closest("a, button")) return;
    shuffle();
  };

  const shuffleFromStage = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof Element) || target.closest("a, button, .poke-deck__card")) return;
    shuffle();
  };

  const cardKey = active ? `${active.id}:${shuffleKey}:${shuffleCount}` : "empty";
  const entering = { opacity: 1, x: 0, y: 0, rotateY: 0, scale: 1 };

  return (
    <section className="poke-deck" aria-label="Browse ROM hacks as a card deck">
      <div className="shell poke-deck__layout">
        <div className="poke-deck__intro">
          <p className="eyebrow"><span className="poke-deck__eyebrow-dot" />{eyebrow}</p>
          <h2 className="poke-deck__title">{title}</h2>
          <p className="poke-deck__lede">{description}</p>
          <p className="poke-deck__hint">
            {loading ? "Shuffling the collection…" : "Turn the ball to deal the next adventure."}
          </p>
          {active && (
            <div className="poke-deck__current" aria-live="polite">
              <span className="poke-deck__current-label">Now on top</span>
              <span className="poke-deck__current-title">{active.title}</span>
              <span className="poke-deck__current-meta">
                {[active.baseGame, active.platform].filter(Boolean).join(" · ") || "Fan-made adventure"}
              </span>
            </div>
          )}
        </div>

        <div className="poke-deck__stage" aria-busy={loading} onClick={shuffleFromStage}>
          <div className="poke-deck__orbit poke-deck__orbit--one" aria-hidden="true" />
          <div className="poke-deck__orbit poke-deck__orbit--two" aria-hidden="true" />
          <div className="poke-deck__ground" aria-hidden="true" />

          <button
            ref={ballRef}
            type="button"
            className="poke-deck__ball-anchor"
            onClick={shuffle}
            disabled={total < 2}
            aria-label="Shuffle to another adventure"
          >
            <motion.div
              key={`ball:${shuffleCount}`}
              className="poke-deck__ball-roll"
              initial={reduce ? false : { x: direction * -24, rotateZ: direction * -16 }}
              animate={{ x: 0, rotateZ: 0 }}
              transition={{ duration: reduce ? 0 : 0.34, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className={`poke-deck__ball${ballReady && !coarse ? " poke-deck__ball--fallback-hidden" : ""}`}>
                <span className="poke-deck__ball-button"><span /></span>
              </div>
              <SceneBoundary onError={() => setBallReady(false)}>
                <Suspense fallback={null}>
                  {sceneEnabled && !coarse && <PokeballScene reducedMotion={reduce} visible={ballVisible && pageVisible} onReady={markBallReady} />}
                </Suspense>
              </SceneBoundary>
            </motion.div>
          </button>

          <div className="poke-deck__stack" aria-live="off">
            <motion.button
              key={`back-a:${shuffleCount}`}
              type="button"
              onClick={shuffle}
              disabled={total < 2}
              aria-label="Shuffle the adventure cards"
              className="poke-deck__card-back poke-deck__card-back--a"
              initial={reduce ? false : { opacity: 0, x: 12, y: -4, rotateZ: 13 }}
              animate={{ opacity: 1, x: 0, y: 0, rotateZ: 10 }}
              transition={{ duration: reduce ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            />
            <motion.button
              key={`back-b:${shuffleCount}`}
              type="button"
              onClick={shuffle}
              disabled={total < 2}
              aria-label="Shuffle the adventure cards"
              className="poke-deck__card-back poke-deck__card-back--b"
              initial={reduce ? false : { opacity: 0, x: -12, y: 5, rotateZ: -11 }}
              animate={{ opacity: 1, x: 0, y: 0, rotateZ: -8 }}
              transition={{ duration: reduce ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            />

            {loading ? (
              <div className="poke-deck__loading-card" aria-label="Loading hack cards">
                <span className="poke-deck__loading-ball" />
                <span className="poke-deck__loading-line" />
                <span className="poke-deck__loading-line poke-deck__loading-line--short" />
              </div>
            ) : (
              <AnimatePresence mode="popLayout" initial={false} custom={direction}>
                {active && (
                  <motion.article
                    key={cardKey}
                    custom={direction}
                    className="poke-deck__card"
                    onClick={shuffleFromCardEdge}
                    initial={reduce ? false : { opacity: 0, x: direction * 82, y: 24, rotateY: direction * 28, scale: 0.94 }}
                    animate={entering}
                    exit={reduce ? undefined : { opacity: 0, x: direction * -42, y: -5, rotateY: direction * -18, scale: 0.97 }}
                    transition={reduce
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 390, damping: 33, mass: 0.72 }}
                  >
                    <div className="poke-deck__card-inner">
                      <div className="poke-deck__card-topline">
                        <span>POKÉSMITH · ADVENTURE CARD</span>
                        <span
                          className="poke-deck__rating"
                          aria-label={
                            activeShown?.source === "community"
                              ? `Community rating ${activeShown.value.toFixed(1)} out of 5 from ${activeShown.votes} players`
                              : `Rating ${activeShown?.value.toFixed(1) ?? active.rating.toFixed(1)} out of 5`
                          }
                        >
                          <span aria-hidden="true">★</span>
                          {(activeShown?.value ?? active.rating).toFixed(1)}
                          {activeShown?.source === "community" && (
                            <span className="poke-deck__rating-votes">({activeShown.votes})</span>
                          )}
                        </span>
                      </div>

                      <Link to={hackHref(active)} className="poke-deck__art-link" aria-label={`Open ${active.title}`}>
                        <CoverImage
                          src={active.coverImage}
                          alt={active.title}
                          priority
                          className="poke-deck__art"
                          imgClassName="poke-deck__art-image"
                          scrimClassName="bg-gradient-to-t from-black/75 via-transparent to-black/10"
                        />
                        <span className="poke-deck__art-number">NO. {String(currentIndex + 1).padStart(2, "0")}</span>
                        <span className="poke-deck__art-status">{active.status || "NEW ADVENTURE"}</span>
                      </Link>

                      <Link to={hackHref(active)} className="poke-deck__card-copy-link">
                        <div className="poke-deck__card-copy">
                        <div className="poke-deck__title-row">
                          <h3>{active.title}</h3>
                          <span className="poke-deck__type-mark" aria-label="Poké Ball themed card" />
                        </div>
                        <p className="poke-deck__byline">TRAINER · {active.author || "UNKNOWN"}</p>
                        <p className="poke-deck__description">
                          {active.description || "A new fan-made adventure is waiting to be discovered."}
                        </p>
                        <div className="poke-deck__stats">
                          <span>{active.baseGame || "FAN GAME"}</span>
                          <span>{active.platform || "MULTI-PLATFORM"}</span>
                          <span className="poke-deck__details-cue">DETAILS ↗</span>
                        </div>
                        </div>
                      </Link>
                    </div>
                  </motion.article>
                )}
              </AnimatePresence>
            )}
          </div>

          {!loading && total > 0 && (
            <div className="poke-deck__controls" role="group" aria-label="Adventure deck controls">
              <button
                type="button"
                className="poke-deck__arrow"
                onClick={() => move(-1)}
                disabled={total < 2}
                aria-label="Previous adventure card"
              >
                <span aria-hidden="true">←</span>
              </button>
              <span className="poke-deck__counter" aria-live="polite">
                {String(currentIndex + 1).padStart(2, "0")} <i>/</i> {String(total).padStart(2, "0")}
              </span>
              <button
                type="button"
                className="poke-deck__arrow"
                onClick={() => move(1)}
                disabled={total < 2}
                aria-label="Next adventure card"
              >
                <span aria-hidden="true">→</span>
              </button>
              <span className="poke-deck__control-divider" aria-hidden="true" />
              <button
                type="button"
                className="poke-deck__shuffle"
                onClick={shuffle}
                disabled={total < 2}
                aria-label="Shuffle the filtered adventure deck"
              >
                <svg viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true">
                  <path d="M3 5h2.3c1.2 0 1.9.5 2.6 1.5l4.2 6c.7 1 1.4 1.5 2.6 1.5H17M14 4h3v3M17 4l-3.2 3.2M3 15h2.3c1.2 0 1.9-.5 2.6-1.5l.7-1M14 16h3v-3M17 16l-2.2-2.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Shuffle deck
              </button>
            </div>
          )}

          {!loading && total === 0 && (
            <div className="poke-deck__empty" role="status">
              <span>No cards found for this search.</span>
              <span>Try another game or platform.</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
