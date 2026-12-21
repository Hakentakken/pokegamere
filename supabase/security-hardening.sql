-- Restrict catalogue mutations to the existing confirmed admin.
-- Run this as the Supabase database owner. The identity check aborts before
-- any changes if the expected admin account is missing or unconfirmed.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM auth.users
    WHERE id = 'b7e46c33-d53d-40fb-bd86-5df51a7cc1a4'::uuid
      AND email_confirmed_at IS NOT NULL
      AND COALESCE(is_anonymous, false) = false
  ) THEN
    RAISE EXCEPTION 'Expected confirmed PokeSmith admin account is not present; no security changes were applied.';
  END IF;
END
$$;

REVOKE ALL PRIVILEGES ON TABLE public.hacks, public.cheats, public.emulators, public.faqs
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.hacks, public.cheats, public.emulators, public.faqs
  TO authenticated;

DO $$
DECLARE
  table_name text;
  policy_row record;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['hacks', 'cheats', 'emulators', 'faqs'] LOOP
    FOR policy_row IN
      SELECT polname
      FROM pg_policy
      WHERE polrelid = format('public.%I', table_name)::regclass
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', policy_row.polname, table_name);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format(
      'CREATE POLICY pokesmith_admin_select ON public.%I FOR SELECT TO authenticated USING (auth.uid() = %L::uuid)',
      table_name, 'b7e46c33-d53d-40fb-bd86-5df51a7cc1a4'
    );
    EXECUTE format(
      'CREATE POLICY pokesmith_admin_insert ON public.%I FOR INSERT TO authenticated WITH CHECK (auth.uid() = %L::uuid)',
      table_name, 'b7e46c33-d53d-40fb-bd86-5df51a7cc1a4'
    );
    EXECUTE format(
      'CREATE POLICY pokesmith_admin_update ON public.%I FOR UPDATE TO authenticated USING (auth.uid() = %L::uuid) WITH CHECK (auth.uid() = %L::uuid)',
      table_name, 'b7e46c33-d53d-40fb-bd86-5df51a7cc1a4', 'b7e46c33-d53d-40fb-bd86-5df51a7cc1a4'
    );
    EXECUTE format(
      'CREATE POLICY pokesmith_admin_delete ON public.%I FOR DELETE TO authenticated USING (auth.uid() = %L::uuid)',
      table_name, 'b7e46c33-d53d-40fb-bd86-5df51a7cc1a4'
    );
  END LOOP;
END
$$;

REVOKE ALL PRIVILEGES ON TABLE public.hack_stats FROM PUBLIC, anon, authenticated;
ALTER VIEW public.hack_stats SET (security_invoker = true);

COMMIT;
