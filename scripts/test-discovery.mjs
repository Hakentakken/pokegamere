// Validate the RSS feed from committed static catalogue data. This check does
// not contact Supabase or an external discovery service.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';

const catalogue = JSON.parse(await readFile('public/data/catalogue.json', 'utf8'));
assert(Array.isArray(catalogue.hacks) && catalogue.hacks.length > 0, 'Static catalogue has hacks');

const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  logLevel: 'error',
});
try {
  const { renderFeed } = await vite.ssrLoadModule('/server/discovery.ts');
  const feed = renderFeed(catalogue.hacks.map((hack) => ({
    ...hack,
    description: '',
  })));
  assert.equal([...feed.matchAll(/<item>/g)].length, catalogue.hacks.length);
  assert(feed.includes('rel="self"'));
  assert(!feed.includes('rel="hub"'));
  assert(!feed.includes('Invalid Date'));

  const sample = renderFeed([{
    id: 'test-id', title: 'Pokémon & Test', description: '<markup> "quoted"', created_at: 'invalid',
  }]);
  assert(sample.includes('Pokémon &amp; Test'));
  assert(sample.includes('&lt;markup&gt; &quot;quoted&quot;'));
  assert(!sample.includes('Invalid Date'));
  console.log(`PASS: static RSS contains ${catalogue.hacks.length} hacks, escapes XML content and performs no live publication.`);
} finally {
  await vite.close();
}
