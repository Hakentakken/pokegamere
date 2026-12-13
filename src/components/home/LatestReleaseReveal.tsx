import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";
import CoverImage from "../CoverImage";
import type { HackRecord } from "../../lib/catalogue";
import { useMotionPrefs } from "../../lib/motion";

type Props = {
  hack: HackRecord | null;
  loading: boolean;
};

function hackHref(hack: HackRecord) {
  return hack.slug ? `/hacks/${hack.slug}` : `/hack/${hack.id}`;
}

/** A Poké Ball inspired reveal for the newest catalogue listing. */
export default function LatestReleaseReveal({ hack, loading }: Props) {
  const [revealed, setRevealed] = useState(false);
  const { reduced, coarse } = useMotionPrefs();
  const transition = reduced
    ? { duration: 0 }
    : { duration: 0.42, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <section className="latest-release" aria-labelledby="latest-release-title">
      <div className="shell">
        <div className="latest-release__heading">
          <div>
            <p className="eyebrow"><span className="poke-deck__eyebrow-dot" />NEW RELEASE · FRESH FROM THE LAB</p>
            <h2 id="latest-release-title">A new adventure is hiding inside.</h2>
            <p>One Poké Ball. The newest hack in the collection. Ready to see what just dropped?</p>
          </div>
          <span className="latest-release__stamp" aria-hidden="true">LATEST<br />DROP</span>
        </div>

        {loading ? (
          <div className="latest-release__panel latest-release__panel--loading" aria-label="Loading the latest release">
            <div className="latest-release__art-skeleton" />
            <div className="latest-release__copy-skeleton"><span /><span /><span /></div>
          </div>
        ) : hack ? (
          <div className={`latest-release__panel${revealed ? " is-revealed" : ""}`}>
            <div className="latest-release__art-wrap">
              <CoverImage
                src={hack.coverImage}
                alt=""
                priority
                zoom={false}
                className="latest-release__art"
                imgClassName={`latest-release__image${revealed ? " latest-release__image--revealed" : " latest-release__image--hidden"}`}
              />
              <div className="latest-release__art-shade" aria-hidden="true" />
              <span className="latest-release__art-label">
                {revealed ? "LATEST DROP" : "IDENTITY LOCKED"} · {hack.platform || "NEW ADVENTURE"}
              </span>
              <AnimatePresence>
                {!revealed && (
                  <motion.div
                    className="latest-release__ball-stage"
                    initial={reduced ? false : { opacity: 0, scale: 0.78, rotate: -18 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.55, rotate: 24, y: -22 }}
                    transition={transition}
                  >
                    <motion.button
                      type="button"
                      className="latest-release__ball-button"
                      onClick={() => setRevealed(true)}
                      aria-label={`Reveal the newest release, ${hack.title}`}
                      whileHover={!reduced && !coarse ? { scale: 1.06 } : undefined}
                      whileTap={!reduced ? { scale: 0.94 } : undefined}
                    >
                      <span className="latest-release__ball" aria-hidden="true"><span /></span>
                      <span className="latest-release__ball-caption">TAP TO REVEAL</span>
                    </motion.button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="latest-release__copy" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                {revealed ? (
                  <motion.div
                    key={`revealed:${hack.id}`}
                    className="latest-release__revealed-copy"
                    initial={reduced ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? undefined : { opacity: 0, y: -8 }}
                    transition={transition}
                  >
                    <p className="latest-release__micro-label"><span /> JUST ADDED TO THE COLLECTION</p>
                    <h3>{hack.title}</h3>
                    <p className="latest-release__creator">CREATED BY {hack.author || "AN UNKNOWN TRAINER"}</p>
                    <p className="latest-release__description">
                      {hack.description || "A fresh fan-made adventure has just arrived. Open the release to explore its details."}
                    </p>
                    <div className="latest-release__tags">
                      {[hack.baseGame, hack.platform, hack.status].filter(Boolean).slice(0, 3).map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </div>
                    <div className="latest-release__actions">
                      <Link to={hackHref(hack)} className="latest-release__open-link">
                        Explore this release <span aria-hidden="true">→</span>
                      </Link>
                      <button type="button" className="latest-release__reset" onClick={() => setRevealed(false)}>
                        Hide reveal
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key={`clue:${hack.id}`}
                    className="latest-release__clue"
                    initial={reduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? undefined : { opacity: 0, y: -8 }}
                    transition={transition}
                  >
                    <p className="latest-release__micro-label"><span /> WHO'S JOINING THE ADVENTURE?</p>
                    <h3>Can you guess the newest drop?</h3>
                    <p>Its artwork is under wraps. Open the ball to reveal the latest hack added to PokéSmith.</p>
                    <button type="button" className="latest-release__reveal-link" onClick={() => setRevealed(true)}>
                      Reveal the latest hack <span aria-hidden="true">↗</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        ) : (
          <div className="latest-release__empty">
            <span className="latest-release__empty-ball" aria-hidden="true" />
            <div><h3>The next adventure is on its way.</h3><p>New releases will appear here as soon as they join the collection.</p></div>
            <Link to="/hacks">Browse all hacks <span aria-hidden="true">→</span></Link>
          </div>
        )}
      </div>
    </section>
  );
}
