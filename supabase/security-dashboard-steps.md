# Supabase dashboard security steps

The public table and view protections are applied by [`security-hardening.sql`](./security-hardening.sql). The `hacks` bucket now accepts JPEG, PNG, WebP, and AVIF files up to 5 MiB through the Storage API.

As of 2026-12-22, public sign-ups are disabled, email auto-confirm is disabled, and there is one non-anonymous Auth user. The four public tables have no `anon` grants and have admin-only RLS policies.

Two items remain for the Supabase dashboard. The linked database session cannot own or change the managed `storage.objects` table, and its database connection cannot verify or retire legacy API keys:

1. In **Storage → Policies** for `storage.objects`, remove the current policies that allow public object listing and any authenticated user to select, insert, or delete objects. Add policies for the `hacks` bucket that grant each operation only when the authenticated user's ID is `b7e46c33-d53d-40fb-bd86-5df51a7cc1a4`:
   - SELECT `USING`: `bucket_id = 'hacks' AND auth.uid() = 'b7e46c33-d53d-40fb-bd86-5df51a7cc1a4'::uuid`
   - INSERT `WITH CHECK`: the same expression
   - UPDATE `USING` and `WITH CHECK`: the same expression
   - DELETE `USING`: the same expression

The bucket stays public so its existing public image URLs continue working. Public downloads from a public bucket do not need an anonymous `storage.objects` SELECT policy; the policy controls listing and metadata access.

2. The legacy `service_role` key appeared in a Supabase CLI key-list response during the audit, so treat it as exposed. The Worker and local build use the project's publishable key, but this does not revoke the exposed legacy credential. If you have not already rotated it, confirm any external integrations have moved to a new secret key, deactivate the legacy key pair in **Project Settings → API Keys**, and revoke the legacy JWT signing key in **Authentication → JWT Keys**. Deactivating the legacy pair also disables the old anon key.

The read-only catalogue refresh workflow and its credential requirements are documented in [`catalogue-refresh-automation.md`](./catalogue-refresh-automation.md).
