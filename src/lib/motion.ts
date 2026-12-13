import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";

/**
 * ============================================================
 *  MOTION SYSTEM
 * ============================================================
 *  Every animation in the app pulls its timing from here, so the
 *  experience speaks with one voice instead of ad-hoc numbers.
 *
 *  Scale
 *    micro      150-250ms   buttons, icons, small state changes
 *    component  300-700ms   cards, images, menus, drawers
 *    section    600-1200ms  major content reveals
 *    cinematic  1000ms+     hero sequences, page transitions
 */

/** Easings. `out` decelerates hard (entrances), `inOut` loops, `exit` accelerates away. */
export const EASE = {
  out: [0.22, 1, 0.36, 1] as const,
  emphasis: [0.16, 1, 0.3, 1] as const,
  inOut: [0.65, 0, 0.35, 1] as const,
  exit: [0.4, 0, 1, 1] as const,
};

/** Duration bands, in seconds. */
export const DUR = {
  micro: 0.18,
  component: 0.45,
  section: 0.85,
  cinematic: 1.25,
};

/** Stagger steps between siblings, in seconds. */
export const STEP = {
  tight: 0.06,
  base: 0.09,
  loose: 0.14,
};

/**
 * Index-based stagger that stops growing after `cap` items — a 40-card grid
 * must not take nine seconds to finish appearing.
 */
export function stagger(i: number, step: number = STEP.base, cap = 6): number {
  return Math.min(i, cap) * step;
}

/** Shared viewport config so reveals trigger at the same depth everywhere. */
export const VIEWPORT = {
  once: true,
  margin: "0px 0px -10% 0px",
} as const;

/** A snappy spring for layout/indicator movement (tabs, active nav pill). */
export const SPRING = {
  type: "spring" as const,
  stiffness: 320,
  damping: 32,
  mass: 0.7,
};

/**
 * True when the user has asked for less motion — the case where every
 * non-essential animation must be dropped or simplified.
 */
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
const serverMotionPreference = () => false;
const readMotionPreference = () => window.matchMedia(reducedMotionQuery).matches;
function subscribeMotionPreference(onChange: () => void) {
  const query = window.matchMedia(reducedMotionQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

export function useReducedMotionSafe() {
  // The first hydration render must match SSR. Read the actual preference
  // immediately afterwards, and keep responding to OS preference changes.
  return useSyncExternalStore(subscribeMotionPreference, readMotionPreference, serverMotionPreference);
}

/**
 * Touch-device detection. Parallax and pointer-tracked depth are pointless on
 * a phone (and expensive), so the motion system switches to a simpler,
 * intentional mobile choreography instead of shrinking the desktop one.
 */
export function useCoarsePointer() {
  const [coarse, setCoarse] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(pointer: coarse)");
    const update = () => setCoarse(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return coarse;
}

/**
 * The single gate every scroll/pointer effect should check.
 * `parallax` is only true on a mouse-driven, motion-tolerant viewport.
 */
export function useMotionPrefs() {
  const reduced = useReducedMotionSafe();
  const coarse = useCoarsePointer();
  return { reduced, coarse, parallax: !reduced && !coarse };
}

/** Keep decorative loops idle when their section cannot be seen. Browsers
 * without IntersectionObserver keep the previous always-visible behaviour. */
export function useElementVisible(ref: RefObject<Element | null>) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
    }, { threshold: 0.01 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return visible;
}

/** Avoid spending animation work while this tab is in the background. */
export function usePageVisible() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== "hidden");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  return visible;
}

/** True on narrow viewports — used to simplify choreography on phones. */
export function useNarrow(below = 768) {
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia(`(max-width: ${below - 1}px)`);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [below]);

  return narrow;
}
