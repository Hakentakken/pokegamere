import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { EASE, useReducedMotionSafe } from "../lib/motion";

type Props = {
  children: ReactNode;
  /** Keep essential page content visible in SSR and before hydration. */
  animateEntrance?: boolean;
};

/**
 * Page entrance.
 *
 * The intent is a *cut*, not a scroll: the new route cross-fades into place
 * while a brand hairline draws itself across the top edge. Deliberately there is
 * no full-screen overlay — an opaque curtain on top of a dark page is what used
 * to read as a black flash — and no scaling, which would reflow sticky elements
 * and blur text mid-animation.
 *
 * The vertical travel is 8px, an order of magnitude below a line of text, so it
 * registers as settling rather than scrolling.
 */
export default function PageWrapper({ children, animateEntrance = true }: Props) {
  const reduceMotion = useReducedMotionSafe();

  return (
    <motion.div
      initial={animateEntrance && !reduceMotion ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.4, ease: EASE.out }}
      className="relative"
    >
      {/* Skip to content link for keyboard users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-brand-500 focus:text-white focus:rounded-lg"
      >
        Skip to main content
      </a>

      {/* The cut: a light drawn across the top edge, never covering content. */}
      {!reduceMotion && (
        <motion.span
          aria-hidden="true"
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: [0, 1, 1], opacity: [0, 0.9, 0] }}
          transition={{ duration: 0.75, ease: EASE.inOut, times: [0, 0.4, 1] }}
          className="pointer-events-none absolute inset-x-0 top-0 z-30 h-px origin-left bg-gradient-to-r from-brand-500 via-brand-400/70 to-transparent"
        />
      )}
      {children}
    </motion.div>
  );
}
