import { fetchCatalogue } from '../server/catalogue.js'

type ApiResponse = {
  statusCode: number
  setHeader: (name: string, value: string) => void
  end: (body?: string) => void
}
// GET /sitemap-hacks.xml — Vercel fallback generated from the bundled snapshot.
//
// Reached via the `/sitemap-hacks.xml -> /api/sitemap-hacks` rewrite in
// vercel.json, which MUST stay above the SPA catch-all rewrite.
//
// Slug logic is an exact mirror of src/lib/slug.ts (keep in sync). Runtime
// requests never query Supabase or rely on an anonymous table grant.
export default async function handler(req: unknown, res: ApiResponse): Promise<void> {
  void req
  const SITE_URL = 'https://www.pokesmith.com'
  try {
    const hacks = await fetchCatalogue('id,title,created_at,updated_at', { snapshotOnly: true })

    const index = buildSlugIndex(
      (hacks || []).map((h) => ({
        id: String(h.id),
        title: h.title,
        createdAt: h.created_at,
      }))
    )

    const rows = (hacks || [])
      .map((h) => {
        const slug = index.get(String(h.id))
        if (!slug) return null
        const lastmod = (h.updated_at || h.created_at) && Number.isFinite(Date.parse(h.updated_at || h.created_at))
          ? new Date(h.updated_at || h.created_at).toISOString().slice(0, 10)
          : null
        return (
          '  <url><loc>' +
          SITE_URL +
          '/hacks/' +
          xmlEscape(slug) +
          '</loc>' +
          (lastmod ? '<lastmod>' + lastmod + '</lastmod>' : '') +
          '</url>'
        )
      })
      .filter((r): r is string => r !== null)

    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      rows.join('\n') +
      '\n</urlset>\n'

    res.statusCode = 200
    res.setHeader('Content-Type', 'application/xml; charset=utf-8')
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=900, stale-while-revalidate=86400')
    res.end(xml)
  } catch (err) {
    console.error('sitemap-hacks: failed to generate sitemap:', err instanceof Error ? err.message : 'unknown error')
    res.statusCode = 503
    res.setHeader('Retry-After', '300')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('sitemap-hacks: temporarily unavailable (database or configuration error).')
  }
}

// --- slug logic: exact mirror of src/lib/slug.ts (keep in sync) ---
function shortId(id: string): string {
  return String(id).replace(/-/g, '').slice(0, 8)
}

function slugify(title: string | null | undefined): string {
  return (title ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '')
}

type SlugRow = { id: string; title: string | null | undefined; createdAt?: string | null }

function buildSlugIndex(rows: SlugRow[]): Map<string, string> {
  const sorted = [...rows].sort((a, b) => {
    const ta = Date.parse(a.createdAt ?? '') || 0
    const tb = Date.parse(b.createdAt ?? '') || 0
    return ta - tb || String(a.id).localeCompare(String(b.id))
  })
  const index = new Map<string, string>()
  const used = new Set<string>()
  for (const row of sorted) {
    const id = String(row.id)
    const base = slugify(row.title) || `hack-${shortId(id)}`
    let slug = base
    if (used.has(slug)) slug = `${base}-${shortId(id)}`
    let n = 2
    while (used.has(slug)) slug = `${base}-${shortId(id)}-${n++}`
    used.add(slug)
    index.set(id, slug)
  }
  return index
}
// --- end slug mirror ---

function xmlEscape(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
