import { useLocation, useNavigation, useRef } from "react-router-dom";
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
  const navigate = useNavigation();
  const ballRef = useRef<HTMLDivElement>(null);
  const [transitionComplete, setTransitionComplete] = useState(false);

  // Listen for navigation changes from React Router
  useEffect(() => {
    const handler = () => {
      setTransitionComplete(false);
      // Schedule the animation after the new page mounts
      setTimeout(() => {
        // Trigger the entering ball animation
        if (ballRef.current) {
          ballRef.current.style.transition = "transform 0.8s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.6s ease";
          ballRef.current.style.transform = "translateX(0) scale(1)";
        }
      }, 100);
    };

    // "onNavigation" fires when the router changes URL
    const unlisten = navigate.onTransition(handler);
    return () => unlisten();
  }, [navigate]);

  useEffect(() => {
    // After the transition completes, reset state
    return () => setTransitionComplete(true);
  }, [transitionComplete]);

  if (!transitionComplete) return null;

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
        ref={ballRef}
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 poke-ball-size"
        style={{
          transition: "none",
          opacity: 1,
        }}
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
        style={{
          transition: "transform 0.8s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.6s ease",
          transform: "translateX(-100%) scale(0)",
          opacity: 0,
        }}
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