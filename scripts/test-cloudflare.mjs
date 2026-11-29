// Exercise routing and the built renderer in Cloudflare's local workerd runtime.
// All database/auth requests go to a local fixture; this test never publishes data.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';

const game = {
  id: '11111111-1111-4111-8111-111111111111', title: 'Cloudflare Test Adventure',
  created_at: '2026-01-01T00:00:00Z', author: 'Test author',
  description: 'A unique adventure for verifying server-rendered game details.',
  base_game: 'Emerald', platform: 'GBA', status: 'completed', rating: 4,
  cover_image: '', download_link: '', screenshots: [], features: ['A new region'],
};
let rows = [game], failDatabase = false, databaseReads = 0;
const database = createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/auth/v1/user') {
    res.writeHead(401); return res.end('{"error":"Invalid test token"}');
  }
  assert.equal(url.pathname, '/rest/v1/hacks');
  assert.equal(req.headers.authorization, 'Bearer public-test-key');
  databaseReads++;
  res.writeHead(failDatabase ? 503 : 200);
  const offset = Number(url.searchParams.get('offset'));
  res.end(JSON.stringify(failDatabase ? { error: 'Test outage' } : rows.slice(offset, offset + 500)));
});
database.listen(0, '127.0.0.1');
await once(database, 'listening');
const portProbe = createServer();
portProbe.listen(0, '127.0.0.1');
await once(portProbe, 'listening');
const port = portProbe.address().port;
await new Promise(resolve => portProbe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--local', '--infer-origin-from-routes=false', '--ip', '127.0.0.1', '--port', String(port),
  '--var', `SUPABASE_URL:http://127.0.0.1:${database.address().port}`, '--var', 'SUPABASE_ANON_KEY:public-test-key'],
{ stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, BROWSER: 'none', WRANGLER_SEND_METRICS: 'false', CI: 'true' }, windowsHide: true });
let log = '';
child.stdout.on('data', chunk => { log += chunk; });
child.stderr.on('data', chunk => { log += chunk; });
const get = (path, options) => fetch(base + path, { redirect: 'manual', ...options });
try {
  const start = Date.now();
  while (true) {
    if (child.exitCode !== null) throw new Error(`Worker exited before starting: ${log}`);
    try { if ((await get('/robots.txt')).status === 200) break; } catch { /* starting */ }
    if (Date.now() - start > 60000) throw new Error(`Worker did not start: ${log}`);
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  for (const route of ['/', '/hacks', '/hacks/cloudflare-test-adventure', '/about', '/privacy', '/terms', '/contact', '/editorial', '/guides', '/qa', '/cheats', '/emulators']) {
    const response = await get(route);
    const html = await response.text();
    assert.equal(response.status, 200, route + ': ' + html);
    assert.match(html, /<h1/);
    assert(!html.includes('<div id="root"></div>'), route);
    assert.equal([...html.matchAll(/rel="canonical"/g)].length, 1, route);
    assert(html.includes(`href="https://www.pokesmith.com${route}"`), route);
    assert.equal(response.headers.get('Cache-Control'), 'public, max-age=0, s-maxage=300');
    if (route.includes('cloudflare-test-adventure')) {
      assert(html.includes(game.description));
      assert.match(html, /"@type":"VideoGame"/);
    }
  }
  const legacy = await get('/hack/' + game.id);
  assert.equal(legacy.status, 301);
  assert.equal(legacy.headers.get('Location'), '/hacks/cloudflare-test-adventure');
  assert.equal((await get('/index.html')).status, 301);
  // Hostname/HTTPS redirects are checked against the deployed custom domains:
  // Wrangler's local proxy preserves its own origin instead of a Host override.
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
  const sitemap = await get('/sitemap-hacks.xml');
  assert.match(sitemap.headers.get('Content-Type'), /application\/xml/);
  assert.match(await sitemap.text(), /\/hacks\/cloudflare-test-adventure/);
  const feed = await get('/feed.xml');
  assert.equal(feed.headers.get('Cache-Control'), 'no-store');
  assert.match(feed.headers.get('Link'), /rel="hub"/);
  assert.match(await feed.text(), /<title>Cloudflare Test Adventure<\/title>/);
  rows.push({ ...game, id: 'new-game', title: 'New Publication' });
  assert.match(await (await get('/feed.xml')).text(), /\/hacks\/new-publication/);
  // Explicit authorization bypasses public caches, without forwarding credentials to the database.
  const fresh = await get('/sitemap-hacks.xml', { headers: { Authorization: 'Bearer test-cache-bypass' } });
  assert.match(await fresh.text(), /\/hacks\/new-publication/);
  rows = Array.from({ length: 1001 }, (_, i) => ({ ...game, id: `game-${i}`, title: `Game ${i}` }));
  assert.equal([...((await (await get('/sitemap-hacks.xml', { headers: { Authorization: 'Bearer test-cache-bypass' } })).text())).matchAll(/<loc>/g)].length, 1001);
  rows = [game];
  for (const route of ['/', '/feed.xml', '/sitemap-hacks.xml']) {
    const response = await get(route, { method: 'HEAD' });
    assert.equal(response.status, 200);
    assert.equal(await response.text(), '');
    assert.equal((await get(route, { method: 'POST' })).status, 405);
  }
  const readsBeforeAssets = databaseReads;
  const index = await readFile('dist/index.html', 'utf8');
  const script = index.match(/src="(\/assets\/[^" ]+\.js)"/)[1];
  for (const route of ['/robots.txt', '/sitemap.xml', '/ads.txt', '/logo.jpeg', script]) {
    const response = await get(route);
    assert.equal(response.status, 200, route);
    assert(!response.headers.get('Content-Type')?.includes('text/html'), route);
  }
  for (const route of ['/assets/missing.js', '/webapp/missing.wasm', '/api/no-such-endpoint']) assert.equal((await get(route)).status, 404, route);
  assert.equal(databaseReads, readsBeforeAssets, 'Static assets do not query the database');
  assert.equal((await get('/api/notify-discovery')).status, 405);
  assert.equal((await get('/api/notify-discovery', { method: 'POST' })).status, 401);
  assert.equal((await get('/api/notify-discovery', { method: 'POST', headers: { Authorization: 'Bearer invalid-test-token' } })).status, 401);
  // Matching live data reuses exact build-time HTML. Changed data must never
  // reuse that snapshot, even if a game keeps the same URL.
  const snapshots = JSON.parse(await readFile('server-dist/cloudflare-snapshots.json', 'utf8'));
  rows = JSON.parse(await readFile('server-dist/cloudflare-catalogue.json', 'utf8'));
  const detailPath = Object.keys(snapshots.pages).find(path => path.startsWith('/hacks/'));
  for (const path of ['/', '/hacks', detailPath]) {
    const response = await get(path, { headers: { Authorization: 'Bearer test-cache-bypass' } });
    assert.equal(response.status, 200);
    assert.equal(await response.text(), await readFile('dist' + snapshots.pages[path], 'utf8'), 'Matching snapshot: ' + path);
  }
  assert.equal((await get(snapshots.pages['/'])).status, 404, 'Internal HTML assets are not public duplicate URLs');
  rows[0] = { ...rows[0], description: 'A fresh database edit must appear without rebuilding the deployment.' };
  const edited = await get(detailPath, { headers: { Authorization: 'Bearer test-cache-bypass' } });
  assert.equal(edited.status, 200);
  assert((await edited.text()).includes(rows[0].description));
  rows = [game];
  failDatabase = true;
  const cached = await get('/hacks', { headers: { Cookie: '_ga=test-analytics-cookie' } });
  assert.equal(cached.status, 200, 'Public page remains available from its five-minute cache');
  for (const route of ['/hacks/uncached-game', '/feed.xml', '/sitemap-hacks.xml']) {
    const response = await get(route, { headers: { Authorization: 'Bearer test-cache-bypass' } });
    assert.equal(response.status, 503, route);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(response.headers.get('Retry-After'), '300');
  }
  assert.equal((await get(script)).status, 200, 'Static assets survive database outages');
  console.log('PASS: workerd SSR, canonical URLs, redirects, static asset routing, live paginated sitemap/feed, cache, HEAD/405/404/503, admin noindex and rejected unauthenticated notifications.');
} finally {
  // Wrangler owns workerd children. Terminate only the process tree we started.
  if (child.exitCode === null) {
    if (process.platform === 'win32') {
      const stop = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      await once(stop, 'exit');
    } else { child.kill('SIGTERM'); await once(child, 'exit'); }
  }
  database.closeAllConnections();
  await new Promise(resolve => database.close(resolve));
}
