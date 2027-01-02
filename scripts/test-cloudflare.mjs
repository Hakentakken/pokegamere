// Exercise the Worker and its live Supabase catalogue path in local workerd.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';

const catalogue = { hacks: JSON.parse(await readFile('server-dist/cloudflare-catalogue.json', 'utf8')) };
const snapshots = JSON.parse(await readFile('server-dist/cloudflare-snapshots.json', 'utf8'));
const rankings = JSON.parse(await readFile('dist/data/published-rankings.json', 'utf8'));
const rewrites = (await readFile('dist/_redirects', 'utf8')).trim().split(/\r?\n/);
const publicPaths = new Set(['/', '/hacks', '/cheats', '/top-5-10',
  ...Object.keys(snapshots.pages).filter(path => path.startsWith('/hacks/')),
  ...rankings.map(list => {
    assert.equal(list.is_published, true);
    assert.match(list.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    return '/top-5-10/' + list.slug;
  })]);
assert.deepEqual(new Set(rewrites), new Set([...publicPaths].map(path => `${path} ${snapshots.pages[path]} 200`)));
const cheats = JSON.parse(await readFile('public/data/cheats/index.json', 'utf8'));
function assertCheatsHtml(html) {
  const embedded = html.match(/<script id="pokesmith-cheats" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
  assert(embedded, 'Cheats include initial data for matching browser hydration');
  assert.deepEqual(JSON.parse(embedded), cheats);
  const visible = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
  const escape = value => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' })[c]);
  const titles = [...visible.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/g)].map(match => match[1]);
  const codes = [...visible.matchAll(/<pre\b[^>]*>([\s\S]*?)<\/pre>/g)].map(match => match[1]);
  assert.equal(codes.length, cheats.length, 'Every cheat has a code block in the initial HTML');
  for (const cheat of cheats) {
    assert(titles.includes(escape(cheat.title)), `Server-rendered cheat title: ${cheat.title}`);
    assert(codes.some(code => code === escape(cheat.code) || code === `\n${escape(cheat.code)}`), `Server-rendered code: ${cheat.title}`);
  }
  assert(!visible.includes('Cheats Coming Soon...'));
  for (const article of visible.matchAll(/<article\b[^>]*>/g)) {
    assert(!article[0].includes('opacity:0'), 'Server-rendered cheats are visible before JavaScript runs');
  }
}
assert(Array.isArray(catalogue.hacks) && catalogue.hacks.length > 0, 'Static catalogue has hacks');
const detailRoute = Object.keys(snapshots.pages).find((route) => route.startsWith('/hacks/'));
assert(detailRoute, 'A hack detail snapshot was generated');
const detailHtml = await readFile(`dist${snapshots.pages[detailRoute]}`, 'utf8');
const embeddedData = detailHtml.match(/<script id="pokesmith-data" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
assert(embeddedData, 'Detail snapshot includes its static page data');
const detailRows = JSON.parse(embeddedData);
const detailHack = detailRows.find((row) => row.detail_loaded === true);
assert(detailHack, 'Detail snapshot contains one enriched hack');
const detailsById = new Map();
for (const [route, asset] of Object.entries(snapshots.pages)) {
  if (!route.startsWith('/hacks/')) continue;
  const html = await readFile(`dist${asset}`, 'utf8');
  const data = html.match(/<script id="pokesmith-data" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
  const row = data && JSON.parse(data).find((item) => item.detail_loaded === true);
  if (row) detailsById.set(row.id, row);
}
let liveCatalogue = catalogue.hacks.map((hack) => ({ ...hack, ...detailsById.get(hack.id) }));
let liveTopLists = [
  { id: 'published', slug: 'published-ranking', is_published: true, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-02-01T00:00:00Z' },
  { id: 'draft', slug: 'draft-ranking', is_published: false },
];
let topListsUnavailable = false;

let databaseReads = 0;
let storageReads = 0;
let authUserReads = 0;
let databaseUnavailable = false;
const databaseQueries = [];
const database = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/rest/v1/top_lists') {
    if (topListsUnavailable) { res.writeHead(503); return res.end(); }
    assert.equal(url.searchParams.get('is_published'), 'eq.true');
    const offset = Number(url.searchParams.get('offset'));
    const limit = Number(url.searchParams.get('limit'));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(liveTopLists.filter(row => row.is_published).slice(offset, offset + limit)));
  }
  if (url.pathname === '/auth/v1/user') {
    authUserReads++;
    const token = req.headers.authorization;
    if (token === 'Bearer admin-test-token') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end('{"email":"admin@example.com","email_confirmed_at":"2026-01-01T00:00:00Z"}');
    }
    if (token === 'Bearer unconfirmed-admin-test-token') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end('{"email":"admin@example.com","email_confirmed_at":null}');
    }
    if (token === 'Bearer user-test-token') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end('{"email":"visitor@example.com"}');
    }
    res.writeHead(401, { 'Content-Type': 'application/json' });
    return res.end('{"error":"Invalid test token"}');
  }
  if (url.pathname.startsWith('/storage/v1/object/public/hacks/')) {
    storageReads++;
    res.writeHead(200, { 'Content-Type': url.pathname.endsWith('.svg') ? 'image/svg+xml' : 'image/webp' });
    return res.end(Buffer.from([0x52, 0x49, 0x46, 0x46]));
  }
  if (url.pathname === '/rest/v1/hacks') {
    databaseReads++;
    databaseQueries.push({ select: url.searchParams.get('select') || '', id: url.searchParams.get('id') || null });
    if (databaseUnavailable) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end('{"error":"Database unavailable"}');
    }
    const fields = (url.searchParams.get('select') || '').split(',');
    const idFilter = url.searchParams.get('id');
    const rows = liveCatalogue
      .filter((row) => !idFilter || row.id === idFilter.slice('eq.'.length))
      .map((row) => Object.fromEntries(fields.map((field) => [field, row[field]])));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(rows));
  }
  databaseReads++;
  res.writeHead(500, { 'Content-Type': 'application/json' });
  res.end('{"error":"Unexpected database request"}');
});
database.listen(0, '127.0.0.1');
await once(database, 'listening');

const portProbe = createServer();
portProbe.listen(0, '127.0.0.1');
await once(portProbe, 'listening');
const port = portProbe.address().port;
await new Promise((resolve) => portProbe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--local', '--infer-origin-from-routes=false', '--ip', '127.0.0.1', '--port', String(port),
  '--var', 'PUBLIC_CATALOGUE_MODE:live',
  '--var', `SUPABASE_URL:http://127.0.0.1:${database.address().port}`, '--var', 'SUPABASE_ANON_KEY:public-test-key',
  '--var', 'ADMIN_EMAIL:admin@example.com'],
{ stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, BROWSER: 'none', WRANGLER_SEND_METRICS: 'false', CI: 'true' }, windowsHide: true });
let log = '';
child.stdout.on('data', (chunk) => { log += chunk; });
child.stderr.on('data', (chunk) => { log += chunk; });
let requestIp = 0;
const get = (pathname, options = {}) => {
  const headers = new Headers(options.headers || {});
  // The suite traverses every generated page from one local address. Give
  // those independent probes distinct client keys so the production per-IP
  // request limiter does not turn a cache test into a rate-limit test.
  requestIp++;
  if (!headers.has('CF-Connecting-IP')) {
    headers.set('CF-Connecting-IP', `198.51.${Math.floor(requestIp / 250)}.${(requestIp % 250) + 1}`);
  }
  return fetch(base + pathname, {
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
    ...options,
    headers,
  });
};
const xmlEscape = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

try {
  const start = Date.now();
  let ready = false;
  while (!ready && Date.now() - start < 60000) {
    if (child.exitCode !== null) throw new Error(`Worker exited before starting: ${log}`);
    try {
      ready = (await get('/robots.txt')).status === 200;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  if (!ready) throw new Error(`Worker did not respond within 60 seconds: ${log}`);

  const sitemap = await get('/sitemap-hacks.xml');
  assert.equal(sitemap.status, 200, `${await sitemap.clone().text()}\n${log}`);
  assert.match(sitemap.headers.get('Content-Type'), /application\/xml/);
  const sitemapText = await sitemap.text();
  assert.equal([...sitemapText.matchAll(/<loc>/g)].length, catalogue.hacks.length);
  assert(sitemapText.includes(detailRoute));
  const siteMap = await get('/sitemap.xml');
  assert.equal(siteMap.status, 200);
  assert.equal(siteMap.headers.get('Cache-Control'), 'no-store');
  const siteXml = await siteMap.text();
  assert(siteXml.includes('<loc>https://www.pokesmith.com/top-5-10</loc>'));
  assert(siteXml.includes('/top-5-10/published-ranking</loc>'));
  assert(!siteXml.includes('draft-ranking'));
  liveTopLists[0].is_published = false;
  liveTopLists[1].is_published = true;
  const republishedXml = await (await get('/sitemap.xml')).text();
  assert(!republishedXml.includes('published-ranking'));
  assert(republishedXml.includes('/top-5-10/draft-ranking</loc>'), 'Publishing appears without a rebuild or cache purge');
  liveTopLists = Array.from({ length: 501 }, (_, i) => ({ id: String(i), slug: `ranking-${i}`, is_published: true }));
  const pagedXml = await (await get('/sitemap.xml')).text();
  assert.equal([...pagedXml.matchAll(/\/top-5-10\/ranking-/g)].length, 501, 'All published lists are paginated');
  topListsUnavailable = true;
  const fallbackSiteMap = await get('/sitemap.xml');
  assert.equal(fallbackSiteMap.status, 200);
  assert.equal(await fallbackSiteMap.text(), await readFile('public/sitemap.xml', 'utf8'), 'Upstream outage retains the exported sitemap');
  topListsUnavailable = false;

  const feed = await get('/feed.xml');
  assert.equal(feed.headers.get('Cache-Control'), 'public, max-age=0, s-maxage=3600');
  assert.match(feed.headers.get('Link'), /rel="self"/);
  assert((await feed.text()).includes(`<title>${xmlEscape(catalogue.hacks[0].title)}</title>`));

  const invalidationPath = '/api/cache/catalogue-invalidate';
  const resetCache = await get(invalidationPath, {
    method: 'POST',
    headers: {
      Origin: 'https://www.pokesmith.com',
      'Content-Type': 'application/json',
      Authorization: 'Bearer admin-test-token',
    },
    body: JSON.stringify({ hackId: detailHack.id }),
  });
  assert.equal(resetCache.status, 200, 'The test admin clears local Cache API entries before measuring misses');

  const readsBeforeCatalogue = databaseReads;
  const catalogueResponse = await get('/api/catalogue');
  assert.equal(catalogueResponse.status, 200);
  assert.match(catalogueResponse.headers.get('Content-Type'), /application\/json/);
  assert.equal(catalogueResponse.headers.get('Cache-Control'), 'public, max-age=0, s-maxage=3600');
  const catalogueBody = await catalogueResponse.json();
  assert(Array.isArray(catalogueBody.hacks) && catalogueBody.hacks.length > 0);
  assert(catalogueBody.counts.hacks === catalogueBody.hacks.length);
  for (const card of catalogueBody.hacks) {
    const source = liveCatalogue.find(row => row.id === card.id).description.replace(/\s+/g, ' ').trim();
    assert.equal(card.description, source.length > 120 ? `${source.slice(0, 120).trimEnd()}…` : source,
      `Listing preserves a short description for ${card.title}`);
  }
  assert(!('screenshots' in catalogueBody.hacks[0]) && !('features' in catalogueBody.hacks[0])
    && !('download_link' in catalogueBody.hacks[0]) && !('download_links' in catalogueBody.hacks[0]), 'Listing responses omit detail-only fields');
  assert.equal(databaseReads, readsBeforeCatalogue + 1, 'Catalogue cache miss reads Supabase once');
  assert(!databaseQueries.at(-1).select.includes('screenshots') && !databaseQueries.at(-1).select.includes('download_links')
    && databaseQueries.at(-1).select.split(',').includes('description'));
  await new Promise((resolve) => setTimeout(resolve, 25));
  const readsAfterCatalogueMiss = databaseReads;
  const catalogueHit = await get('/api/catalogue');
  assert.equal(databaseReads, readsAfterCatalogueMiss, 'Catalogue cache hit avoids a Supabase request');

  const readsBeforeDetail = databaseReads;
  const detailResponse = await get(`/api/catalogue/${detailHack.id}`);
  assert.equal(detailResponse.status, 200);
  assert.equal(detailResponse.headers.get('Cache-Control'), 'public, max-age=0, s-maxage=3600');
  const detailBody = await detailResponse.json();
  assert.equal(detailBody.id, detailHack.id);
  assert.equal(detailBody.description, detailHack.description, 'Detail API retains the full description');
  assert('screenshots' in detailBody && 'features' in detailBody && 'download_links' in detailBody);
  assert.equal(databaseReads, readsBeforeDetail + 1, 'Detail cache miss performs one targeted Supabase query');
  assert.equal(databaseQueries.at(-1).id, `eq.${detailHack.id}`);
  await new Promise((resolve) => setTimeout(resolve, 25));
  const readsAfterDetailMiss = databaseReads;
  const detailHit = await get(`/api/catalogue/${detailHack.id}`);
  assert.equal(databaseReads, readsAfterDetailMiss, 'Detail cache hit avoids a Supabase request');

  const descriptionWord = detailHack.description.match(/[\p{L}\p{N}]{4,}/u)?.[0];
  assert(descriptionWord, 'The detail fixture has searchable description text');
  const foldedSearch = descriptionWord.normalize('NFD').replace(/\p{M}/gu, '');
  const readsBeforeSearchIndex = databaseReads;
  const descriptionSearch = await get(`/api/catalogue/search?q=${encodeURIComponent(foldedSearch)}`);
  assert.equal(descriptionSearch.status, 200);
  assert.equal(descriptionSearch.headers.get('Cache-Control'), 'no-store');
  const descriptionSearchBody = await descriptionSearch.json();
  assert(descriptionSearchBody.ids.includes(detailHack.id), 'Description search folds accents and returns matching IDs');
  assert.equal(databaseReads, readsBeforeSearchIndex + 1, 'Description search builds a separate lightweight search index once');
  assert.equal(databaseQueries.at(-1).select, 'id,title,status,description');
  const readsAfterSearchIndex = databaseReads;
  const searchIndexPayload = await (await get('/api/catalogue/search-index')).json();
  const searchIndexRow = searchIndexPayload.find((row) => row.id === detailHack.id);
  assert(typeof searchIndexRow?.normalizedDescription === 'string' && searchIndexRow.normalizedDescription.length > 0,
    'The cached search index stores pre-normalized text');
  assert(!('description' in searchIndexRow), 'The search index does not return raw descriptions');
  await get(`/api/catalogue/search?q=${encodeURIComponent(foldedSearch)}`);
  assert.equal(databaseReads, readsAfterSearchIndex, 'Description search reuses its Worker-cached index');

  const readsBeforeBypass = databaseReads;
  const authenticatedCatalogue = await get('/api/catalogue', { headers: { Authorization: 'Bearer cache-bypass-test' } });
  assert.equal(authenticatedCatalogue.status, 200);
  assert.equal(authenticatedCatalogue.headers.get('Cache-Control'), 'public, max-age=0, s-maxage=3600');
  assert.equal(databaseReads, readsBeforeBypass, 'Public catalogue requests share cache even with an irrelevant Authorization header');
  await new Promise((resolve) => setTimeout(resolve, 25));
  await get('/api/catalogue');

  const hackRoutes = Object.keys(snapshots.pages).filter((route) => route.startsWith('/hacks/'));
  for (const [route, asset] of Object.entries(snapshots.pages)) {
    const html = await readFile(`dist${asset}`, 'utf8');
    assert.match(html, /<h1/);
    assert(!html.includes('<div id="root"></div>'), route);
    assert.equal([...html.matchAll(/rel="canonical"/g)].length, 1, route);
    assert(html.includes(`href="https://www.pokesmith.com${route}"`), route);
    if (route === '/cheats') assertCheatsHtml(html);
    else assert(!html.includes('id="pokesmith-cheats"'), 'Cheat data is only embedded on its own route');
    if (route === '/hacks' || route.startsWith('/hacks/')) {
      assert(!html.includes('No description available.'), `Cards retain descriptions in ${route}`);
    }
    if (route.startsWith('/hacks/')) {
      const data = JSON.parse(html.match(/<script id="pokesmith-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
      const hack = data.find(row => row.detail_loaded);
      const added = new Date(hack.created_at).toISOString();
      const updated = new Date(hack.updated_at).toISOString();
      assert(html.includes(`<dt>Added</dt><dd><time dateTime="${added}"`), `Visible Added date: ${route}`);
      assert(html.includes(`<dt>Last updated</dt><dd><time dateTime="${updated}"`), `Visible updated date: ${route}`);
      const structured = JSON.parse(html.match(/<script id="pokesmith-jsonld" type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      const page = structured.find(item => item['@type'] === 'WebPage');
      assert.equal(page.datePublished, added);
      assert.equal(page.dateModified, updated);
    }
  }
  // Check representative Worker routes without issuing a live detail query for
  // every generated hack page in the local integration run.
  const workerRoutes = [...Object.keys(snapshots.pages).filter((route) => !route.startsWith('/hacks/')), ...hackRoutes.slice(0, 3)];
  for (const route of workerRoutes) {
    const response = await get(route);
    const html = await response.text();
    assert.equal(response.status, 200, route);
    if (route === '/cheats') assertCheatsHtml(html);
    assert.match(html, /<h1/);
    assert(!html.includes('<div id="root"></div>'), route);
    assert.equal([...html.matchAll(/rel="canonical"/g)].length, 1, route);
    assert(html.includes(`href="https://www.pokesmith.com${route}"`), route);
    const staticPage = ['/', '/hacks', '/cheats', '/top-5-10'].includes(route) || route.startsWith('/hacks/') || route.startsWith('/top-5-10/');
    assert.equal(response.headers.get('Cache-Control'), staticPage ? 'public, max-age=0, must-revalidate' : 'public, max-age=0, s-maxage=3600', route);
    assert.equal(response.headers.get('X-Frame-Options'), 'DENY', route);
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff', route);
    assert.equal(response.headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin', route);
    assert.equal(response.headers.get('Strict-Transport-Security'), 'max-age=31536000', route);
    assert.equal(html, await readFile(`dist${snapshots.pages[route]}`, 'utf8'), `Matches its static snapshot: ${route}`);
  }

  const legacy = await get('/hack/' + detailHack.id);
  const campaignHome = await get('/?utm_source=youtube');
  assert.equal(campaignHome.status, 200);
  assert.equal(campaignHome.headers.get('Cache-Control'), 'public, max-age=0, must-revalidate');
  assert.equal(await campaignHome.text(), await readFile(`dist${snapshots.pages['/']}`, 'utf8'));
  assert.equal(legacy.status, 301);
  assert.equal(legacy.headers.get('Location'), detailRoute);
  assert.equal((await get('/index.html')).status, 301);

  for (const route of ['/not-a-page', '/patcher', '/hacks/no-such-game']) {
    const response = await get(route);
    assert.equal(response.status, 404, route);
    assert.match(await response.text(), /noindex/);
  }
  assert.equal((await get('/hacks/%E0%A4%A')).status, 400, 'Malformed detail slugs return a client error instead of a render failure');
  assert.equal((await get('/api/catalogue/%E0%A4%A')).status, 400, 'Malformed catalogue IDs return a client error');
  for (const route of ['/admin', '/login']) {
    const response = await get(route);
    assert(response.headers.get('Content-Security-Policy').includes("script-src 'self'"));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.match(await response.text(), /noindex, nofollow/);
  }

  for (const route of ['/', '/feed.xml', '/sitemap-hacks.xml']) {
    const response = await get(route, { method: 'HEAD' });
    assert.equal(response.status, 200);
    assert.equal(await response.text(), '');
    assert.equal((await get(route, { method: 'POST' })).status, 405);
  }

  const imagePath = '/img/hacks/1769000000000-test-cover.webp';
  const image = await get(imagePath);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('Content-Type'), 'image/webp');
  assert.match(image.headers.get('Cache-Control'), /max-age=31536000/);
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal((await get(imagePath)).status, 200);
  assert.equal(storageReads, 1, 'Image response is served from the Cloudflare Cache API after the first request');
  const mutableImage = await get('/img/hacks/mutable-cover.webp');
  assert.equal(mutableImage.status, 200);
  assert.equal(mutableImage.headers.get('Cache-Control'), 'public, max-age=0, s-maxage=300', 'Mutable image names receive a short cache TTL');
  assert.equal((await get('/img/other-bucket/test.webp')).status, 400, 'Image route only allows the public hacks bucket');
  const svgImage = await get('/img/hacks/untrusted.svg');
  assert.equal(svgImage.status, 502, 'Same-origin SVG responses are rejected by the image proxy');

  const index = await readFile('dist/index.html', 'utf8');
  const script = index.match(/src="(\/assets\/[^" ]+\.js)"/)?.[1];
  assert(script, 'Built browser script exists');
  for (const route of ['/favicon.ico', '/robots.txt', '/sitemap.xml', '/ads.txt', '/logo.jpeg', script]) {
    const response = await get(route);
    assert.equal(response.status, 200, route);
    assert(!response.headers.get('Content-Type')?.includes('text/html'), route);
  }
  for (const route of ['/assets/missing.js', '/webapp/missing.wasm', '/api/no-such-endpoint']) {
    assert.equal((await get(route)).status, 404, route);
  }

  assert.equal((await get('/api/notify-discovery')).status, 404);
  assert.equal((await get('/api/notify-discovery', { method: 'POST' })).status, 405);

  const oldSlug = detailRoute.split('/').filter(Boolean).at(-1);
  const updateTitle = 'Cache Invalidation Updated Title';
  const newSlug = 'cache-invalidation-updated-title';
  const mutationHackId = detailHack.id;
  const invalidationBody = JSON.stringify({ hackId: mutationHackId, slugs: [oldSlug, newSlug] });
  const invalidationHeaders = {
    Origin: 'https://www.pokesmith.com',
    'Content-Type': 'application/json',
    Authorization: 'Bearer admin-test-token',
  };
  assert.equal((await get(invalidationPath, { method: 'POST', headers: { Origin: 'https://www.pokesmith.com', 'Content-Type': 'application/json' }, body: invalidationBody })).status, 401);
  assert.equal((await get(invalidationPath, { method: 'POST', headers: { ...invalidationHeaders, Authorization: 'Bearer user-test-token' }, body: invalidationBody })).status, 403);
  assert.equal((await get(invalidationPath, { method: 'POST', headers: { ...invalidationHeaders, Authorization: 'Bearer unconfirmed-admin-test-token' }, body: invalidationBody })).status, 403,
    'Cache invalidation rejects an unconfirmed account even when its email is allowlisted');
  const authChecksBeforeThrottle = authUserReads;
  const invalidationThrottleStatuses = [];
  for (let attempt = 0; attempt < 6; attempt++) {
    const response = await get(invalidationPath, {
      method: 'POST',
      headers: { ...invalidationHeaders, Authorization: 'Bearer user-test-token', 'CF-Connecting-IP': '198.51.100.88' },
      body: invalidationBody,
    });
    invalidationThrottleStatuses.push(response.status);
  }
  assert.deepEqual(invalidationThrottleStatuses, [403, 403, 403, 403, 403, 429], 'The invalidation route throttles a sixth request from one address');
  assert.equal(authUserReads, authChecksBeforeThrottle + 5, 'The invalidation throttle rejects before calling Supabase Auth');

  liveCatalogue = liveCatalogue.map((row) => row.id === mutationHackId ? { ...row, title: updateTitle } : row);
  const updatePurge = await get(invalidationPath, { method: 'POST', headers: invalidationHeaders, body: invalidationBody });
  assert.equal(updatePurge.status, 200, 'A verified admin can invalidate catalogue caches after an update');
  assert.equal(updatePurge.headers.get('Cache-Control'), 'no-store');
  const readsBeforeUpdatedCatalogue = databaseReads;
  const updatedCatalogueResponse = await get('/api/catalogue');
  const updatedCatalogue = await updatedCatalogueResponse.json();
  assert(updatedCatalogue.hacks.some((row) => row.id === mutationHackId && row.title === updateTitle));
  assert.equal(databaseReads, readsBeforeUpdatedCatalogue + 1, 'Update invalidation forces a fresh catalogue read');
  const updatedListingHtml = await get('/hacks');
  assert.equal(await updatedListingHtml.text(), await readFile(`dist${snapshots.pages['/hacks']}`, 'utf8'), 'Public listing updates atomically at publication');

  liveCatalogue = liveCatalogue.filter((row) => row.id !== mutationHackId);
  const deletePurge = await get(invalidationPath, { method: 'POST', headers: invalidationHeaders, body: JSON.stringify({ hackId: mutationHackId, slugs: [newSlug] }) });
  assert.equal(deletePurge.status, 200, 'A verified admin can invalidate catalogue caches after a deletion');
  const deletedDetail = await get(`/api/catalogue/${mutationHackId}`);
  assert.equal(deletedDetail.status, 404);
  const deletedCatalogue = await (await get('/api/catalogue')).json();
  assert(!deletedCatalogue.hacks.some((row) => row.id === mutationHackId));
  const searchAfterDelete = await (await get(`/api/catalogue/search?q=${encodeURIComponent(foldedSearch)}`)).json();
  assert(!searchAfterDelete.ids.includes(mutationHackId), 'Deletion invalidation refreshes the Worker-cached description index');

  const indexedRouteDuringCatalogueGap = await get(detailRoute);
  assert.equal(indexedRouteDuringCatalogueGap.status, 200, 'A prerendered indexed detail route stays reachable when the live catalogue temporarily omits it');
  assert.equal(indexedRouteDuringCatalogueGap.headers.get('Cache-Control'), 'public, max-age=0, must-revalidate');
  assert((await indexedRouteDuringCatalogueGap.text()).includes(detailHack.title));
  liveCatalogue.push({ ...catalogue.hacks.find((row) => row.id === mutationHackId), ...detailsById.get(mutationHackId) });
  const restorePurge = await get(invalidationPath, { method: 'POST', headers: invalidationHeaders, body: JSON.stringify({ hackId: mutationHackId, slugs: [oldSlug] }) });
  assert.equal(restorePurge.status, 200, 'Restoring the live catalogue invalidates the temporary snapshot page');
  const restoredCatalogue = await (await get('/api/catalogue')).json();
  assert(restoredCatalogue.hacks.some((row) => row.id === mutationHackId));

  databaseUnavailable = true;
  const readsWithWarmCatalogue = databaseReads;
  const cachedDuringOutage = await get('/api/catalogue');
  assert.equal(cachedDuringOutage.status, 200, 'A valid cached public response remains available during a Supabase outage');
  assert.equal(databaseReads, readsWithWarmCatalogue, 'A cache hit during an outage does not contact Supabase');
  assert.equal((await get(invalidationPath, { method: 'POST', headers: invalidationHeaders, body: JSON.stringify({ hackId: detailHack.id }) })).status, 200);
  const readsBeforeSnapshotFallback = databaseReads;
  const snapshotCatalogue = await get('/api/catalogue');
  assert.equal(snapshotCatalogue.status, 200, 'A cold catalogue API read falls back to the deployed snapshot');
  assert.equal(snapshotCatalogue.headers.get('X-PokeSmith-Snapshot-Fallback'), '1');
  assert.match(snapshotCatalogue.headers.get('Cache-Control'), /s-maxage=\d+/);
  assert(databaseReads > readsBeforeSnapshotFallback, 'A cold fallback attempts the source once');
  const cachedSnapshotCatalogue = await get('/api/catalogue');
  const detailDuringOutage = await get(`/api/catalogue/${detailHack.id}`);
  assert.equal(detailDuringOutage.status, 200, 'A cold detail API read falls back to a recent deployed detail snapshot');
  assert.equal(detailDuringOutage.headers.get('X-PokeSmith-Snapshot-Fallback'), '1');
  assert.match(detailDuringOutage.headers.get('Cache-Control'), /s-maxage=\d+/);
  assert.equal((await detailDuringOutage.json()).title, detailHack.title);
  await get(`/api/catalogue/${detailHack.id}`);
  for (const route of ['/', '/hacks', detailRoute, '/feed.xml', '/sitemap-hacks.xml']) {
    const response = await get(route, { headers: { Authorization: 'Bearer outage-test' } });
    assert.equal(response.status, 200, `${route} remains available during a Supabase outage`);
    const body = await response.text();
    if (route === '/' || route === '/hacks' || route.startsWith('/hacks/')) {
      assert.match(body, /<h1/);
      assert(!body.includes('<div id="root"></div>'));
    }
  }
  databaseUnavailable = false;

  assert.equal((await get(invalidationPath, { method: 'POST', headers: { ...invalidationHeaders, 'Content-Length': '2' }, body: '{}' })).status, 400, 'The purge endpoint rejects arbitrary or incomplete scopes');
  assert(databaseReads > 0, 'Public pages, feeds and sitemaps read the Supabase catalogue');
  console.log(`PASS: ${Object.keys(snapshots.pages).length} SSR routes, 3600-second catalogue caches, targeted detail reads, secured admin invalidation, redirects, 404s, admin noindex, feeds/sitemaps and image caching.`);
} finally {
  if (child.exitCode === null) {
    if (process.platform === 'win32') {
      const stop = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      await once(stop, 'exit');
    } else {
      child.kill('SIGTERM');
      await once(child, 'exit');
    }
  }
  database.closeAllConnections();
  await new Promise((resolve) => database.close(resolve));
}
