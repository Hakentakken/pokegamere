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
 * slot properly and queues slots shortly before they enter the viewport.
 *
 * SPA-safe: every mounted slot is queued once when it approaches the viewport.
 * CSS-hidden responsive alternatives stay idle, and offscreen slots do not
 * make ad requests until a visitor scrolls near them.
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

    const queueSlot = () => {
      if (hasQueuedRef.current || el.getClientRects().length === 0) return false;

      try {
        window.pubfuturetag = window.pubfuturetag || [];
        window.pubfuturetag.push({ unit, id });
        hasQueuedRef.current = true;
        return true;
      } catch {
        // Ad blockers or restricted environments must never break the page.
        return false;
      }
    };

    if (typeof IntersectionObserver === "undefined") {
      queueSlot();
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting) && queueSlot()) {
        observer.disconnect();
      }
    }, { rootMargin: "300px 0px", threshold: 0.01 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [unit, id]);

  return (
    <aside
      aria-label={label}
      className={`flex w-full flex-col items-center justify-center px-2 py-4 sm:px-4 ${className}`}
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
