import { useEffect, useRef, useState } from "react";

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
 * Keeps an explicit, non-zero container box so SSP scripts always measure the
 * slot properly and queues each mounted DOM element on the client.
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
  const [queued, setQueued] = useState(false);

  useEffect(() => {
    const el = slotRef.current;
    if (!el || hasQueuedRef.current) return;

    // Queue on the next animation frame so layout dimensions are settled before
    // PubFuture measures the slot, while still failing soft under ad blockers.
    const frame = window.requestAnimationFrame(() => {
      if (hasQueuedRef.current) return;
      try {
        window.pubfuturetag = window.pubfuturetag || [];
        window.pubfuturetag.push({ unit, id });
        hasQueuedRef.current = true;
        setQueued(true);
      } catch {
        // Ad blockers or restricted environments must never break the page.
      }
    });

    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [unit, id]);

  return (
    <aside
      aria-label={label}
      className={`flex w-full flex-col items-center justify-center px-4 py-6 ${className}`}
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
        data-pf-queued={queued ? "1" : "0"}
      />
    </aside>
  );
}
