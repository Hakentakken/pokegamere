// Pre-render the current public catalogue on the build machine. The Worker
// checks live data before reusing these files, so publication/edits still work.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';

process.env.NODE_ENV = 'production';
try { process.loadEnvFile('.env'); } catch { /* CI uses environment variables. */ }
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, logLevel: 'error' });
try {
  const { fetchCatalogue } = await vite.ssrLoadModule('/server/catalogue.ts');
  const { buildSlugIndex } = await vite.ssrLoadModule('/src/lib/slug.ts');
  const { render } = await import('../server-dist/entry-server.js');
  const rows = await fetchCatalogue();
  const catalogueHash = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  const index = buildSlugIndex(rows.map(row => ({ ...row, createdAt: row.created_at })));
  const routes = ['/', '/hacks', '/cheats', '/emulators', '/editorial', '/guides', '/qa', '/about', '/privacy', '/terms', '/contact',
    ...rows.map(row => '/hacks/' + index.get(row.id))];
  const template = (await readFile('dist/index.html', 'utf8')).replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/<meta\s+name="description"[\s\S]*?\/>/, '');
  const pages = {};
  await mkdir('dist/_render', { recursive: true });
  for (const [i, route] of routes.entries()) {
    const data = route === '/' || route.startsWith('/hacks') ? rows : null;
    const result = render(route, data);
    if (result.status !== 200 || result.location) throw new Error(`Cannot pre-render ${route}`);
    const html = template.replace('</head>', `${result.head}</head>`)
      .replace('<div id="root"></div>', `<div id="root">${result.html}</div><script id="pokesmith-data" type="application/json">${result.data}</script>`);
    const asset = `/_render/${i}.html`;
    await writeFile('dist' + asset, html);
    pages[route] = asset;
  }
  await writeFile('server-dist/cloudflare-snapshots.json', JSON.stringify({ catalogueHash, pages }));
  // Local integration fixtures only; never uploaded as a public asset.
  await writeFile('server-dist/cloudflare-catalogue.json', JSON.stringify(rows));
  console.log(`Pre-rendered ${routes.length} public routes; live changes retain server rendering.`);
} finally {
  await vite.close();
}
