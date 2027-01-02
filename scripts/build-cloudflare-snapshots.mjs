// Pre-render the bundled catalogue after export-catalogue has optionally
// refreshed public/data from Supabase. Runtime page requests never query DB.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';

process.env.NODE_ENV = 'production';
try { process.loadEnvFile('.env'); } catch { /* CI uses environment variables. */ }
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, logLevel: 'error' });
try {
  const { fetchCatalogue, fetchHackDetail, HACK_FIELDS } = await vite.ssrLoadModule('/server/catalogue.ts');
  const { buildSlugIndex, findIdBySlug } = await vite.ssrLoadModule('/src/lib/slug.ts');
  const { render } = await import('../server-dist/entry-server.js');
  const catalogueConfig = { snapshotOnly: true };
  const rows = await fetchCatalogue(HACK_FIELDS, catalogueConfig);
  const stableFields = HACK_FIELDS.split(',');
  const stableRows = rows.map(row => Object.fromEntries(stableFields
    .map(field => [field, row[field]])
    .sort(([left], [right]) => left.localeCompare(right))));
  const catalogueHash = createHash('sha256').update(JSON.stringify(stableRows)).digest('hex');
  const index = buildSlugIndex(rows.map(row => ({ ...row, createdAt: row.created_at })));
  const catalogue = JSON.parse(await readFile('public/data/catalogue.json', 'utf8'));
  const publishedSlugs = new Set((catalogue.topLists ?? []).filter(row => row.is_published === true).map(row => row.slug));
  let rankings;
  try {
    rankings = JSON.parse(await readFile('public/data/published-rankings.json', 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT' || publishedSlugs.size) throw error;
    // Snapshots predating rankings have no public editions.
    rankings = [];
  }
  if (!Array.isArray(rankings) || rankings.some(row =>
    row.is_published !== true || !publishedSlugs.has(row.slug) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug))
    || new Set(rankings.map(row => row.slug)).size !== publishedSlugs.size || rankings.length !== publishedSlugs.size) {
    throw new Error('Only published rankings with canonical slugs can be rendered.');
  }
  await writeFile('dist/data/published-rankings.json', JSON.stringify(rankings));
  const rankingRoutes = new Set(['/top-5-10', ...rankings.map(row => '/top-5-10/' + row.slug)]);
  const routes = ['/', '/hacks', '/cheats', '/emulators', '/editorial', '/guides', '/qa', '/about', '/privacy', '/terms', '/contact',
    ...rows.map(row => '/hacks/' + index.get(row.id)), ...rankingRoutes];
  const template = (await readFile('dist/index.html', 'utf8')).replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/<meta\s+name="description"[\s\S]*?\/>/, '');
  const pages = {};
  const publicRewrites = [];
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
        detail = await fetchHackDetail(id, catalogueConfig);
      }
      if (!detail) throw new Error(`Cannot load detail data for ${route}`);
      data = rows.map(row => row.id === id ? { ...row, ...detail, detail_loaded: true } : row);
    }
    const result = render(route, data, rankingRoutes.has(route) ? rankings : null);
    if (result.status !== 200 || result.location) throw new Error(`Cannot pre-render ${route}`);
    // Asset rewrites only accept relative paths. Forward apex visitors
    // before hydration, retaining referral parameters and fragment links.
    const staticPage = route === '/' || route === '/hacks' || route === '/cheats' || detailRoute || rankingRoutes.has(route);
    const canonicalHostScript = staticPage
      ? '<script>if(location.hostname==="pokesmith.com")location.replace("https://www.pokesmith.com"+location.pathname+location.search+location.hash)</script>'
      : '';
    const html = template.replace('<head>', '<head>' + canonicalHostScript).replace('</head>', () => `${result.head}</head>`)
      .replace('<div id="root"></div>', () => `<div id="root">${result.html}</div><script id="pokesmith-data" type="application/json">${result.data}</script>`);
    const asset = route === '/' ? '/_render/home.html' : `/_render/${i}.html`;
    await writeFile('dist' + asset, html);
    pages[route] = asset;
    if (staticPage && route !== '/') publicRewrites.push(`${route} ${asset} 200`);
  }
  const baseRewrites = await readFile('public/_redirects', 'utf8');
  await writeFile('dist/_redirects', [baseRewrites.trimEnd(), ...publicRewrites, ''].join('\n'));
  await writeFile('server-dist/cloudflare-snapshots.json', JSON.stringify({ generatedAt: new Date().toISOString(), catalogueHash, pages }));
  // Local integration fixtures only; never uploaded as a public asset.
  await writeFile('server-dist/cloudflare-catalogue.json', JSON.stringify(rows));
  console.log(`Pre-rendered ${routes.length} public routes from the bundled catalogue snapshot.`);
} finally {
  await vite.close();
}
