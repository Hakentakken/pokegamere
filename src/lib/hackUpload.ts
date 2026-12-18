import type { SupabaseClient } from "@supabase/supabase-js";

const HACK_SAVE_TIMEOUT_MS = 20_000;

export async function saveHackListing(client: SupabaseClient, payload: Record<string, unknown>): Promise<string> {
  const { data, error } = await client.from("hacks")
    .insert(payload)
    .abortSignal(AbortSignal.timeout(HACK_SAVE_TIMEOUT_MS))
    .select("id")
    .maybeSingle();

  if (error) throw error;
  if (typeof data?.id !== "string" || !data.id) {
    throw new Error("Supabase did not confirm the created hack record.");
  }
  return data.id;
}
