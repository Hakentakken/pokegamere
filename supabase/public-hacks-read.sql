-- The public catalogue reads these columns directly from Supabase.
-- Keep patch_file private; RLS still applies to every granted column.
GRANT SELECT (
  id,
  created_at,
  title,
  author,
  description,
  base_game,
  platform,
  status,
  rating,
  cover_image,
  download_link,
  download_links,
  screenshots,
  features
) ON TABLE public.hacks TO anon;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'hacks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.hacks;
  END IF;
END
$$;
