import { buildSlugIndex } from '../src/lib/slug.js';

export const SITE_ORIGIN = 'https://www.pokesmith.com';
export const FEED_URL = `${SITE_ORIGIN}/feed.xml`;

type FeedGame = { id: string; title: string | null; description: string | null; created_at: string | null };

const xml = (value: string) => value
  // eslint-disable-next-line no-control-regex -- XML 1.0 forbids these characters, even in escaped text.
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!);

export function renderFeed(games: FeedGame[]) {
  const index = buildSlugIndex(games.map(game => ({ id: String(game.id), title: game.title, createdAt: game.created_at })));
  const items = [...games].reverse().map(game => {
    const url = `${SITE_ORIGIN}/hacks/${index.get(String(game.id))}`;
    const published = game.created_at && Number.isFinite(Date.parse(game.created_at))
      ? `<pubDate>${new Date(game.created_at).toUTCString()}</pubDate>` : '';
    return `<item><title>${xml(game.title || 'Untitled game')}</title><link>${xml(url)}</link>` +
      `<guid isPermaLink="false">pokesmith:game:${xml(String(game.id))}</guid>` +
      `<description>${xml(game.description || '')}</description>${published}</item>`;
  });
  // RSS pubDate stays the original publication date, not the latest edit time.
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>PokeSmith game catalogue</title><link>${SITE_ORIGIN}/hacks</link>
<description>Published games, release information and player guides from PokeSmith.</description><language>en</language>
<atom:link href="${FEED_URL}" rel="self" type="application/rss+xml" />
${items.join('\n')}
</channel></rss>\n`;
}
