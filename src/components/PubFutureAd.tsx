import { useEffect, useRef } from "react";

declare global {
  interface Window {
    pubfuturetag?: Array<{ unit: string; id: string }>;
  }
}

type PubFutureAdProps = {
  unit: string;
  id: string;
  className?: string;
  slotClassName?: string;
  label?: string;
};

/**
 * SSR-safe wrapper for PubFuture display ad units.
 *
 * Keeps an explicit, non-zero container box so SSP scripts can measure the
 * slot properly and queues visible slots on the client.
 *
 * SPA-safe: every mount re-queues the slot so PubFuture re-fills after React
 * Router navigation (old slots unmount, new slots mount with fresh IDs). The
 * `pfQueued` guard is intentionally omitted — each mount creates a fresh DOM
 * element, so re-queueing on every mount is required for single-page apps.
 */
export default function PubFutureAd({
  unit,
  id,
  className = "",
  slotClassName = "min-h-[100px] w-full",
  label = "Advertisement",
}: PubFutureAdProps) {
  const slotRef = useRef<HTMLDivElement>(null);
  const hasQueuedRef = useRef(false);

  useEffect(() => {
    const el = slotRef.current;
    if (!el) return;

    const queueWhenVisible = () => {
      if (hasQueuedRef.current || el.getClientRects().length === 0) return;

      // Queue only visible slots so responsive side rails don't request ads on
      // narrow screens where they are intentionally hidden. The resize listener
      // also lets a slot load if the viewport crosses its desktop breakpoint.
      try {
        window.pubfuturetag = window.pubfuturetag || [];
        window.pubfuturetag.push({ unit, id });
        hasQueuedRef.current = true;
      } catch {
        // Ad blockers or restricted environments must never break the page.
      }
    };

    queueWhenVisible();
    window.addEventListener("resize", queueWhenVisible, { passive: true });
    return () => window.removeEventListener("resize", queueWhenVisible);
  }, [unit, id]);

  return (
    <aside
      aria-label={label}
      className={`flex w-full flex-col items-center justify-center px-4 py-4 ${className}`}
    >
      <span className="mb-2 text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-500">
        {label}
      </span>
      <div
        ref={slotRef}
        id={id}
        data-format="display"
        style={{ colorScheme: "light" }}
        className={`mx-auto block max-w-full overflow-visible text-center ${slotClassName}`}
      />
    </aside>
  );
}
