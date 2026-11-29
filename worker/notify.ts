import type { CatalogueConfig } from '../server/catalogue.js';
import { FEED_URL, publishDiscovery } from '../server/discovery.js';

export type PublishingEnv = {
  ADMIN_EMAIL?: string;
  CLOUDFLARE_DEPLOY_HOOK?: string;
};

const json = (body: object, status: number) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store' },
});

async function queueRefresh(hook: string | undefined, fetchImpl: typeof fetch) {
  if (!hook) return 'not_configured' as const;
  // The URL is a credential. Only the server binding can supply it; never take
  // a target from the request, forward user credentials, log it or follow redirects.
  const url = new URL(hook);
  if (url.origin !== 'https://api.cloudflare.com' || url.username || url.password
    || url.search || url.hash || !/^\/client\/v4\/workers\/builds\/deploy_hooks\/[a-zA-Z0-9-]+$/.test(url.pathname)) {
    throw new Error('Invalid deployment configuration');
  }
  const response = await fetchImpl(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Refresh was not accepted');
  const body = await response.json() as { success?: boolean; result?: { build_uuid?: string } };
  if (!body.success || !body.result?.build_uuid) throw new Error('Refresh was not accepted');
  return 'queued' as const;
}

export async function notifyPublication(request: Request, config: CatalogueConfig, env: PublishingEnv, fetchImpl = fetch) {
  if (request.method !== 'POST') return new Response(null, {
    status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store' },
  });
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'Please sign in again.' }, 401);
  if (!config.origin || !config.key || (env.CLOUDFLARE_DEPLOY_HOOK && !env.ADMIN_EMAIL)) {
    return json({ error: 'Publishing notifications are unavailable.' }, 503);
  }
  try {
    const auth = await fetchImpl(new URL('/auth/v1/user', config.origin), {
      headers: { apikey: config.key, Authorization: authorization }, signal: AbortSignal.timeout(10000),
    });
    if ([401, 403].includes(auth.status)) return json({ error: 'Please sign in again.' }, 401);
    if (!auth.ok) return json({ error: 'Could not verify your session.' }, 503);
    const user = await auth.json() as { id?: string; is_anonymous?: boolean; email?: string; email_confirmed_at?: string };
    if (!user.id || user.is_anonymous) return json({ error: 'Please sign in again.' }, 401);
    if (env.ADMIN_EMAIL && (!user.email_confirmed_at
      || user.email?.toLowerCase() !== env.ADMIN_EMAIL.trim().toLowerCase())) {
      return json({ error: 'Only the site administrator can refresh the site.' }, 403);
    }
    // Discovery outages must not prevent a rebuild, and neither operation can
    // undo the game already saved in Supabase. No automatic retry loop consumes builds.
    const [discovery, refresh] = await Promise.allSettled([
      publishDiscovery(fetchImpl), queueRefresh(env.CLOUDFLARE_DEPLOY_HOOK, fetchImpl),
    ]);
    const notified = discovery.status === 'fulfilled';
    const refreshStatus = refresh.status === 'fulfilled' ? refresh.value : 'failed';
    return json({ notified, refresh: refreshStatus, feedUrl: FEED_URL },
      notified || refreshStatus === 'queued' ? 202 : 502);
  } catch {
    return json({ error: 'Notification failed. The game remains saved.' }, 502);
  }
}
