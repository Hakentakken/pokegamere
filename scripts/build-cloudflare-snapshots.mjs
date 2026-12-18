// Pre-render the current Supabase catalogue on the build machine. The export
// runs first, so detail snapshots include their matching per-hack JSON rows.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';

process.env.NODE_ENV = 'production';
try { process.loadEnvFile('.env'); } catch { /* CI uses environment variables. */ }
const snapshotOnly = process.env.POKESMITH_CATALOGUE_SOURCE === 'snapshot';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, logLevel: 'error' });
try {
  const { fetchCatalogue, fetchHackDetail, HACK_FIELDS } = await vite.ssrLoadModule('/server/catalogue.ts');
  const { buildSlugIndex, findIdBySlug } = await vite.ssrLoadModule('/src/lib/slug.ts');
  const { render } = await import('../server-dist/entry-server.js');
  const catalogueConfig = snapshotOnly ? { snapshotOnly: true } : undefined;
  const rows = await fetchCatalogue(HACK_FIELDS, catalogueConfig);
  const stableFields = HACK_FIELDS.split(',');
  const stableRows = rows.map(row => Object.fromEntries(stableFields
    .map(field => [field, row[field]])
    .sort(([left], [right]) => left.localeCompare(right))));
  const catalogueHash = createHash('sha256').update(JSON.stringify(stableRows)).digest('hex');
  const index = buildSlugIndex(rows.map(row => ({ ...row, createdAt: row.created_at })));
  const routes = ['/', '/hacks', '/cheats', '/emulators', '/editorial', '/guides', '/qa', '/about', '/privacy', '/terms', '/contact',
    ...rows.map(row => '/hacks/' + index.get(row.id))];
  const template = (await readFile('dist/index.html', 'utf8')).replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/<meta\s+name="description"[\s\S]*?\/>/, '');
  const pages = {};
  await mkdir('dist/_render', { recursive: true });
  for (const [i, route] of routes.entries()) {
    let data = route === '/' || route.startsWith('/hacks') ? rows : null;
    const detailRoute = route.match(/^\/hacks\/([^/]+)$/);
    if (detailRoute && data) {
      const id = findIdBySlug(index, rows, detailRoute[1]);
      if (!id) throw new Error(`Cannot find catalogue record for ${route}`);
      const detailPath = `public/data/hacks/${id}.json`;
      let detail;
      try {
        detail = JSON.parse(await readFile(detailPath, 'utf8'));
      } catch {
        if (snapshotOnly) detail = await fetchHackDetail(id, catalogueConfig);
        else detail = await fetchHackDetail(id);
      }
      if (!detail) throw new Error(`Cannot load detail data for ${route}`);
      data = rows.map(row => row.id === id ? { ...row, ...detail, detail_loaded: true } : row);
    }
    const result = render(route, data);
    if (result.status !== 200 || result.location) throw new Error(`Cannot pre-render ${route}`);
    const html = template.replace('</head>', `${result.head}</head>`)
      .replace('<div id="root"></div>', `<div id="root">${result.html}</div><script id="pokesmith-data" type="application/json">${result.data}</script>`);
    const asset = `/_render/${i}.html`;
    await writeFile('dist' + asset, html);
    pages[route] = asset;
  }
  await writeFile('server-dist/cloudflare-snapshots.json', JSON.stringify({ generatedAt: new Date().toISOString(), catalogueHash, pages }));
  // Local integration fixtures only; never uploaded as a public asset.
  await writeFile('server-dist/cloudflare-catalogue.json', JSON.stringify(rows));
  console.log(`Pre-rendered ${routes.length} public routes from the ${snapshotOnly ? 'bundled catalogue snapshot' : 'live Supabase catalogue'}.`);
} finally {
  await vite.close();
}
