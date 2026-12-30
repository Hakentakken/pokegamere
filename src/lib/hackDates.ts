/** Site entry dates, not game release dates. Never substitute the build time. */
export function hackDates(hack: { created_at?: string; updated_at?: string }) {
  const iso = (value?: string) => value && Number.isFinite(Date.parse(value))
    ? new Date(value).toISOString() : undefined;
  const added = iso(hack.created_at);
  return { added, updated: iso(hack.updated_at) || added };
}

export function formatHackDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
}
