import { publicBackend } from '../server-dist/entry-server.js';

type VoteGatewayEnv = {
  SUPABASE_URL?: string;
  VOTE_GATEWAY_SECRET?: string;
  RATINGS_READ_MODE?: string;
};

type UsageState = {
  day: string;
  statsRequests: number;
  voteRequests: number;
  imageRequests: number;
};

type StatsCache = { json: string; fetchedAt: number };

const MAX_STATS_REQUESTS_PER_DAY = 20_000;
const MAX_VOTE_REQUESTS_PER_DAY = 2_000;
const MAX_IMAGE_ORIGIN_REQUESTS_PER_DAY = 10_000;
const STATS_TTL_MS = 5 * 60_000;
const USAGE_KEY = 'daily-usage';
const STATS_CACHE_KEY = 'stats-cache';
const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

/**
 * One globally named Durable Object provides an exact cross-device daily cap
 * and a shared one-minute cache for public rating totals. It stores one small
 * counter/cache record and never stores visitor IP addresses or vote IDs.
 */
export class VoteGateway implements DurableObject {
  private statsRefresh: Promise<string> | null = null;

  constructor(
    private readonly state: DurableObjectState,
    private readonly env: VoteGatewayEnv,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/stats' && request.method === 'GET') return this.getStats();
    if (url.pathname === '/vote' && request.method === 'POST') return this.submitVote(request);
    if (url.pathname === '/image-budget' && request.method === 'POST') {
      const reservation = await this.reserve('image');
      return reservation.allowed ? new Response(null, { status: 204, headers: JSON_HEADERS }) : this.dailyLimitResponse();
    }
    return json({ error: 'Not found.' }, 404);
  }

  private async getStats(): Promise<Response> {
    if (this.env.RATINGS_READ_MODE === 'cache-only') {
      const cached = await this.state.storage.get<StatsCache>(STATS_CACHE_KEY);
      if (cached) {
        return new Response(cached.json, {
          headers: { ...JSON_HEADERS, 'X-Ratings-Cache': 'stale' },
        });
      }
      return json({ error: 'Ratings are temporarily unavailable.' }, 503, { 'Retry-After': '300' });
    }

    const reservation = await this.reserve('stats');
    if (!reservation.allowed) return this.dailyLimitResponse();

    if (reservation.cache && Date.now() - reservation.cache.fetchedAt < STATS_TTL_MS) {
      return new Response(reservation.cache.json, { headers: JSON_HEADERS });
    }

    if (!this.statsRefresh) this.statsRefresh = this.fetchStats();
    try {
      return new Response(await this.statsRefresh, { headers: JSON_HEADERS });
    } catch {
      if (reservation.cache) {
        return new Response(reservation.cache.json, {
          headers: { ...JSON_HEADERS, 'X-Ratings-Cache': 'stale' },
        });
      }
      return json({ error: 'Ratings are temporarily unavailable.' }, 503);
    } finally {
      this.statsRefresh = null;
    }
  }

  private async fetchStats(): Promise<string> {
      const result = await this.callSupabase('ratings_gateway_stats', {});
    if (!result.ok) throw new Error('Ratings upstream unavailable.');
    const body = await result.text();
    if (body.length > 128_000) throw new Error('Ratings response too large.');
    const parsed: unknown = JSON.parse(body);
    if (!Array.isArray(parsed)) throw new Error('Ratings response invalid.');

    const now = Date.now();
    await this.state.storage.put(STATS_CACHE_KEY, { json: body, fetchedAt: now } satisfies StatsCache);
    return body;
  }

  private async submitVote(request: Request): Promise<Response> {
    const reservation = await this.reserve('vote');
    if (!reservation.allowed) return this.dailyLimitResponse();
    if (!this.env.VOTE_GATEWAY_SECRET) return json({ error: 'Ratings are temporarily unavailable.' }, 503);

    let vote: Record<string, unknown>;
    try {
      vote = await request.json() as Record<string, unknown>;
    } catch {
      return json({ error: 'Invalid request.' }, 400);
    }

    try {
      const result = await this.callSupabase('ratings_gateway_vote', {
        p_action: vote.action,
        p_hack_id: vote.hackId,
        p_voter_id: vote.voterId,
        p_rating: vote.rating ?? null,
        p_reaction: vote.reaction ?? null,
      });
      const body = await result.text();
      let payload: unknown;
      try { payload = JSON.parse(body); } catch { payload = null; }

      if (!result.ok) {
        const errorBody = payload as { code?: string } | null;
        if (result.status === 400 && errorBody?.code === 'P0001') {
          return json({ error: 'The vote storage limit has been reached for now.' }, 429);
        }
        return json({ error: result.status === 400 ? 'Invalid vote.' : 'Vote could not be saved.' }, result.status === 400 ? 400 : 503);
      }
      if (!payload || typeof payload !== 'object' || !('hack_id' in payload)) {
        return json({ error: 'Vote response was invalid.' }, 502);
      }
      if (this.env.RATINGS_READ_MODE !== 'cache-only') await this.state.storage.delete(STATS_CACHE_KEY);
      return json({ stats: payload }, 200);
    } catch {
      return json({ error: 'Vote could not be saved.' }, 503);
    }
  }

  private async callSupabase(functionName: string, args: Record<string, unknown>): Promise<Response> {
    const origin = this.env.SUPABASE_URL || publicBackend.origin;
    const url = new URL(`/rest/v1/rpc/${functionName}`, origin);
    return fetch(url, {
      method: 'POST',
      headers: {
        apikey: publicBackend.key,
        Authorization: `Bearer ${publicBackend.key}`,
        'x-vote-gateway-secret': this.env.VOTE_GATEWAY_SECRET || '',
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(args),
    });
  }

  private async reserve(kind: 'stats' | 'vote' | 'image') {
    return this.state.storage.transaction(async (txn) => {
      const stored = await txn.get<UsageState>(USAGE_KEY);
      const current = { ...this.emptyState(), ...stored };
      const today = new Date().toISOString().slice(0, 10);
      const data = current.day === today ? current : { ...this.emptyState(), day: today };
      const key = kind === 'stats' ? 'statsRequests' : kind === 'vote' ? 'voteRequests' : 'imageRequests';
      const limit = kind === 'stats'
        ? MAX_STATS_REQUESTS_PER_DAY
        : kind === 'vote' ? MAX_VOTE_REQUESTS_PER_DAY : MAX_IMAGE_ORIGIN_REQUESTS_PER_DAY;
      if (data[key] >= limit) {
        if (current.day !== today) await txn.put(USAGE_KEY, data);
        return { allowed: false, data, cache: kind === 'stats' ? await txn.get<StatsCache>(STATS_CACHE_KEY) : undefined };
      }
      data[key] += 1;
      await txn.put(USAGE_KEY, data);
      return { allowed: true, data, cache: kind === 'stats' ? await txn.get<StatsCache>(STATS_CACHE_KEY) : undefined };
    });
  }

  private emptyState(): UsageState {
    return { day: new Date().toISOString().slice(0, 10), statsRequests: 0, voteRequests: 0, imageRequests: 0 };
  }

  private dailyLimitResponse(): Response {
    const now = new Date();
    const tomorrow = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    return json({ error: 'The community rating request limit has been reached for today.' }, 429, {
      'Retry-After': String(Math.max(1, Math.ceil((tomorrow - now.getTime()) / 1000))),
    });
  }
}

function json(body: unknown, status: number, additionalHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...additionalHeaders } });
}
