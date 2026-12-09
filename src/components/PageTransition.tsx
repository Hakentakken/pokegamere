import { useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";

/**
 * PageTransition — optional cross-page flourish.
 *
 * On every navigation (e.g. `/` → `/hacks`):
 * 1. A Poké Ball icon scales up, then "rolls" across the screen
 *    to the new page's entry point.
 * 2. The new page fades in.
 *
 * Zero Supabase requests — purely client-side CSS/JS animation.
 */
export default function PageTransition() {
  const location = useLocation();
  const [settledPath, setSettledPath] = useState(location.pathname);
  const transitioning = settledPath !== location.pathname;

  useEffect(() => {
    if (!transitioning) return;
    const timeout = window.setTimeout(() => setSettledPath(location.pathname), 900);
    return () => window.clearTimeout(timeout);
  }, [location.pathname, transitioning]);

  if (!transitioning) return null;

  return (
    <div
      className="fixed inset-0 pointer-events-none z-50"
      style={{
        overflow: "hidden",
        transition: "background 0.5s ease",
        background:
          location.pathname === "/hacks"
            ? "rgb(15 23 42)"
            : location.pathname === "/"
            ? "rgb(255 255 255)"
            : "rgb(240 240 245)",
      }}
    >
      {/* Departing ball — scales up and "rolls" off */}
      <motion.div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 poke-ball-size"
        initial={{ x: -120, rotate: -180, scale: 0.4, opacity: 0 }}
        animate={{ x: 120, rotate: 360, scale: 1, opacity: [0, 1, 0] }}
        transition={{ duration: 0.9, ease: "easeInOut" }}
      >
        <svg
          width="48"
          height="48"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="icon"
        >
          <path
            d="M2 7h10M8.5 3.5 12 7l-3.5 3.5"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </motion.div>

      {/* Arriving ball — fades in after the departing one leaves */}
      <motion.div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 poke-ball-size"
        initial={{ x: -120, rotate: -180, scale: 0.4, opacity: 0 }}
        animate={{ x: 0, rotate: 0, scale: 1, opacity: [0, 1, 0] }}
        transition={{ duration: 0.9, ease: "easeInOut", delay: 0.15 }}
      >
        <svg
          width="48"
          height="48"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="icon"
        >
          <path
            d="M2 7h10M8.5 3.5 12 7l-3.5 3.5"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </motion.div>
    </div>
  );
}
