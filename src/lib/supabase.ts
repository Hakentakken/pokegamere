import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

const supabaseFetch: typeof fetch = (input, init) => {
  const controller = new AbortController();
  const originalSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  const requestUrl = input instanceof Request ? input.url : String(input);
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const timeoutMs = requestUrl.includes("/auth/v1/")
    ? 15_000
    : requestUrl.includes("/storage/v1/")
      ? 30_000
      : requestUrl.includes("/rest/v1/") && method !== "GET" && method !== "HEAD"
        ? 15_000
        : 8_000;
  const forwardAbort = () => controller.abort(originalSignal?.reason);
  if (originalSignal?.aborted) forwardAbort();
  else originalSignal?.addEventListener("abort", forwardAbort, { once: true });

  const timeout = setTimeout(() => {
    controller.abort(new DOMException(`Supabase request timed out after ${timeoutMs / 1_000} seconds.`, "TimeoutError"));
  }, timeoutMs);

  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timeout);
    originalSignal?.removeEventListener("abort", forwardAbort);
  });
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: { fetch: supabaseFetch },
});
