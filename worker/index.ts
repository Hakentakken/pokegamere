import template from '../dist/index.html';

type EntryServerModule = typeof import('../server-dist/entry-server.js');
let entryServerModulePromise: Promise<EntryServerModule> | null = null;

async function loadEntryServer(): Promise<EntryServerModule> {
  if (!entryServerModulePromise) {
    entryServerModulePromise = import('../server-dist/entry-server.js');
  }
  return entryServerModulePromise;
}
import {
  fetchCatalogue,
  fetchHackDetail,
  getCatalogueSnapshotUpdatedAt,
  getCatalogueSnapshotCounts,
  getFallbackCatalogueCacheControl,
  hasCatalogueSnapshotHack,
  HACK_FIELDS,
  HACK_FEED_FIELDS,
  HACK_SEARCH_FIELDS,
  isFallbackCatalogue,
  type CatalogueConfig,
} from '../server/catalogue';
import { FEED_URL, renderFeed } from '../server/discovery';
import { fetchPublishedListRoutes, withPublishedListRoutes } from '../server/topListSitemap';
import { buildSlugIndex, findIdBySlug } from '../src/lib/slug';
import type { PublicHack } from '../src/lib/catalogue';
import snapshots from '../server-dist/cloudflare-snapshots.json';
import { WorkerEntrypoint } from 'cloudflare:workers';
export { VoteGateway } from './voteGateway';

const snapshotPages = snapshots.pages as Record<string, string>;
const normalizedSnapshotPages = new Map(Object.entries(snapshotPages)
  .map(([route, asset]) => [route.replace(/\/+$/, '').toLowerCase(), asset]));

type Env = {
  ASSETS: Fetcher;
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_ANON_KEY?: string;
  PUBLIC_CATALOGUE_MODE?: string;
  CACHE_PURGE_ADMIN_EMAILS?: string;
  ADMIN_EMAIL?: string;
  VOTE_GATEWAY: DurableObjectNamespace;
  IMAGE_LIMITER?: RateLimit;
  CATALOGUE_API_LIMITER?: RateLimit;
  CACHE_INVALIDATE_LIMITER?: RateLimit;
  SITE_PAGE_LIMITER?: RateLimit;
  DEPLOYMENT?: { id: string };
};

type CatalogueCacheBinding = {
  fetch(request: Request, init?: RequestInit): Promise<Response>;
  purgeCatalogueCache(): Promise<{ success: boolean }>;
};

function catalogueCacheBinding(ctx: ExecutionContext): CatalogueCacheBinding {
  return (ctx.exports as unknown as { CatalogueCache: CatalogueCacheBinding }).CatalogueCache;
}

const htmlTemplate = template.replace(/<title>[\s\S]*?<\/title>/, '')
  .replace(/<meta\s+name="description"[\s\S]*?\/>/, '');

const IMAGE_CACHE_CONTROL = 'public, max-age=31536000, s-maxage=31536000, immutable';

function catalogueDigest(rows: object[]) {
  const fields = HACK_FIELDS.split(',');
  const stableRows = rows.map(row => Object.fromEntries(fields
    .map((field) => [field, (row as Record<string, unknown>)[field]] as const)
    .sort(([left], [right]) => left.localeCompare(right))));
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(stableRows)))
    .then(bytes => Array.from(new Uint8Array(bytes)).map(byte => byte.toString(16).padStart(2, '0')).join(''));
}

async function cachedImageResponse(request: Request, config: CatalogueConfig, env: Env, ctx: ExecutionContext) {
  const url = new URL(request.url);
  if (!config.origin) return new Response('Image service unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  const rawPath = url.pathname.slice('/img/'.length);
  const segments = rawPath.split('/');
  if (url.search || segments.length < 2 || segments[0] !== 'hacks') {
    return new Response('Invalid image path', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  let objectPath: string;
  try {
    const decoded = segments.map((segment) => decodeURIComponent(segment));
    if (decoded.some((segment) => !segment || segment === '.' || segment === '..' || segment.includes('\\') || segment.includes('/'))) {
      return new Response('Invalid image path', { status: 400, headers: { 'Cache-Control': 'no-store' } });
    }
    objectPath = decoded.map(encodeURIComponent).join('/');
  } catch {
    return new Response('Invalid image path', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const cacheKey = new Request(new URL(`/img/${objectPath}`, url.origin), { method: 'GET' });
  const cached = await caches.default.match(cacheKey);
  if (cached) return cached;

  if (!env.VOTE_GATEWAY) return new Response('Image service unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  let imageBudget: Response;
  try {
    const gateway = env.VOTE_GATEWAY.get(env.VOTE_GATEWAY.idFromName('public-image-origin'));
    imageBudget = await gateway.fetch('https://vote-gateway/image-budget', { method: 'POST' });
  } catch {
    return new Response('Image service unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  if (imageBudget.status === 429) {
    return new Response('The daily image request limit has been reached.', {
      status: 429,
      headers: { 'Retry-After': imageBudget.headers.get('Retry-After') || '3600', 'Cache-Control': 'no-store' },
    });
  }
  if (!imageBudget.ok) return new Response('Image service unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });

  const source = new URL(`/storage/v1/object/public/${objectPath}`, config.origin);
  const upstream = await fetch(source, { headers: { Accept: 'image/*' } });
  const contentType = upstream.headers.get('Content-Type') || '';
  const mediaType = contentType.split(';', 1)[0].trim().toLowerCase();
  const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
  if (!upstream.ok || !allowedImageTypes.has(mediaType)) {
    if (upstream.status === 404) {
      const missing = new Response('Image unavailable', {
        status: 404,
        headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300', 'X-Content-Type-Options': 'nosniff' },
      });
      ctx.waitUntil(caches.default.put(cacheKey, missing.clone()));
      return missing;
    }
    return new Response('Image unavailable', { status: upstream.ok ? 502 : upstream.status, headers: { 'Cache-Control': 'no-store' } });
  }

  const headers = new Headers(upstream.headers);
  const filename = objectPath.split('/').at(-1) || '';
  const versionedFilename = /^\d{10,13}-/.test(filename);
  headers.set('Cache-Control', versionedFilename ? IMAGE_CACHE_CONTROL : 'public, max-age=0, s-maxage=300');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.delete('Set-Cookie');
  const response = new Response(upstream.body, { status: upstream.status, headers });
  ctx.waitUntil(caches.default.put(cacheKey, response.clone()));
  return response;
}

const API_JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
};
const API_ORIGIN = 'https://www.pokesmith.com';
const MAX_STALE_SNAPSHOT_MS = 7 * 24 * 60 * 60 * 1000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PUBLIC_CACHE_CONTROL = 'public, max-age=0, s-maxage=3600';
const PUBLIC_CACHE_TAG = 'pokesmith-public-v1';
const publicCacheRequests = new Map<string, Promise<Response>>();
let publicCacheEpoch = 0;

function responseWithHeader(response: Response, name: string, value: string) {
  const headers = new Headers(response.headers);
  headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function hasSharedCachePolicy(response: Response) {
  const control = response.headers.get('Cache-Control') || '';
  const ttl = Number(control.match(/(?:^|,\s*)s-maxage=(\d+)/i)?.[1] || 0);
  return response.status === 200 && ttl > 0 && !/\bno-store\b/i.test(control);
}

function addPublicCacheTag(response: Response) {
  return hasSharedCachePolicy(response)
    ? responseWithHeader(response, 'Cache-Tag', PUBLIC_CACHE_TAG)
    : response;
}

async function cachedPublicResponse(
  cacheKey: Request,
  build: () => Promise<Response>,
  ctx: ExecutionContext,
): Promise<Response> {
  const cached = await caches.default.match(cacheKey);
  if (cached) {
    // Workers Cache strips Cache-Tag on Cache API reads. Restore it so the
    // outer, tiered Workers Cache can still purge this response globally.
    const tagged = responseWithHeader(cached, 'Cache-Tag', PUBLIC_CACHE_TAG);
    return responseWithHeader(tagged, 'X-PokeSmith-Cache', 'HIT');
  }

  const key = cacheKey.url;
  const pending = publicCacheRequests.get(key);
  if (pending) return responseWithHeader((await pending).clone(), 'X-PokeSmith-Cache', 'COLLAPSED');

  const epoch = publicCacheEpoch;
  const generated = build().then((response) => {
    if (epoch !== publicCacheEpoch) return responseWithHeader(response, 'Cache-Control', 'no-store');
    if (hasSharedCachePolicy(response)) {
      const tagged = responseWithHeader(response, 'Cache-Tag', PUBLIC_CACHE_TAG);
      const cacheWrite = caches.default.put(cacheKey, tagged.clone()).catch(() => undefined);
      ctx.waitUntil(cacheWrite);
      return tagged;
    }
    return response;
  });
  publicCacheRequests.set(key, generated);
  try {
    return responseWithHeader((await generated).clone(), 'X-PokeSmith-Cache', 'MISS');
  } finally {
    if (publicCacheRequests.get(key) === generated) publicCacheRequests.delete(key);
  }
}

async function buildCatalogueResponse(config: CatalogueConfig): Promise<Response> {
  const rows = await fetchCatalogue(HACK_FIELDS, config);
  const categoryCounts = new Map<string, number>();
  for (const hack of rows) {
    const name = String(hack.base_game || '').trim();
    if (name) categoryCounts.set(name, (categoryCounts.get(name) || 0) + 1);
  }
  const categories = Object.fromEntries([...categoryCounts]
    .sort(([left, leftCount], [right, rightCount]) => rightCount - leftCount || left.localeCompare(right)));
  const snapshotCounts = getCatalogueSnapshotCounts();
  const hacks = rows.map((row) => ({
    id: row.id,
    created_at: row.created_at,
    updated_at: row.updated_at,
    title: row.title,
    author: row.author,
    base_game: row.base_game,
    platform: row.platform,
    status: row.status,
    rating: row.rating,
    cover_image: row.cover_image,
    description: row.description,
  }));
  const fallback = isFallbackCatalogue(rows);
  return apiJson({
    updatedAt: fallback ? getCatalogueSnapshotUpdatedAt() : new Date().toISOString(),
    counts: { hacks: hacks.length, cheats: snapshotCounts.cheats, emulators: snapshotCounts.emulators },
    categories,
    hacks,
  }, 200, {
    'Cache-Control': fallback ? getFallbackCatalogueCacheControl() : PUBLIC_CACHE_CONTROL,
    ...(fallback ? { 'Last-Modified': new Date(getCatalogueSnapshotUpdatedAt()).toUTCString() } : {}),
    ...(fallback ? { 'X-PokeSmith-Snapshot-Fallback': '1' } : {}),
  });
}

async function buildDescriptionIndexResponse(config: CatalogueConfig): Promise<Response> {
  const rows = await fetchCatalogue(HACK_SEARCH_FIELDS, config);
  const index = rows.map((row) => ({ id: row.id, normalizedDescription: normalizeSearch(row.description || '') }));
  const fallback = isFallbackCatalogue(rows);
  return apiJson(index, 200, {
    'Cache-Control': fallback ? getFallbackCatalogueCacheControl() : PUBLIC_CACHE_CONTROL,
    ...(fallback ? { 'X-PokeSmith-Snapshot-Fallback': '1' } : {}),
  });
}

async function cachedCatalogueRows(ctx: ExecutionContext) {
  const apiRequest = new Request(new URL('/api/catalogue', API_ORIGIN));
  const response = await catalogueCacheBinding(ctx).fetch(apiRequest);
  if (!response.ok) throw new Error(`Public catalogue endpoint failed (${response.status}).`);
  const payload = await response.json() as { hacks?: PublicHack[] };
  if (!Array.isArray(payload.hacks)) throw new Error('Public catalogue endpoint returned an invalid response.');
  return { rows: payload.hacks, fallback: response.headers.get('X-PokeSmith-Snapshot-Fallback') === '1' };
}

async function buildDetailResponse(id: string, config: CatalogueConfig, env: Env): Promise<Response> {
  if (config.snapshotOnly) {
    const snapshotUpdatedAt = Date.parse(getCatalogueSnapshotUpdatedAt());
    if (!Number.isFinite(snapshotUpdatedAt) || Date.now() - snapshotUpdatedAt > MAX_STALE_SNAPSHOT_MS) {
      return apiJson({ error: 'The deployed catalogue snapshot is too old to serve safely.' }, 503, { 'Retry-After': '300' });
    }
    if (!hasCatalogueSnapshotHack(id)) return apiJson({ error: 'Game not found.' }, 404);
    const snapshotResponse = await env.ASSETS.fetch(new Request(new URL(`/data/hacks/${encodeURIComponent(id)}.json`, API_ORIGIN)));
    if (!snapshotResponse.ok) return apiJson({ error: 'Game details are temporarily unavailable.' }, 503, { 'Retry-After': '300' });
    const detail = await snapshotResponse.json() as PublicHack;
    return apiJson(detail, 200, {
      'Cache-Control': getFallbackCatalogueCacheControl(),
      'X-PokeSmith-Snapshot-Fallback': '1',
      'Last-Modified': new Date(snapshotUpdatedAt).toUTCString(),
    });
  }

  let detail: PublicHack | null;
  try {
    detail = await fetchHackDetail(id, config);
  } catch (error) {
    const snapshotUpdatedAt = Date.parse(getCatalogueSnapshotUpdatedAt());
    if (!Number.isFinite(snapshotUpdatedAt) || Date.now() - snapshotUpdatedAt > MAX_STALE_SNAPSHOT_MS) throw error;
    try {
      const snapshotResponse = await env.ASSETS.fetch(new Request(new URL(`/data/hacks/${encodeURIComponent(id)}.json`, API_ORIGIN)));
      if (!snapshotResponse.ok) throw error;
      detail = await snapshotResponse.json() as PublicHack;
    } catch {
      throw error;
    }
    return apiJson(detail, 200, {
      'Cache-Control': getFallbackCatalogueCacheControl(),
      'X-PokeSmith-Snapshot-Fallback': '1',
    });
  }
  if (!detail) return apiJson({ error: 'Game not found.' }, 404);
  return apiJson(detail, 200, { 'Cache-Control': PUBLIC_CACHE_CONTROL });
}

function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

async function cachedDescriptionIndex(ctx: ExecutionContext) {
  const indexUrl = new URL('/api/catalogue/search-index', API_ORIGIN);
  const indexRequest = new Request(indexUrl);
  const response = await catalogueCacheBinding(ctx).fetch(indexRequest);
  if (!response.ok) throw new Error(`Catalogue search index failed (${response.status}).`);
  const index = await response.json() as Array<{ id?: string; normalizedDescription?: string }>;
  if (!Array.isArray(index) || index.some((row) => typeof row.id !== 'string' || typeof row.normalizedDescription !== 'string')) {
    throw new Error('Catalogue search index returned an invalid response.');
  }
  return { index: index as Array<{ id: string; normalizedDescription: string }>, fallback: response.headers.get('X-PokeSmith-Snapshot-Fallback') === '1' };
}

async function cachedDetail(id: string, ctx: ExecutionContext) {
  const apiRequest = new Request(new URL(`/api/catalogue/${encodeURIComponent(id)}`, API_ORIGIN));
  const response = await catalogueCacheBinding(ctx).fetch(apiRequest);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Public detail endpoint failed (${response.status}).`);
  return {
    detail: await response.json() as PublicHack,
    fallback: response.headers.get('X-PokeSmith-Snapshot-Fallback') === '1',
  };
}

async function resolveCatalogueConfig(env: {
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_ANON_KEY?: string;
  PUBLIC_CATALOGUE_MODE?: string;
}): Promise<CatalogueConfig> {
  const origin = env.SUPABASE_URL;
  const key = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY;
  const snapshotOnly = env.PUBLIC_CATALOGUE_MODE === 'snapshot';
  if (origin && key) return { origin, key, snapshotOnly };
  const entryServer = await loadEntryServer();
  return {
    origin: origin || entryServer.publicBackend.origin,
    key: key || entryServer.publicBackend.key,
    snapshotOnly,
  };
}

/** Shared catalogue reads run behind a tiered cache entrypoint so page misses
 * in different Cloudflare regions reuse the same Supabase response. */
export class CatalogueCache extends WorkerEntrypoint<Env> {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' } });
    }

    const config = await resolveCatalogueConfig(this.env);
    const build = async () => {
      if (url.pathname === '/api/catalogue') {
        return url.search
          ? apiJson({ error: 'Unsupported query parameters.' }, 400)
          : buildCatalogueResponse(config);
      }
      if (url.pathname === '/api/catalogue/search-index') {
        return url.search
          ? apiJson({ error: 'Unsupported query parameters.' }, 400)
          : buildDescriptionIndexResponse(config);
      }
      const match = url.pathname.match(/^\/api\/catalogue\/([^/]+)$/);
      if (!match || url.search) return apiJson({ error: 'Not found.' }, 404);
      let id: string;
      try { id = decodeURIComponent(match[1]); }
      catch { return apiJson({ error: 'Invalid catalogue ID.' }, 400); }
      if (!UUID_PATTERN.test(id)) return apiJson({ error: 'Invalid catalogue ID.' }, 400);
      return buildDetailResponse(id, config, this.env);
    };
    const cacheKey = pageCacheKey(url.pathname, this.env.DEPLOYMENT?.id || 'local');
    let response = await cachedPublicResponse(cacheKey, build, this.ctx);

    response = addPublicCacheTag(response);
    return request.method === 'HEAD' ? new Response(null, response) : response;
  }

  async purgeCatalogueCache(): Promise<{ success: boolean }> {
    if (!this.ctx.cache) return { success: false };
    return this.ctx.cache.purge({ tags: [PUBLIC_CACHE_TAG] });
  }
}

function pageCacheKey(pathname: string, buildId: string) {
  const cacheUrl = new URL(pathname, API_ORIGIN);
  cacheUrl.searchParams.set('__pokesmith_build', buildId);
  return new Request(cacheUrl, { method: 'GET' });
}

function apiJson(body: unknown, status: number, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...API_JSON_HEADERS, ...extraHeaders } });
}

async function readLimitedBody(request: Request, maxBytes: number): Promise<string> {
  if (!request.body) throw new Error('Missing body.');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error('Request body exceeds limit.');
    }
    chunks.push(value);
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { combined.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(combined);
}

async function invalidateCatalogueCache(request: Request, env: Env, config: CatalogueConfig, ctx: ExecutionContext): Promise<Response> {
  if (request.method !== 'POST') return apiJson({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
  if (request.headers.get('Origin') !== API_ORIGIN) {
    return apiJson({ error: 'Request origin rejected.' }, 403);
  }
  if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) {
    return apiJson({ error: 'Expected JSON.' }, 415);
  }
  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > 1024) return apiJson({ error: 'Request is too large.' }, 413);

  const allowedEmails = (env.CACHE_PURGE_ADMIN_EMAILS || env.ADMIN_EMAIL || '')
    .split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);
  if (!allowedEmails.length || !config.origin || !config.key) {
    return apiJson({ error: 'Cache invalidation is not configured.' }, 503);
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(await readLimitedBody(request, 1024)) as Record<string, unknown>;
  } catch {
    return apiJson({ error: 'Invalid request.' }, 400);
  }
  const requestedSlugs = body.slugs === undefined ? [] : body.slugs;
  if (Object.keys(body).some((key) => key !== 'hackId' && key !== 'slugs')
    || typeof body.hackId !== 'string' || !UUID_PATTERN.test(body.hackId)
    || !Array.isArray(requestedSlugs) || requestedSlugs.length > 2
    || requestedSlugs.some((slug) => typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 100)) {
    return apiJson({ error: 'Invalid cache scope.' }, 400);
  }

  const authorization = request.headers.get('Authorization') || '';
  const token = authorization.match(/^Bearer ([^\s]{1,4096})$/i)?.[1];
  if (!token) return apiJson({ error: 'Authentication required.' }, 401);

  let user: { email?: string; email_confirmed_at?: string | null };
  try {
    const authUrl = new URL('/auth/v1/user', config.origin);
    const userResponse = await fetch(authUrl, {
      headers: { apikey: config.key, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!userResponse.ok) return apiJson({ error: 'Authentication required.' }, 401);
    user = await userResponse.json() as { email?: string; email_confirmed_at?: string | null };
  } catch {
    return apiJson({ error: 'Authentication service unavailable.' }, 503);
  }
  if (!user.email || !user.email_confirmed_at || !allowedEmails.includes(user.email.trim().toLowerCase())) {
    return apiJson({ error: 'Cache invalidation is not authorized.' }, 403);
  }

  const buildId = env.DEPLOYMENT?.id || 'local';
  const hackDetailPath = `/api/catalogue/${encodeURIComponent(body.hackId)}`;
  const keyUrls = new Set<string>([
    new URL('/api/catalogue', API_ORIGIN).href,
    pageCacheKey('/api/catalogue', buildId).url,
    new URL(hackDetailPath, API_ORIGIN).href,
    pageCacheKey(hackDetailPath, buildId).url,
    new URL('/api/catalogue/search-index', API_ORIGIN).href,
    pageCacheKey('/api/catalogue/search-index', buildId).url,
    new URL('/_catalogue/search-index', API_ORIGIN).href,
    new URL('/feed.xml', API_ORIGIN).href,
    pageCacheKey('/feed.xml', buildId).url,
    new URL('/api/feed', API_ORIGIN).href,
    pageCacheKey('/api/feed', buildId).url,
    new URL('/sitemap-hacks.xml', API_ORIGIN).href,
    pageCacheKey('/sitemap-hacks.xml', buildId).url,
    new URL('/api/sitemap-hacks', API_ORIGIN).href,
    pageCacheKey('/api/sitemap-hacks', buildId).url,
    ...Object.keys(snapshots.pages).map((pathname) => pageCacheKey(pathname, buildId).url),
    ...requestedSlugs.map((slug) => pageCacheKey(`/hacks/${slug}`, buildId).url),
  ]);

  publicCacheEpoch++;
  for (const key of keyUrls) publicCacheRequests.delete(key);
  try {
    await Promise.all([...keyUrls].map((url) => caches.default.delete(new Request(url, { method: 'GET' }))));
    if (!ctx.cache) {
      return apiJson({ invalidated: true, globalCache: false }, 200, { 'Cache-Control': 'no-store' });
    }
    const [purgeResult, cataloguePurgeResult] = await Promise.all([
      ctx.cache.purge({ tags: [PUBLIC_CACHE_TAG] }),
      catalogueCacheBinding(ctx).purgeCatalogueCache(),
    ]);
    if (!purgeResult.success || !cataloguePurgeResult.success) {
      return apiJson({ error: 'Global cache invalidation failed; cached content will expire automatically.' }, 503);
    }
  } catch {
    return apiJson({ error: 'Cache invalidation failed; cached content will expire automatically.' }, 503);
  }
  return apiJson({ invalidated: true, globalCache: true }, 200, { 'Cache-Control': 'no-store' });
}

async function dynamicResponse(request: Request, config: CatalogueConfig, env: Env, ctx: ExecutionContext) {
  const url = new URL(request.url);
  const pathname = url.pathname;
  if (pathname.startsWith('/api/ratings/')) {
    return apiJson(
      { error: 'Community ratings are no longer available.' },
      410,
      { 'Cache-Control': request.method === 'GET' ? 'public, max-age=3600, s-maxage=86400' : 'no-store' },
    );
  }
  if (pathname === '/api/cache/catalogue-invalidate') return invalidateCatalogueCache(request, env, config, ctx);
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' } });
  if (pathname === '/index.html') return new Response(null, { status: 301, headers: { Location: '/' + url.search, 'Cache-Control': 'no-store' } });
  if (pathname.startsWith('/img/')) {
    if (env.IMAGE_LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const { success } = await env.IMAGE_LIMITER.limit({ key: ip });
      if (!success) return new Response('Too many image requests. Please wait and try again.', { status: 429, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } });
    }
    return cachedImageResponse(request, config, env, ctx);
  }

  if (pathname === '/api/catalogue') {
    if (url.search) return apiJson({ error: 'Unsupported query parameters.' }, 400);
    const response = await catalogueCacheBinding(ctx).fetch(request);
    return addPublicCacheTag(response);
  }

  if (pathname === '/api/catalogue/search-index') {
    if (url.search) return apiJson({ error: 'Unsupported query parameters.' }, 400);
    const response = await catalogueCacheBinding(ctx).fetch(request);
    return addPublicCacheTag(response);
  }

  if (pathname === '/api/catalogue/search') {
    const queryValues = url.searchParams.getAll('q');
    if ([...url.searchParams.keys()].some((key) => key !== 'q') || queryValues.length !== 1 || url.search.length > 2048) {
      return apiJson({ error: 'Invalid search query.' }, 400);
    }
    const query = normalizeSearch(queryValues[0]);
    if (!query) return apiJson({ error: 'Invalid search query.' }, 400);
    const { index } = await cachedDescriptionIndex(ctx);
    const ids = index.filter((row) => row.normalizedDescription.includes(query)).map((row) => row.id);
    return apiJson({ ids }, 200, { 'Cache-Control': 'no-store' });
  }

  const detailApi = pathname.match(/^\/api\/catalogue\/([^/]+)$/);
  if (detailApi) {
    if (url.search) return apiJson({ error: 'Unsupported query parameters.' }, 400);
    let id: string;
    try { id = decodeURIComponent(detailApi[1]); }
    catch { return apiJson({ error: 'Invalid catalogue ID.' }, 400); }
    if (!UUID_PATTERN.test(id)) return apiJson({ error: 'Invalid catalogue ID.' }, 400);
    const response = await catalogueCacheBinding(ctx).fetch(request);
    return addPublicCacheTag(response);
  }

  if (pathname === '/feed.xml' || pathname === '/api/feed') {
    const cacheKey = pageCacheKey(pathname, env.DEPLOYMENT?.id || 'local');
    return cachedPublicResponse(cacheKey, async () => {
      const rows = await fetchCatalogue(HACK_FEED_FIELDS, config);
      const fallback = isFallbackCatalogue(rows);
      return new Response(renderFeed(rows), { headers: {
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'Cache-Control': fallback ? getFallbackCatalogueCacheControl() : PUBLIC_CACHE_CONTROL,
        ...(fallback ? { 'X-PokeSmith-Snapshot-Fallback': '1' } : {}),
        Link: `<${FEED_URL}>; rel="self"`,
      } });
    }, ctx);
  }
  if (pathname === '/sitemap.xml') {
    const asset = await env.ASSETS.fetch(new Request(new URL('/sitemap.xml', request.url)));
    if (!asset.ok) throw new Error('Base sitemap unavailable.');
    let xml = await asset.text();
    try {
      xml = withPublishedListRoutes(xml, await fetchPublishedListRoutes(config));
    } catch (error) {
      console.error('Published-list sitemap read failed; using the exported sitemap.', error instanceof Error ? error.message : 'unknown error');
    }
    return new Response(xml, { headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'no-store', 'Cloudflare-CDN-Cache-Control': 'no-store',
    } });
  }
  if (pathname === '/sitemap-hacks.xml' || pathname === '/api/sitemap-hacks') {
    const asset = await env.ASSETS.fetch(new Request(new URL('/sitemap-hacks.xml', request.url)));
    if (!asset.ok) return new Response('Sitemap unavailable.', { status: 503, headers: { 'Cache-Control': 'no-store' } });
    const headers = new Headers(asset.headers);
    headers.set('Content-Type', 'application/xml; charset=utf-8');
    headers.set('Cache-Control', PUBLIC_CACHE_CONTROL);
    return addPublicCacheTag(new Response(asset.body, { status: asset.status, headers }));
  }
  if (pathname.startsWith('/api/') || pathname.startsWith('/_render/') || /\.[a-zA-Z0-9]+$/.test(pathname)
    || pathname.startsWith('/assets/') || pathname.startsWith('/rom-patcher-js/') || pathname.startsWith('/webapp/')) {
    return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  const snapshot = snapshotPages[pathname]
    || normalizedSnapshotPages.get(pathname.replace(/\/+$/, '').toLowerCase());
  if (config.snapshotOnly && pathname.startsWith('/top-5-10/') && !snapshot) {
    return new Response('Ranking not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  if (config.snapshotOnly && snapshot && !(pathname === '/hacks' && url.search)) {
    const snapshotGeneratedAt = Date.parse(getCatalogueSnapshotUpdatedAt());
    if (!Number.isFinite(snapshotGeneratedAt) || Date.now() - snapshotGeneratedAt > MAX_STALE_SNAPSHOT_MS) {
      throw new Error('The deployed catalogue snapshot is older than the seven-day stale-content limit.');
    }
    const saved = await env.ASSETS.fetch(new Request(new URL(snapshot, request.url)));
    if (saved.status === 200) {
      return new Response(saved.body, { headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': getFallbackCatalogueCacheControl(),
        'Last-Modified': new Date(snapshotGeneratedAt).toUTCString(),
        'X-PokeSmith-Snapshot-Fallback': '1',
      } });
    }
  }
  const needsCatalogue = pathname === '/' || /^\/hacks?(\/|$)/.test(pathname);
  const catalogue = needsCatalogue ? await cachedCatalogueRows(ctx) : null;
  const rows = catalogue?.rows ?? null;
  const detailRoute = pathname.match(/^\/(?:hacks|hack)\/([^/]+)\/?$/);
  if (snapshot && (!detailRoute || catalogue?.fallback)) {
    if (!rows || catalogue?.fallback || (await catalogueDigest(rows)) === snapshots.catalogueHash) {
      const saved = await env.ASSETS.fetch(new Request(new URL(snapshot, request.url)));
      if (saved.status === 200) return new Response(saved.body, { headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': (pathname === '/hacks' && url.search)
          ? 'no-store' : catalogue?.fallback ? getFallbackCatalogueCacheControl() : PUBLIC_CACHE_CONTROL,
      } });
    }
  }
  let renderRows = rows;
  let usedStaleDetailSnapshot = false;
  let detailUnavailable = false;
  if (rows && detailRoute) {
    let param: string;
    try { param = decodeURIComponent(detailRoute[1]); }
    catch { return new Response('Invalid catalogue path.', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } }); }
    const slugRows = rows.map(row => ({ id: String(row.id), title: row.title, createdAt: row.created_at }));
    const id = slugRows.some((row) => row.id === param)
      ? param
      : findIdBySlug(buildSlugIndex(slugRows), slugRows, param);
    if (id) {
      let detail: PublicHack | null = null;
      try {
        const cached = await cachedDetail(id, ctx);
        detail = cached?.detail || null;
        usedStaleDetailSnapshot = cached?.fallback || false;
      } catch (error) {
        console.error('Live hack detail read failed; trying the deployed detail snapshot.', error instanceof Error ? error.message : 'unknown error');
        const snapshotGeneratedAt = Date.parse(getCatalogueSnapshotUpdatedAt());
        if (!Number.isFinite(snapshotGeneratedAt) || Date.now() - snapshotGeneratedAt > MAX_STALE_SNAPSHOT_MS) throw error;
        const detailResponse = await env.ASSETS.fetch(new Request(new URL(`/data/hacks/${encodeURIComponent(id)}.json`, request.url)));
        if (!detailResponse.ok) throw error;
        detail = await detailResponse.json() as PublicHack;
        usedStaleDetailSnapshot = true;
      }
      if (detail) renderRows = rows.map((row) => String(row.id) === id ? { ...row, ...detail, detail_loaded: true } : row);
      else detailUnavailable = true;
    } else if (snapshot) {
      // A live catalogue can briefly lag the build-time route set (for
      // example during a partial catalogue refresh). Keep a Google-indexed
      // detail URL reachable from its already-prerendered page instead of
      // turning that mismatch into a false 404. This path only reads the
      // deployed static asset; it does not make another backend request.
      const snapshotGeneratedAt = Date.parse(getCatalogueSnapshotUpdatedAt());
      if (!Number.isFinite(snapshotGeneratedAt) || Date.now() - snapshotGeneratedAt > MAX_STALE_SNAPSHOT_MS) {
        throw new Error('The deployed detail snapshot is older than the seven-day stale-content limit.');
      }
      const saved = await env.ASSETS.fetch(new Request(new URL(snapshot, request.url)));
      if (saved.status === 200) {
        return new Response(saved.body, { headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': getFallbackCatalogueCacheControl(),
          'Last-Modified': new Date(snapshotGeneratedAt).toUTCString(),
          'X-PokeSmith-Snapshot-Fallback': '1',
        } });
      }
    }
  }
  const entryServer = await loadEntryServer();
  const result = entryServer.render(pathname + url.search, renderRows);
  if (result.location) return new Response(null, { status: result.status, headers: { Location: result.location, 'Cache-Control': 'no-store' } });
  const responseStatus = detailUnavailable && result.status === 200 ? 503 : result.status;
  const resultHead = result.head || '';
  const responseHead = responseStatus === 503
    ? resultHead
      .replace(/<title>[\s\S]*?<\/title>/, '<title>Game details temporarily unavailable | PokéSmith</title>')
      .replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex, follow">')
    : resultHead;
  const html = htmlTemplate.replace('</head>', () => `${responseHead}</head>`)
    .replace('<div id="root"></div>', () => `<div id="root">${result.html}</div><script id="pokesmith-data" type="application/json">${result.data}</script>`);
  return new Response(html, { status: responseStatus, headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': responseStatus === 200
      && !(pathname === '/hacks' && url.search) && !/^\/(admin|login)(\/|$)/.test(pathname)
      ? (catalogue?.fallback || usedStaleDetailSnapshot ? getFallbackCatalogueCacheControl() : PUBLIC_CACHE_CONTROL) : 'no-store',
    ...(responseStatus === 503 ? { 'Retry-After': '30' } : {}),
  } });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.hostname === 'pokesmith.com' || (url.hostname === 'www.pokesmith.com' && url.protocol !== 'https:')) {
      url.hostname = 'www.pokesmith.com';
      url.protocol = 'https:';
      return withSecurityHeaders(new Response(null, {
        status: 301,
        headers: { Location: url.href, 'Cache-Control': 'no-store' },
      }));
    }
    const safeRead = ['GET', 'HEAD'].includes(request.method);
    const apiRequest = url.pathname.startsWith('/api/');
    if (apiRequest && env.CATALOGUE_API_LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const { success } = await env.CATALOGUE_API_LIMITER.limit({ key: ip });
      if (!success) return withSecurityHeaders(new Response('API request limit reached. Please wait and try again.', {
        status: 429,
        headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' },
      }));
    }
    if (url.pathname === '/api/cache/catalogue-invalidate' && env.CACHE_INVALIDATE_LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const { success } = await env.CACHE_INVALIDATE_LIMITER.limit({ key: ip });
      if (!success) return withSecurityHeaders(new Response('Cache invalidation limit reached. Please wait and try again.', {
        status: 429,
        headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' },
      }));
    }
    const pageRequest = safeRead
      && !url.pathname.startsWith('/img/')
      && !url.pathname.startsWith('/api/')
      && (!/\.[a-zA-Z0-9]+$/.test(url.pathname) || url.pathname === '/index.html' || url.pathname.startsWith('/_render/'));
    if (pageRequest && env.SITE_PAGE_LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const { success } = await env.SITE_PAGE_LIMITER.limit({ key: ip });
      if (!success) return new Response('Too many page requests. Please wait and try again.', { status: 429, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } });
    }
    const config = await resolveCatalogueConfig(env);
    // Public catalogue content can run from the bundled snapshot during a database incident.
    // Analytics cookies must not force every visitor to re-render. Admin, login,
    // and mutation responses are never shared.
    const cacheable = ['GET', 'HEAD'].includes(request.method)
      && !(url.pathname === '/hacks' && url.search)
      && !/^\/(admin|login|api|img)(\/|$)/.test(url.pathname) && !['/feed.xml', '/sitemap.xml'].includes(url.pathname);
    // Old cached HTML must not refer to asset hashes from an earlier deployment.
    const cacheKey = pageCacheKey(url.pathname, env.DEPLOYMENT?.id || 'local');
    try {
      const response = cacheable
        ? await cachedPublicResponse(cacheKey, () => dynamicResponse(request, config, env, ctx), ctx)
        : await dynamicResponse(request, config, env, ctx);
      return withSecurityHeaders(request.method === 'HEAD' ? new Response(null, response) : response, /^\/(admin|login)(\/|$)/i.test(url.pathname));
    } catch (error) {
      console.error('Request unavailable:', error instanceof Error ? error.message : 'unknown error');
      return withSecurityHeaders(new Response(request.method === 'HEAD' ? null : 'PokeSmith is temporarily unavailable. Please try again shortly.', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '300' },
      }));
    }
  },
} satisfies ExportedHandler<Env>;

function withSecurityHeaders(response: Response, privatePage = false) {
  const headers = new Headers(response.headers);
  // Prevent Cloudflare's outer edge cache from serving stale HTML whose
  // hashed /assets/* URLs belong to an earlier Worker deployment. HTML is
  // still cached inside the Worker via caches.default keyed by DEPLOYMENT.id.
  const contentType = headers.get('Content-Type') || '';
  if (contentType.toLowerCase().startsWith('text/html')) {
    headers.set('Cloudflare-CDN-Cache-Control', 'no-store');
  }
  headers.set('Content-Security-Policy', privatePage
    ? "frame-ancestors 'none'; script-src 'self'; object-src 'none'; base-uri 'none'"
    : "frame-ancestors 'none'");
  headers.set('X-Frame-Options', 'DENY');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Strict-Transport-Security', 'max-age=31536000');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
