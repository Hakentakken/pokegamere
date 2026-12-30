# Catalogue snapshot refresh automation

The catalogue is served from a bundled snapshot. The Worker does not make public Supabase table reads because `anon` intentionally has no table grants. This workflow exports the current catalogue through a read-only Supabase CLI query, runs the production checks, and deploys a new Worker version every six hours. It also supports a manual `workflow_dispatch` run after an admin edit.

The workflow never runs `npm run db:lockdown`; that command performs database DDL and is not part of routine refreshes. `npm run deploy:cloudflare:refresh` now does only the live export, build, checks, and deployment.

The export also includes hack content timestamps and published Top 5/10 route metadata. Apply `add-hack-content-dates.sql` once before deploying the exporter that selects `hacks.updated_at`. Its trigger advances that date only for changes to content fields, not ratings or unchanged saves. Historical edit times were not recorded; existing rows use `created_at` as their initial baseline. `test-hack-content-dates.sql` checks this behavior using temporary rows and rolls back all test work.

`/sitemap.xml` includes `/top-5-10` and reads the published list routes on each request, so publication, unpublication, deletion, and slug edits appear without rebuilding. The exported sitemap is retained as a fallback during database outages and refreshed by this workflow. Hack sitemap `lastmod` uses the content timestamp, never the export timestamp.

## Required repository secrets

In GitHub, open **Settings → Secrets and variables → Actions → Repository secrets** and add:

- `SUPABASE_ACCESS_TOKEN`: create a scoped Supabase personal access token limited to the `pokegamere` project with **Database: Read only**. The CLI export uses `--read-only`; it does not need database write, project settings, storage, auth, or API key permissions. Supabase recommends scoped tokens for CI jobs ([PAT documentation](https://supabase.com/docs/guides/platform/personal-access-tokens)).
- `CLOUDFLARE_API_TOKEN`: create a Cloudflare API token scoped to the PokeSmith account and `pokesmith.com` zone. Grant **Workers Scripts: Edit** (or Workers Editor) for the existing Worker, **Workers Routes: Write** for that zone, and **Zone: Read** for Wrangler's custom-domain lookup. Do not grant DNS write, billing, or account-wide administration permissions. Cloudflare documents the deployment permissions in its [Workers authorization guide](https://developers.cloudflare.com/workers/authorization/workers/).

Never put either token in the repository, workflow YAML, or chat. The Cloudflare account ID and Supabase project reference are identifiers, not credentials, and the workflow already contains them.

## Required repository variables

In **Settings > Secrets and variables > Actions > Variables**, add these public build settings:

- `VITE_SUPABASE_URL`: the project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: the project's publishable key.

These values are embedded in the browser bundle and are public by design. The refresh workflow validates that both exist before building so it cannot deploy a broken login or admin bundle.

## Enabling and running it

The workflow must be present on `main`, the default branch, and both secrets plus both variables must be configured before the first run. Scheduled workflows run only from the default branch. The manual **Run workflow** button is useful for publishing a newly added or edited hack immediately. A failed export or check stops before Cloudflare deployment, leaving the current site deployment in place.

This repository is public. GitHub automatically disables scheduled workflows after 60 days without repository activity, so check the Actions page and re-enable the schedule if GitHub pauses it ([GitHub schedule behavior](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)). The seven-day snapshot age guard remains active; if the credentials expire or every refresh fails for more than seven days, the Worker will return 503 for catalogue endpoints until a fresh snapshot is deployed.
