# PokeSmith (pokegamere)

React 19 + TypeScript + Vite + Tailwind CSS, backed by **Supabase** (auth, database, storage). Public pages use server-rendered HTML on Cloudflare Workers and React hydration for navigation and interaction.

## Cloudflare Workers migration (Free plan only)

`wrangler.jsonc` and `worker/index.ts` provide a Cloudflare deployment of the
existing React renderer. The Vercel configuration remains available during the
cutover. Supabase data, authentication and storage stay in the existing project.

```bash
npm run build:cloudflare   # build, pre-render, Worker type-check and deployment dry run
npm run check:cloudflare   # local workerd integration tests with a mock database
npm run preview:cloudflare # local Worker with the real public catalogue
npm run cloudflare:login   # authorize the CLI without billing permissions
npm run deploy:cloudflare # rebuild, verify and publish the current catalogue
```

Before the first upload, confirm **Workers Free** in the selected Cloudflare
account. The zone's Free plan and the Workers Free plan are separate: check the
Workers subscription, not only the domain plan. Do not enable Workers Paid, add
payment details, activate a trial or provision paid bindings. The configuration
uses only Workers and Static Assets; it does not create KV, R2, D1, Queues,
Containers or other services. A Wrangler file cannot force a paid account onto
the free plan, so this account check is required before deployment.

After the build and checks, run `npx wrangler deploy --no-autoconfig`. The configured
Worker is `pokesmith`, at `https://pokesmith.pokegamere.workers.dev`, with Custom
Domains for `pokesmith.com` and `www.pokesmith.com`. The apex redirects to `www`
while preserving paths and queries. The Cloudflare zone uses the Free Website
plan, with `kristina.ns.cloudflare.com` and `nicolas.ns.cloudflare.com` assigned
at Namecheap. Google site verification and existing mail DNS records are retained.
Always Use HTTPS is enabled, and Browser Cache TTL is set to Respect Existing
Headers so public pages use the application's five-minute edge cache without a
four-hour browser override. On November 29, 2026, all 101 sitemap URLs passed the
availability audit on the custom domain; HTTPS and apex redirects were verified.

`build:cloudflare` pre-renders every current public route into internal Static
Assets. Before reusing a catalogue page, the Worker hashes a fresh, public
database read and compares it with the build snapshot. Matching data skips React
rendering; changed data or new routes use the live renderer and five-minute cache.
Snapshots are never substituted for failed database reads. This keeps publication,
edits, deletes and legacy redirects working without serving stale build data.
Automatic builds after catalogue updates refresh this CPU-saving fast path:
the live-rendering fallback can exceed the Free plan's 10 ms CPU allowance.
The internal `/_render/*` asset URLs return 404 to direct requests.

### Automatic catalogue refreshes

Workers Builds connects `Hakentakken/pokegamere`, production branch `main`.
Use build command `npm run build:cloudflare:ci` and deploy command
`npx wrangler deploy --no-autoconfig`, with root `/` and preview builds disabled.
Build variables need `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (the same public
client configuration used locally) and `NODE_VERSION=22`. No service-role key is
needed. Keep Workers Free; no payment details or plan upgrade are required.

Create a Deploy Hook for `main` and store its URL in the Worker secret
`CLOUDFLARE_DEPLOY_HOOK`. Store the administrator's login email in the Worker
secret `ADMIN_EMAIL`. Never commit the hook or expose it through a `VITE_*`
variable. Wrangler preserves these secrets across subsequent deployments.

The admin page requests a refresh after a successful game insert, update or
delete. The server verifies the session with Supabase and requires a confirmed
email matching `ADMIN_EMAIL` before triggering the fixed private hook. Discovery
and deployment run independently; their failure cannot undo a successful save.
The admin notice confirms when the build was accepted, not when deployment has
finished. A failed refresh shows a retry button; do not upload the game again.
Direct changes made outside the admin page need a manual build or an equivalent
webhook. Code pushes to `main` also rebuild automatically.

Workers Builds Free includes **3,000 build minutes per month**. At twenty game
uploads, five minutes per build would use 100 minutes. Edits, deletes, code
pushes and retries also consume minutes. The separate runtime limit still depends
on visitor traffic, not on monthly upload count. See
[Builds limits and pricing](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/).
`npm run deploy:cloudflare` remains a manual recovery option.

Static assets are served before the Worker and their requests are free and
unlimited. The homepage, live sitemap, feed and API routes explicitly run the
Worker first; other application URLs fall through to the renderer. This retains
SEO HTML, canonical URLs, legacy redirects, genuine 404s, authenticated discovery
notifications and noindexed admin/login pages. Public HTML and sitemap responses
use the free Cache API for five minutes; the feed and authenticated requests are
not cached. Cache hits still count as Worker requests.

Workers Free currently allows 100,000 dynamic requests per account per day and
10 ms CPU per invocation. Exceeding a free limit can cause errors or interruption;
it does not authorize upgrading. Local workerd checks verify behavior, **not**
production CPU allowance. If rendering exceeds the free CPU limit, optimize or
pre-render before moving the production domain; do not solve it with a paid plan.
See [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
and [asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).

The Worker uses the same public Supabase URL/anon key already compiled into the
browser bundle. Optional `SUPABASE_URL` / `SUPABASE_ANON_KEY` Worker bindings can
override the server connection. Never configure a service-role key. `.env`,
`.dev.vars`, `.wrangler/` and all generated bundles are ignored by Git.

## Search visibility and publishing

The canonical host is `https://www.pokesmith.com`, matching the existing Vercel Domains redirect from the apex host. Do not add a reverse `www` → apex rule in `vercel.json`: it creates a redirect loop on deep links. The hosting-level domain configuration owns hostname redirects; application redirects only normalize game paths on the same host.

`npm run build` produces the browser assets in `dist/` and the server renderer in `server-dist/`. Deploy both through the included Vercel configuration: a static-only upload of `dist/` does **not** provide server rendering or the live sitemap. No database migration is required. Server functions use the public, RLS-filtered Supabase key, never a service-role key.

The server renderer bundles its dependencies (`ssr.noExternal: true`). The page function loads that renderer dynamically, so relying on function tracing to discover external React/router dependencies caused production `ERR_MODULE_NOT_FOUND` failures. `scripts/test-deployment.mjs` runs the built handlers in a temporary directory without `node_modules` to catch this before deployment.

Vercel uses explicit ordered `routes` so `/`, `/sitemap-hacks.xml` and `/feed.xml` reach their functions **before** the filesystem phase. Ordinary rewrites lose to `dist/index.html` and the build-time sitemap, leaving the homepage without server-rendered content and the public game sitemap stale. Other static assets are served after these overrides. Do not mix `routes` with top-level `rewrites`, `headers`, or `redirects`.

- `api/page.ts` serves the page content, unique title, description, canonical and JSON-LD in the initial response. Game and catalogue pages read current public records. It returns permanent redirects for legacy UUID URLs, 404 for missing games, and a non-cacheable 503 for upstream failures.
- Public catalogue reads share overlapping requests within each function instance and retry transport failures or transient HTTP errors once. A total eight-second database budget bounds all pagination and retries; each attempt has a three-second timeout. Authentication/configuration errors and upstream backoff instructions are not retried. No stale or partial catalogue is returned as success. Page, sitemap and feed functions have an explicit 30-second execution limit, leaving time for rendering and controlled error responses.
- Run `npm run audit:availability` to check every current sitemap URL for HTTP 200, rendered content, a single matching canonical, no redirects and no indexing-blocking robots directives; results are saved to `reports.local/availability-audit.json`. This is a point-in-time check, not scheduled monitoring or proof of Google indexing.
- `/sitemap-hacks.xml` reads current public records with pagination. Both the sitemap and page HTML have a five-minute edge cache. Newly published games become discoverable without a rebuild; Google still decides when to crawl and index them. Keep published titles stable: slugs are derived from titles, and a title edit changes the URL. When renaming a published game, preserve its old slug in `LEGACY_HACK_SLUGS` in `src/lib/slug.ts`, mapped to the same record ID. Both server requests (301) and client navigation resolve these aliases; deleted records remain 404.
- The patcher implementation and assets are retained, but its public route is removed. `/patcher` returns a noindexed 404, including for direct visits; navigation and sitemaps do not link to it.
- Local `npm run dev` and ordinary `npm run preview` are client-only. To exercise the production HTML and HTTP behavior, run `npm run build`, then `npm run preview:seo` (http://127.0.0.1:4175).
- Run `npm run check:seo`, then `npm run check:seo-server`. `node scripts/test-sitemap-endpoint.mjs` checks the real live database against the sitemap; `npm run audit:content` identifies catalogue entries needing editorial attention.

### Game metadata and rendering

Game detail metadata is generated by `src/lib/gameMetadata.ts` from the displayed
record: the full game name, supported console platform when recorded, a concise
description, cover-image previews, `VideoGame` data and a `BreadcrumbList` that
matches the visible Home / Hacks / game trail. Server HTML and client navigation
share these values; preview images are cleared when navigating to another kind
of page. No keyword lists, invented review ratings or release dates are added.

Motion preferences use an SSR-compatible subscription in `src/lib/motion.ts`.
The initial browser render matches server markup before applying the visitor's
reduced-motion preference, avoiding hydration errors and responding to later
preference changes.

### Download links

Use `src/components/DownloadLink.tsx` for all download buttons and download-page
links. It always renders `rel="nofollow noopener noreferrer"` while preserving
the supplied URL, label, styling and target. Existing and future game listings
inherit this policy through `DownloadBand`; no per-listing database edit is needed.
Keep ordinary internal navigation and documentation links separate.

### Search Console from this workspace

The VS Code Google Search Console MCP extension stores credentials outside this repository. The local fallback utility reads its ADC file without printing tokens:

```bash
npm run search-console -- sites
npm run search-console -- sitemaps sc-domain:pokesmith.com
npm run search-console -- performance sc-domain:pokesmith.com
npm run search-console -- inspect sc-domain:pokesmith.com https://www.pokesmith.com/hacks/pokemon-z-english
npm run search-console -- audit sc-domain:pokesmith.com
```

Set `GSC_CREDENTIALS_PATH` to the extension's ADC file if your storage location differs. Reauthenticate through the extension if Google revokes or expires its refresh token. The utility never uses Google's restricted Indexing API for ordinary game pages.

After deployment has been verified, submit the two existing sitemap URLs using Search Console or the utility's `submit` command. Do not repeatedly resubmit unchanged sitemaps. Do not commit credentials or deploy the local admin utility as a public API.

The `audit` command inspects every canonical URL in both current live sitemaps and saves per-URL results to the git-ignored `reports.local/indexing-audit.json`. It also checks game links in the catalogue HTML. It reads Google's historical index records; it does **not** request indexing or perform Google's live test. Missing sitemap associations in inspection results are recorded separately from actual sitemap membership. An inspection error is never counted as a non-indexed page.

Publishing a publicly readable Supabase game automatically adds its URL to the dynamic sitemap and server-rendered catalogue, subject to the five-minute cache. No per-game submission is needed for discovery. Google chooses the crawl/indexing schedule. Its Indexing API is restricted to eligible job-posting and livestream content, not game pages; there is no supported bulk equivalent of the Search Console “Request indexing” button for these pages. Keep Google credentials out of the admin frontend and do not label a sitemap update or API inspection as successful indexing.

`/feed.xml` is a live RSS feed of all public games, with canonical URLs and WebSub discovery links. It uses the same public database permissions and slug utility as the site, paginates beyond Supabase's response limit, and is not cached so the hub can fetch a newly published game immediately. Submit this feed URL once through Search Console as an additional sitemap; it is also advertised in `robots.txt` and the HTML head.

After a successful game upload or edit through `/admin`, the app calls `/api/notify-discovery`. The server verifies the Supabase user session and broadcasts the fixed public feed URL to Google's PubSubHubbub hub. Google documents RSS/Atom plus WebSub as a supported discovery mechanism: https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap. A successful notification means the hub accepted it, **not** that Google Search subscribed, crawled or indexed a game. Failures are shown separately from successful saves; the sitemap remains available. Direct database changes appear in the feed and sitemap automatically, but do not trigger the admin notification. No Google OAuth credentials, service-role key, database migration, paid indexing service or scheduled job is used.

### Editorial and launch checks

The admin game tab includes an editorial review queue for brief or repeated descriptions and missing creator/platform/status information. It opens the existing edit form; it does not rewrite or publish records automatically. The review flag is not a Google policy threshold. Game pages show a short excerpt near the title, with the full overview, features and screenshots above downloads.

Before requesting an AdSense review, verify the actual account rejection details and every public section, not only the homepage. Remaining checks include source-checked original game descriptions, distribution rights for linked files, accurate credits, and the account's Privacy & messaging configuration. Google requires a certified CMP for personalized ads to users in the EEA, UK and Switzerland; a privacy-policy page alone does not implement that requirement. Also review Auto ads page exclusions for admin, login, error and other non-content pages. These account settings have not been verified or changed locally. No AdSense approval is implied by successful build or SEO tests.

The homepage now links to `/guides`, an original player guide covering release selection, patch/standalone/patched-ROM formats, source checks and save backups. The public policies disclose the catalogue's mixed external download formats. Download panels display the actual destination hostname without claiming it is a verified creator source. Per-game format and redistribution permissions remain an editorial check; they are not inferred from a file-hosting domain.

Public contact: **pokesmithoriginal@gmail.com**. Ratings are administrator-entered catalogue ratings, not verified player-review averages. The privacy page describes existing Analytics, AdSense, embeds, storage and contact handling; it is not a substitute for configuring any consent requirements applicable to actual visitors.

The November 13, 2026 audit found 81 public games and 55 descriptions shorter than 100 words. This is an editorial review indicator, not a Google word-count rule. Add original, source-checked information and verify linked file rights before requesting another AdSense review; layout and metadata changes alone cannot guarantee approval.

No paid service, billing activation, quota purchase or scheduled indexing job is needed by this implementation. Hosting requests still consume the existing plan's resources. Verify that plan and its spending controls before production deployment; do not upgrade or enable overages to deploy this change.

## Local setup

```bash
npm install        # install dependencies
npm run dev        # start dev server → http://localhost:5173
npm run build      # type-check (tsc -b) + production build to dist/
npm run preview    # serve the production build
npm run lint       # eslint
npm run check:db   # verify Supabase connection + tables/columns/storage (reads .env, prints no keys)
npm run check:images # verify screenshot/Drive URL helpers against the live DB + real HTTP fetches
npm run check:ui    # render every page + component to HTML with real DB rows (crash/edge-case check)
```

## Environment variables

Copy `.env.example` to `.env` and fill in your Supabase project values
(Supabase Dashboard → **Project Settings → API**):

| Variable | Description |
| --- | --- |
| `VITE_SUPABASE_URL` | e.g. `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | the public `anon` API key (safe for the browser) |

`.env` is git-ignored — never commit real keys. Only `VITE_*` variables are exposed to the client bundle, so only use the **anon** key (protected by RLS), never the `service_role` key.

The Supabase client is created in `src/lib/supabase.ts`.

### Supabase resources used by the app

- **Tables:** `hacks`, `cheats`, `emulators`
- **Auth:** email/password login for the `/admin` dashboard (`/login` page)
- **Storage bucket:** `hacks` (public) — cover images uploaded under `covers/`

### Screenshots & Google Drive images

`hacks.screenshots` is a **`text`** column holding a JSON array of image URLs
(`["https://…","https://…"]`). Rows written by older admin versions also contain
Postgres array literals (`{url1,url2}`) and double-encoded JSON, so every read
and write goes through one shared codec — no database migration was needed:

- `src/lib/imageList.ts` — reads every legacy encoding, writes canonical JSON.
- `src/lib/imageUrl.ts` — converts public **Google Drive share links**
  (`/file/d/<ID>/view`, `open?id=`, `uc?id=`, `thumbnail?id=`, …) into renderable
  image URLs (`https://lh3.googleusercontent.com/d/<ID>=w1000`) and leaves
  Supabase Storage and plain external URLs untouched.
- `src/components/Screenshot.tsx` — shared renderer used by the public game page
  **and** the admin previews; lazy-loads, keeps its aspect ratio and degrades to
  a tidy "Screenshot unavailable" tile (never a broken image icon).

A Google Drive image therefore only needs the file to be shared with
**"Anyone with the link"**. ROM/patch **download** links are never converted —
they stay exactly the Google Drive / MediaFire / hackdex URL the admin entered.

Run `npm run check:images` to verify the helpers against the live database and
fetch every stored screenshot for real.

---

## Motion system

All timing lives in one place so the site speaks with a single voice.

| Where | What |
| --- | --- |
| `src/lib/motion.ts` | `EASE`, `DUR`, `STEP`, `stagger()`, `SPRING`, `VIEWPORT`, and the `useMotionPrefs()` gate |
| `src/index.css` | `:root` custom properties (`--ease-*`, `--dur-*`, `--stagger*`, `--shell`) + keyframes |

Duration bands: **micro** 150–250ms · **component** 300–700ms · **section**
600–1200ms · **cinematic** 1000ms+.

Reusable pieces (all reduced-motion aware):

| Component | Role |
| --- | --- |
| `Atmosphere` | layered ambient light field (drift, HUD grid, sweep, vignette, grain) |
| `Parallax` | scroll-linked travel + optional pointer depth, nested so nothing reflows |
| `Reveal` | in-view entrance with patterns: `up` `down` `left` `right` `scale` `mask` `fade` |
| `SplitHeading` | masked word-by-word headline reveal (`sub` line as a second beat) |
| `SectionHeader` | one editorial chapter header (eyebrow, index, display title, lede, action) |
| `PageHero` | shared cinematic opening for every inner page |
| `FeaturedHack` | the "key art" moment — one hack, two depth planes |
| `ScreenshotGallery` + `Lightbox` | large stage, thumbnail rail, accessible full-screen view |
| `ProcessSteps`, `CtaBand`, `Marquee`, `Skeleton`, `RouteVeil` | story rail, closing beat, ticker, loading placeholders, route wipe |

Rules of the system: transform/opacity/clip-path only (never width/height/top/left),
ambient loops are pure CSS, and `prefers-reduced-motion` disables every non-essential
animation (including the CSS loops).

---

# React + TypeScript + Vite


This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Reviewed catalogue descriptions

The 53 remaining editorial reviews from November 23, 2026 are in
`src/data/catalogueDescriptions.ts`, with original text and research references.
Deploying this code publishes the new descriptions on catalogue cards, detail
pages, server-rendered HTML, search metadata, feeds and the admin editor. The
existing review checks remain unchanged. Emerald Azure is also corrected to
beta and The Shadow Realm to demo, matching their documented release progress.

`src/lib/catalogueContent.ts` applies each revision only when its ID, title and
original description still match. Subsequent description edits in the admin
panel take precedence. Images, screenshots, download/Drive URLs, features and
other catalogue fields are preserved. These revisions are versioned in Git;
deployment does not rewrite Supabase records. Saving a revised listing through
the normal admin editor persists its displayed content to Supabase.

Run `npm run check:content` for content and preservation tests. With public
Supabase environment variables configured, run
`npm run check:content -- --live` to audit the real catalogue without writing to
the database. `npm run audit:content` also includes the reviewed copy.

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
