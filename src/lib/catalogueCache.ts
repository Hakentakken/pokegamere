import { supabase } from "./supabase";

/** Purges the shared Worker cache after a confirmed hack mutation. */
export async function invalidateWorkerCatalogue(hackId: string, slugs: string[] = []): Promise<boolean> {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    const token = data.session?.access_token;
    if (!token) throw new Error("The admin session is unavailable.");

    const response = await fetch("/api/cache/catalogue-invalidate", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      body: JSON.stringify({ hackId, slugs: [...new Set(slugs)].slice(0, 2) }),
    });
    if (!response.ok) throw new Error(`Worker cache invalidation returned HTTP ${response.status}.`);
    return true;
  } catch (error) {
    console.warn(
      "Global Worker cache invalidation failed; public cached content expires within fifteen minutes.",
      error instanceof Error ? error.message : "unknown error",
    );
    return false;
  }
}
