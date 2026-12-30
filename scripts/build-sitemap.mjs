// Build public sitemaps from the catalogue export. No database request is
// needed during the build after scripts/export-catalogue.mjs has completed.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cataloguePath = path.join(root, 'public', 'data', 'catalogue.json')
const catalogue = JSON.parse(readFileSync(cataloguePath, 'utf8'))
const hacks = catalogue.hacks
if (!Array.isArray(hacks) || hacks.length === 0) {
  throw new Error('build-sitemap: static catalogue has no hacks; refusing to write empty sitemap files.')
}

function shortId(id) {
  return String(id).replace(/-/g, '').slice(0, 8)
}

function slugify(title) {
  return (title ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '')
}

function buildSlugIndex(rows) {
  const sorted = [...rows].sort((a, b) => {
    const ta = Date.parse(a.created_at ?? '') || 0
    const tb = Date.parse(b.created_at ?? '') || 0
    return ta - tb || String(a.id).localeCompare(String(b.id))
  })
  const index = new Map()
  const used = new Set()
  for (const row of sorted) {
    const id = String(row.id)
    const base = slugify(row.title) || `hack-${shortId(id)}`
    let slug = base
    if (used.has(slug)) slug = `${base}-${shortId(id)}`
    let suffix = 2
    while (used.has(slug)) slug = `${base}-${shortId(id)}-${suffix++}`
    used.add(slug)
    index.set(id, slug)
  }
  return index
}

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const staticRoutes = [
  '/', '/hacks', '/top-5-10', '/cheats', '/emulators', '/editorial', '/guides', '/qa',
  '/about', '/privacy', '/terms', '/contact',
]
const index = buildSlugIndex(hacks)
const hackRoutes = hacks.map((hack) => ({
  loc: `/hacks/${index.get(String(hack.id))}`,
  lastmod: (hack.updated_at || hack.created_at) && Number.isFinite(Date.parse(hack.updated_at || hack.created_at))
    ? new Date(hack.updated_at || hack.created_at).toISOString().slice(0, 10)
    : undefined,
}))

function writeSitemap(routes, filename) {
  const body = routes.map((route) => {
    const lastmod = route.lastmod ? `<lastmod>${xmlEscape(route.lastmod)}</lastmod>` : ''
    return `  <url><loc>https://www.pokesmith.com${xmlEscape(route.loc)}</loc>${lastmod}</url>`
  }).join('\n')
  writeFileSync(path.join(root, 'public', filename), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`)
}

const listRoutes = (catalogue.topLists || []).filter(list => list.is_published === true && list.slug).map(list => ({
  loc: `/top-5-10/${encodeURIComponent(list.slug)}`,
  lastmod: Number.isFinite(Date.parse(list.updated_at || list.created_at))
    ? new Date(list.updated_at || list.created_at).toISOString() : undefined,
}))
writeSitemap([...staticRoutes.map((loc) => ({ loc })), ...listRoutes], 'sitemap.xml')
writeSitemap(hackRoutes, 'sitemap-hacks.xml')
console.log(`Wrote public/sitemap.xml (${staticRoutes.length} static routes and ${listRoutes.length} published lists).`)
console.log(`Wrote public/sitemap-hacks.xml (${hackRoutes.length} routes).`)
