import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  DOWNLOAD_UNLOCKED_EVENT,
  HackStatsContext,
  fetchAllStats,
  fetchMyVotes,
  getVoterId,
  hasDownloadedOnThisDevice,
  rememberMyVote,
  submitRating,
  submitReaction,
  type HackStats,
  type MyVotes,
  type Reaction,
} from "../lib/hackStats";

/**
 * Loads community stats once + this browser's own votes from local storage, and
 * tracks which hacks this browser has unlocked rating access for (download
 * button clicked). Mounted client-side only (main.tsx); SSR renders with
 * the empty default context, so hydration stays identical.
 */
export default function HackStatsProvider({ children }: { children: ReactNode }) {
  const [stats, setStats] = useState<Map<string, HackStats>>(new Map());
  const [myVotes, setMyVotes] = useState<Map<string, MyVotes>>(new Map());
  const [unlocked, setUnlocked] = useState<Set<string>>(new Set());
  const [statsReady, setStatsReady] = useState(false);
  const [usingCommunityRatings, setUsingCommunityRatings] = useState(false);
  const voterIdRef = useRef<string | null>(null);

  const refreshStats = useCallback(async () => {
    const voterId = voterIdRef.current ?? getVoterId();
    voterIdRef.current = voterId;
    try {
      const [allStats, votes] = await Promise.all([fetchAllStats(), Promise.resolve(fetchMyVotes())]);
      setStats(allStats);
      setMyVotes(votes);
      setUsingCommunityRatings(true);
    } catch (error) {
      // Migration not applied yet (or Supabase down): catalogue ratings
      // remain the fallback everywhere and voting shows a gentle notice.
      console.info("Community ratings unavailable yet; showing catalogue ratings.", error);
      setUsingCommunityRatings(false);
    } finally {
      setStatsReady(true);
    }
  }, []);

  useEffect(() => {
    void refreshStats();

    const onUnlock = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (typeof id === "string" && id) {
        setUnlocked((prev) => {
          if (prev.has(id)) return prev;
          const next = new Set(prev);
          next.add(id);
          return next;
        });
      }
    };
    window.addEventListener(DOWNLOAD_UNLOCKED_EVENT, onUnlock);
    return () => window.removeEventListener(DOWNLOAD_UNLOCKED_EVENT, onUnlock);
  }, [refreshStats]);

  const unlockHack = useCallback((hackId: string) => {
    if (!hackId) return;
    setUnlocked((prev) => {
      if (prev.has(hackId)) return prev;
      const next = new Set(prev);
      next.add(hackId);
      return next;
    });
  }, []);

  /** True if this browser already downloaded the hack in an earlier visit. */
  const isUnlocked = useCallback(
    (hackId: string) => unlocked.has(hackId) || hasDownloadedOnThisDevice(hackId),
    [unlocked],
  );

  const applyRating = useCallback(
    async (hackId: string, rating: number) => {
      const voterId = voterIdRef.current ?? getVoterId();
      if (!voterId) throw new Error("Storage is unavailable in this browser.");
      const row = await submitRating(hackId, voterId, rating);
      rememberMyVote(hackId, { rating });
      setMyVotes((prev) => {
        const current = prev.get(hackId) ?? { rating: null, reaction: null };
        return new Map(prev).set(hackId, { ...current, rating });
      });
      setStats((prev) => new Map(prev).set(hackId, row));
    },
    [],
  );

  const applyReaction = useCallback(
    async (hackId: string, reaction: Reaction | null) => {
      const voterId = voterIdRef.current ?? getVoterId();
      if (!voterId) throw new Error("Storage is unavailable in this browser.");
      const row = await submitReaction(hackId, voterId, reaction);
      rememberMyVote(hackId, { reaction });
      setMyVotes((prev) => {
        const current = prev.get(hackId) ?? { rating: null, reaction: null };
        return new Map(prev).set(hackId, { ...current, reaction });
      });
      setStats((prev) => new Map(prev).set(hackId, row));
    },
    [],
  );

  const value = useMemo(
    () => ({
      stats,
      myVotes,
      unlocked: new Set([...unlocked].filter((id) => isUnlocked(id))),
      statsReady,
      usingCommunityRatings,
      refreshStats,
      unlockHack,
      applyRating,
      applyReaction,
    }),
    [stats, myVotes, unlocked, isUnlocked, statsReady, usingCommunityRatings, refreshStats, unlockHack, applyRating, applyReaction],
  );

  return <HackStatsContext.Provider value={value}>{children}</HackStatsContext.Provider>;
}
