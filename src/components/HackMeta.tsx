/**
 * Shared metadata atoms for a game record — used by the card, the featured
 * moment and the detail page so a hack's identity always looks the same.
 */

const STAR_PATH = "M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8L12 3.6z";

/**
 * Star rating display. With `votes > 0` this is the real community average:
 * fractional fill (4.5 stars shows a half-filled fifth star) and the player
 * count next to the value. Without votes it renders the catalogue rating
 * exactly as before.
 */
export function Stars({
  rating,
  size = 13,
  votes = 0,
}: {
  rating: number;
  size?: number;
  /** Number of player ratings behind `rating`; 0 = catalogue rating. */
  votes?: number;
}) {
  const value = rating || 0;
  const community = votes > 0;
  const label = community
    ? `Community rating ${value.toFixed(1)} out of 5 from ${votes} ${votes === 1 ? "player" : "players"}`
    : `Rating ${value} out of 5`;
  return (
    <div className="flex items-center gap-0.5 text-gold-400" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => {
        if (!community) {
          const filled = n <= Math.round(value);
          return (
            <svg key={n} width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
              <path d={STAR_PATH} />
            </svg>
          );
        }
        const fillPct = Math.max(0, Math.min(1, value - (n - 1))) * 100;
        return (
          <span key={n} className="relative inline-block" style={{ width: size, height: size }} aria-hidden="true">
            <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" className="absolute inset-0">
              <path d={STAR_PATH} />
            </svg>
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fillPct}%` }}>
              <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.4">
                <path d={STAR_PATH} />
              </svg>
            </span>
          </span>
        );
      })}
      <span className="ml-1.5 text-xs text-neutral-500">
        {community ? `${value.toFixed(1)} · ${votes} player${votes === 1 ? "" : "s"}` : `(${value})`}
      </span>
    </div>
  );
}

export function MetaChips({ baseGame, platform }: { baseGame: string; platform: string }) {
  return (
    <div className="flex flex-wrap gap-2 text-xs">
      {baseGame && <span className="rounded-full border border-brand/30 bg-brand/10 px-3 py-1 font-medium text-brand-300">{baseGame}</span>}
      {platform && <span className="rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 font-medium text-sky-300">{platform}</span>}
    </div>
  );
}

/** Term / value row used in editorial metadata rails. */
export function MetaRow({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="type-overline text-neutral-600">{term}</dt>
      <dd className="mt-1.5 font-display text-sm font-medium text-white">{value}</dd>
    </div>
  );
}