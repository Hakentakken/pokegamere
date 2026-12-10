-- Stores the named download destinations for each hack (admin panel supports
-- adding multiple buttons per hack; the exporter keeps up to 10 of them).
-- Run this migration before using the new download fields in the admin panel.
ALTER TABLE public.hacks
  ADD COLUMN IF NOT EXISTS download_links jsonb NOT NULL DEFAULT '[]'::jsonb;
