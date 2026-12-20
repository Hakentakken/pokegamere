type ImageBudgetState = {
  day: string;
  imageRequests: number;
};

const MAX_IMAGE_ORIGIN_REQUESTS_PER_DAY = 10_000;
const USAGE_KEY = 'daily-image-usage';
const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

/** Keeps the existing image-origin budget endpoint without rating RPCs. */
export class VoteGateway implements DurableObject {
  constructor(private readonly state: DurableObjectState, _env: unknown) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/image-budget' && request.method === 'POST') {
      return (await this.reserveImageRequest())
        ? new Response(null, { status: 204, headers: JSON_HEADERS })
        : this.dailyLimitResponse();
    }
    return json({ error: 'Not found.' }, 404);
  }

  private async reserveImageRequest(): Promise<boolean> {
    return this.state.storage.transaction(async (txn) => {
      const stored = await txn.get<ImageBudgetState>(USAGE_KEY);
      const today = new Date().toISOString().slice(0, 10);
      const data: ImageBudgetState = stored?.day === today
        ? stored
        : { day: today, imageRequests: 0 };
      if (data.imageRequests >= MAX_IMAGE_ORIGIN_REQUESTS_PER_DAY) {
        if (stored?.day !== today) await txn.put(USAGE_KEY, data);
        return false;
      }
      data.imageRequests += 1;
      await txn.put(USAGE_KEY, data);
      return true;
    });
  }

  private dailyLimitResponse(): Response {
    const now = new Date();
    const tomorrow = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    return json({ error: 'The daily image-origin request limit has been reached.' }, 429, {
      'Retry-After': String(Math.max(1, Math.ceil((tomorrow - now.getTime()) / 1000))),
    });
  }
}

function json(body: unknown, status: number, additionalHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...additionalHeaders } });
}
