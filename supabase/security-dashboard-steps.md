# Supabase dashboard security steps

The public table and view protections are applied by [`security-hardening.sql`](./security-hardening.sql). The `hacks` bucket now accepts JPEG, PNG, WebP, and AVIF files up to 5 MiB through the Storage API.

Two project settings still require the Supabase dashboard because the linked database session cannot own or change the managed `storage.objects` table:

1. In **Authentication → Sign In / Providers**, turn off **Allow new users to sign up**. Keep email confirmation enabled. The project currently allows signups, although only the existing confirmed admin can access the public catalogue tables after the SQL migration.
2. In **Storage → Policies** for `storage.objects`, remove the current policies that allow public object listing and any authenticated user to select, insert, or delete objects. Add policies for the `hacks` bucket that grant each operation only when the authenticated user's ID is `b7e46c33-d53d-40fb-bd86-5df51a7cc1a4`:
   - SELECT `USING`: `bucket_id = 'hacks' AND auth.uid() = 'b7e46c33-d53d-40fb-bd86-5df51a7cc1a4'::uuid`
   - INSERT `WITH CHECK`: the same expression
   - UPDATE `USING` and `WITH CHECK`: the same expression
   - DELETE `USING`: the same expression

The bucket stays public so its existing public image URLs continue working. Public downloads from a public bucket do not need an anonymous `storage.objects` SELECT policy; the policy controls listing and metadata access.

The Worker and local build now prefer the project's publishable API key. The legacy `service_role` key appeared in a Supabase CLI key-list response during this audit, so treat it as exposed. After confirming any external integrations have moved to a new secret key, deactivate the legacy key pair in **Project Settings → API Keys** and revoke the legacy JWT signing key in **Authentication → JWT Keys**. Deactivating the legacy pair also disables the old anon key.
