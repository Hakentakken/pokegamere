import type { SupabaseClient } from "@supabase/supabase-js";

const HACK_SAVE_TIMEOUT_MS = 20_000;

export async function saveHackListing(
  client: SupabaseClient,
  payload: Record<string, unknown>,
): Promise<{ id: string; created_at: string }> {
  const { data, error } = await client.from("hacks")
    .insert(payload)
    .abortSignal(AbortSignal.timeout(HACK_SAVE_TIMEOUT_MS))
    .select("id,created_at")
    .maybeSingle();

  if (error) throw error;
  if (typeof data?.id !== "string" || !data.id) {
    throw new Error("Supabase did not confirm the created hack record.");
  }
  if (typeof data.created_at !== "string" || !data.created_at) {
    throw new Error("Supabase did not confirm the created hack timestamp.");
  }
  return { id: data.id, created_at: data.created_at };
}
