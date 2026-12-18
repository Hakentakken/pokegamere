// Exercise the Worker and its live Supabase catalogue path in local workerd.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';

const catalogue = { hacks: JSON.parse(await readFile('server-dist/cloudflare-catalogue.json', 'utf8')) };
const snapshots = JSON.parse(await readFile('server-dist/cloudflare-snapshots.json', 'utf8'));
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
const databaseCatalogue = catalogue.hacks.map((hack) => ({ ...hack, ...detailsById.get(hack.id) }));

let databaseReads = 0;
let storageReads = 0;
let databaseUnavailable = false;
const database = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/auth/v1/user') {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    return res.end('{"error":"Invalid test token"}');
  }
  if (url.pathname.startsWith('/storage/v1/object/public/hacks/')) {
    storageReads++;
    res.writeHead(200, { 'Content-Type': 'image/webp' });
    return res.end(Buffer.from([0x52, 0x49, 0x46, 0x46]));
  }
  if (url.pathname === '/rest/v1/hacks') {
    databaseReads++;
    if (databaseUnavailable) return;
    const fields = (url.searchParams.get('select') || '').split(',');
    const idFilter = url.searchParams.get('id');
    const rows = databaseCatalogue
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
  '--var', `SUPABASE_URL:http://127.0.0.1:${database.address().port}`, '--var', 'SUPABASE_ANON_KEY:public-test-key'],
{ stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, BROWSER: 'none', WRANGLER_SEND_METRICS: 'false', CI: 'true' }, windowsHide: true });
let log = '';
child.stdout.on('data', (chunk) => { log += chunk; });
child.stderr.on('data', (chunk) => { log += chunk; });
const get = (pathname, options = {}) => fetch(base + pathname, {
  redirect: 'manual',
  signal: AbortSignal.timeout(5000),
  ...options,
});
const xmlEscape = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

try {
  const start = Date.now();
  let ready = false;
  while (!ready && Date.now() - start < 60000) {
    if (child.exitCode !== null) throw new Error(`Worker exited before starting: ${log}`);
    try {
      ready = (await get('/')).status === 200;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  if (!ready) throw new Error(`Worker did not respond within 60 seconds: ${log}`);

  for (const route of Object.keys(snapshots.pages)) {
    const response = await get(route);
    const html = await response.text();
    assert.equal(response.status, 200, route);
    assert.match(html, /<h1/);
    assert(!html.includes('<div id="root"></div>'), route);
    assert.equal([...html.matchAll(/rel="canonical"/g)].length, 1, route);
    assert(html.includes(`href="https://www.pokesmith.com${route}"`), route);
    assert.equal(response.headers.get('Cache-Control'), 'public, max-age=0, s-maxage=60', route);
    assert.equal(html, await readFile(`dist${snapshots.pages[route]}`, 'utf8'), `Matches its static snapshot: ${route}`);
  }

  const legacy = await get('/hack/' + detailHack.id);
  assert.equal(legacy.status, 301);
  assert.equal(legacy.headers.get('Location'), detailRoute);
  assert.equal((await get('/index.html')).status, 301);

  for (const route of ['/not-a-page', '/patcher', '/hacks/no-such-game']) {
    const response = await get(route);
    assert.equal(response.status, 404, route);
    assert.match(await response.text(), /noindex/);
  }
  for (const route of ['/admin', '/login']) {
    const response = await get(route);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.match(await response.text(), /noindex, nofollow/);
  }

  databaseUnavailable = true;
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

  const sitemap = await get('/sitemap-hacks.xml');
  assert.match(sitemap.headers.get('Content-Type'), /application\/xml/);
  const sitemapText = await sitemap.text();
  assert.equal([...sitemapText.matchAll(/<loc>/g)].length, catalogue.hacks.length);
  assert(sitemapText.includes(detailRoute));

  const feed = await get('/feed.xml');
  assert.equal(feed.headers.get('Cache-Control'), 'no-store');
  assert.match(feed.headers.get('Link'), /rel="self"/);
  assert((await feed.text()).includes(`<title>${xmlEscape(catalogue.hacks[0].title)}</title>`));

  for (const route of ['/', '/feed.xml', '/sitemap-hacks.xml']) {
    const response = await get(route, { method: 'HEAD' });
    assert.equal(response.status, 200);
    assert.equal(await response.text(), '');
    assert.equal((await get(route, { method: 'POST' })).status, 405);
  }

  const imagePath = '/img/hacks/test-cover.webp';
  const image = await get(imagePath);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('Content-Type'), 'image/webp');
  assert.match(image.headers.get('Cache-Control'), /max-age=31536000/);
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal((await get(imagePath)).status, 200);
  assert.equal(storageReads, 1, 'Image response is served from the Cloudflare Cache API after the first request');
  assert.equal((await get('/img/other-bucket/test.webp')).status, 400, 'Image route only allows the public hacks bucket');

  const index = await readFile('dist/index.html', 'utf8');
  const script = index.match(/src="(\/assets\/[^" ]+\.js)"/)?.[1];
  assert(script, 'Built browser script exists');
  for (const route of ['/robots.txt', '/sitemap.xml', '/ads.txt', '/logo.jpeg', script]) {
    const response = await get(route);
    assert.equal(response.status, 200, route);
    assert(!response.headers.get('Content-Type')?.includes('text/html'), route);
  }
  for (const route of ['/assets/missing.js', '/webapp/missing.wasm', '/api/no-such-endpoint']) {
    assert.equal((await get(route)).status, 404, route);
  }

  assert.equal((await get('/api/notify-discovery')).status, 404);
  assert.equal((await get('/api/notify-discovery', { method: 'POST' })).status, 405);
  assert(databaseReads > 0, 'Public pages, feeds and sitemaps read the Supabase catalogue');
  console.log(`PASS: ${Object.keys(snapshots.pages).length} SSR routes, 60-second HTML cache, live detail data, redirects, 404s, admin noindex, live feed/sitemap and image caching.`);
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
