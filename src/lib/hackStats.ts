import { createContext, useCallback, useContext, useSyncExternalStore } from "react";

/**
 * Real visitor ratings & reactions for every hack.
 *
 * Identity: there is no account. Each browser gets a random `voter_id`
 * (UUID) stored in localStorage, so one browser casts one rating and one
 * reaction per hack — both changeable, both erasable by clearing storage.
 * The database enforces the same rule with (hack_id, voter_id) primary keys
 * (see supabase/add-ratings.sql).
 *
 * Gate: voting unlocks only after the visitor clicks a download button for
 * that hack on this device. The unlock is remembered in localStorage, so it
 * persists across visits; it is never set anywhere else.
 */

export type Reaction = "love" | "enjoy" | "meh" | "dislike";

export const REACTIONS: { key: Reaction; emoji: string; label: string }[] = [
  { key: "love", emoji: "❤️", label: "Love it" },
  { key: "enjoy", emoji: "👍", label: "Enjoyed" },
  { key: "meh", emoji: "😐", label: "Meh" },
  { key: "dislike", emoji: "👎", label: "Not for me" },
];

export type HackStats = {
  hack_id: string;
  rating_count: number;
  rating_avg: number | null;
  love_count: number;
  enjoy_count: number;
  meh_count: number;
  dislike_count: number;
};

export type MyVotes = {
  rating: number | null;
  reaction: Reaction | null;
};

const VOTER_KEY = "pokesmith:voter-id";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MY_VOTES_KEY = "pokesmith:my-votes";
const DOWNLOAD_KEY_PREFIX = "pokesmith:downloaded:";
export const DOWNLOAD_UNLOCKED_EVENT = "pokesmith:download-unlocked";

// ------------------------------------------------------------ voter identity

/** Stable anonymous id for this browser (created on first use). SSR-safe. */
export function getVoterId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const existing = window.localStorage.getItem(VOTER_KEY);
    if (existing && UUID_PATTERN.test(existing)) return existing;
    const created = createUuid();
    window.localStorage.setItem(VOTER_KEY, created);
    return created;
  } catch {
    return null; // storage blocked — voting simply stays unavailable
  }
}

function createUuid(): string {
  const cryptoApi = window.crypto;
  if (typeof cryptoApi?.randomUUID === "function") return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  cryptoApi.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// ------------------------------------------------------- download-click gate

/** True once this browser has clicked a download button for the hack. */
export function hasDownloadedOnThisDevice(hackId: string): boolean {
  if (typeof window === "undefined" || !hackId) return false;
  try {
    return window.localStorage.getItem(`${DOWNLOAD_KEY_PREFIX}${hackId}`) === "1";
  } catch {
    return false;
  }
}

/** Record a download-button click; unlocks rating/reactions for this hack. */
export function markDownloadedOnThisDevice(hackId: string): void {
  if (typeof window === "undefined" || !hackId) return;
  try {
    window.localStorage.setItem(`${DOWNLOAD_KEY_PREFIX}${hackId}`, "1");
  } catch {
    /* storage blocked — the in-session unlock event below still applies */
  }
  window.dispatchEvent(new CustomEvent(DOWNLOAD_UNLOCKED_EVENT, { detail: hackId }));
}

/** Call from every download button's onClick for a hack. */
export function unlockOnDownload(hackId: string | undefined): void {
  if (hackId) markDownloadedOnThisDevice(hackId);
}

/**
 * True while this visitor may rate/react to the hack: they have clicked a
 * download button for it (now or in an earlier visit). Reads the persisted
 * flag through useSyncExternalStore so SSR and the first client render both
 * see "locked" — hydration stays identical, then the real value applies.
 */
export function useDownloadUnlocked(hackId: string | undefined): boolean {
  const { unlocked } = useHackStats();
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!hackId) return () => undefined;
      const check = (event: Event) => {
        if ((event as CustomEvent<string>).detail === hackId) onStoreChange();
      };
      window.addEventListener(DOWNLOAD_UNLOCKED_EVENT, check);
      window.addEventListener("storage", onStoreChange);
      return () => {
        window.removeEventListener(DOWNLOAD_UNLOCKED_EVENT, check);
        window.removeEventListener("storage", onStoreChange);
      };
    },
    [hackId],
  );
  const getSnapshot = useCallback(
    () => Boolean(hackId && hasDownloadedOnThisDevice(hackId)),
    [hackId],
  );
  const getServerSnapshot = useCallback(() => false, []);
  const fromStorage = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const unlockedHere = Boolean(hackId && unlocked.has(hackId));
  return fromStorage || unlockedHere;
}


// ------------------------------------------------------------------- reads

/** Aggregate stats via the same-origin, globally budgeted Worker endpoint. */
export async function fetchAllStats(): Promise<Map<string, HackStats>> {
  const response = await fetch("/api/ratings/stats", {
    method: "GET",
    headers: { Accept: "application/json" },
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Ratings unavailable (${response.status}).`);
  const data = (await response.json()) as HackStats[];
  const map = new Map<string, HackStats>();
  for (const row of data ?? []) {
    if (row?.hack_id) map.set(String(row.hack_id), row);
  }
  return map;
}

/** This browser's own selections stay local; they do not require database reads. */
export function fetchMyVotes(): Map<string, MyVotes> {
  const map = new Map<string, MyVotes>();
  if (typeof window === "undefined") return map;
  try {
    const saved = JSON.parse(window.localStorage.getItem(MY_VOTES_KEY) || "{}") as Record<string, MyVotes>;
    for (const [hackId, vote] of Object.entries(saved)) {
      const rating = Number.isInteger(vote?.rating) && vote.rating! >= 1 && vote.rating! <= 5 ? vote.rating : null;
      const reaction = REACTIONS.some((item) => item.key === vote?.reaction) ? vote.reaction : null;
      if (rating !== null || reaction !== null) map.set(hackId, { rating, reaction });
    }
  } catch {
    // Corrupted or blocked browser storage simply starts with no saved choices.
  }
  return map;
}

/** Persist the active browser's own vote after the Worker accepts it. */
export function rememberMyVote(hackId: string, update: Partial<MyVotes>): void {
  if (typeof window === "undefined") return;
  try {
    const saved = JSON.parse(window.localStorage.getItem(MY_VOTES_KEY) || "{}") as Record<string, MyVotes>;
    const current = saved[hackId] ?? { rating: null, reaction: null };
    const next = { ...current, ...update };
    if (next.rating === null && next.reaction === null) delete saved[hackId];
    else saved[hackId] = next;
    window.localStorage.setItem(MY_VOTES_KEY, JSON.stringify(saved));
  } catch {
    // The vote is still active in component state for this page view.
  }
}

// ------------------------------------------------------------------ writes

export async function submitRating(hackId: string, voterId: string, rating: number): Promise<HackStats> {
  return submitVote({ action: "rating", hackId, voterId, rating });
}

export async function submitReaction(hackId: string, voterId: string, reaction: Reaction | null): Promise<HackStats> {
  return submitVote({ action: "reaction", hackId, voterId, reaction });
}

type VoteRequest =
  | { action: "rating"; hackId: string; voterId: string; rating: number }
  | { action: "reaction"; hackId: string; voterId: string; reaction: Reaction | null };

async function submitVote(vote: VoteRequest): Promise<HackStats> {
  const response = await fetch("/api/ratings/vote", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    credentials: "same-origin",
    cache: "no-store",
    body: JSON.stringify(vote),
  });
  const payload = (await response.json().catch(() => null)) as { stats?: HackStats; error?: string } | null;
  if (!response.ok || !payload?.stats) {
    throw new Error(payload?.error || `Vote unavailable (${response.status}).`);
  }
  return payload.stats;
}

// ------------------------------------------------------------------- types

export type EffectiveRating = {
  /** Community average when players have voted, else the catalogue rating. */
  value: number;
  votes: number;
  source: "community" | "catalogue";
};

/** The rating a visitor should see for a hack right now. */
export function effectiveRating(
  stats: Map<string, HackStats> | undefined,
  hackId: string | undefined,
  catalogueRating: number | undefined,
): EffectiveRating {
  const row = hackId ? stats?.get(hackId) : undefined;
  if (row && row.rating_count > 0 && row.rating_avg != null) {
    return { value: Number(row.rating_avg), votes: row.rating_count, source: "community" };
  }
  return { value: catalogueRating || 0, votes: 0, source: "catalogue" };
}

export type HackStatsContextValue = {
  stats: Map<string, HackStats>;
  myVotes: Map<string, MyVotes>;
  /** Hack ids this browser has clicked a download button for. */
  unlocked: Set<string>;
  /** True once the first stats fetch has settled (success or failure). */
  statsReady: boolean;
  /** True when the hack_stats view answered — community ratings are live. */
  usingCommunityRatings: boolean;
  refreshStats: () => Promise<void>;
  unlockHack: (hackId: string) => void;
  applyRating: (hackId: string, rating: number) => Promise<void>;
  applyReaction: (hackId: string, reaction: Reaction | null) => Promise<void>;
};

const EMPTY_STATS = new Map<string, HackStats>();
const EMPTY_VOTES = new Map<string, MyVotes>();
const EMPTY_UNLOCKED = new Set<string>();

/**
 * Default context (SSR + any tree rendered without the provider): no
 * community data, nothing unlocked, catalogue ratings shown. The real
 * provider is mounted in main.tsx only, so server markup stays identical
 * to the client's first render and hydration cannot mismatch.
 */
export const HackStatsContext = createContext<HackStatsContextValue>({
  stats: EMPTY_STATS,
  myVotes: EMPTY_VOTES,
  unlocked: EMPTY_UNLOCKED,
  statsReady: false,
  usingCommunityRatings: false,
  refreshStats: async () => undefined,
  unlockHack: () => undefined,
  applyRating: async () => undefined,
  applyReaction: async () => undefined,
});

export function useHackStats(): HackStatsContextValue {
  return useContext(HackStatsContext);
}
