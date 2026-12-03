export type DownloadLinkOption = {
  name: string;
  url: string;
};

export function isHttpDownloadUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/** Reads the new JSON field and falls back to the legacy single URL. */
export function parseDownloadLinks(value: unknown, legacyUrl?: unknown): DownloadLinkOption[] {
  let entries: unknown = value;
  if (typeof entries === "string") {
    try {
      entries = JSON.parse(entries);
    } catch {
      entries = [];
    }
  }

  if (Array.isArray(entries)) {
    const links = entries
      .slice(0, 2)
      .flatMap((entry, index): DownloadLinkOption[] => {
        if (!entry || typeof entry !== "object") return [];
        const record = entry as Record<string, unknown>;
        const url = typeof record.url === "string" ? record.url.trim() : "";
        if (!url || !isHttpDownloadUrl(url)) return [];
        const name = typeof record.name === "string" ? record.name.trim() : "";
        return [{ name: name || `Download ${index + 1}`, url }];
      });
    if (links.length > 0) return links;
  }

  const url = typeof legacyUrl === "string" ? legacyUrl.trim() : "";
  return url && isHttpDownloadUrl(url) ? [{ name: "Download 1", url }] : [];
}
