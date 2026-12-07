export const PLATFORM_GROUPS = [
  {
    key: "gba",
    label: "Game Boy Advance",
    shortLabel: "GBA",
    description: "Classic GBA foundations, reworked into new adventures.",
  },
  {
    key: "nds",
    label: "Nintendo DS",
    shortLabel: "NDS",
    description: "Fan projects built around Nintendo DS releases.",
  },
  {
    key: "pc",
    label: "PC & RPG Maker",
    shortLabel: "PC / RPGXP",
    description: "Standalone fan games and RPG Maker projects.",
  },
  {
    key: "other",
    label: "Other platforms",
    shortLabel: "Other",
    description: "More releases across systems and formats.",
  },
] as const;

export type PlatformGroupKey = (typeof PLATFORM_GROUPS)[number]["key"];
export type PlatformRecord = { platform?: string | null };
export type PlatformCount = { key: PlatformGroupKey; label: string; shortLabel: string; description: string; count: number };

export function platformGroupFor(value: string | null | undefined): PlatformGroupKey {
  const platform = (value || "").toLowerCase();
  if (/\bgba\b/.test(platform)) return "gba";
  if (/\bnds\b|nintendo\s*ds/.test(platform)) return "nds";
  if (/pc|windows|rpgxp|fangame|rpg maker|android|joiplay/.test(platform)) return "pc";
  return "other";
}

export function countPlatformGroups(rows: PlatformRecord[]): PlatformCount[] {
  const counts = new Map<PlatformGroupKey, number>();
  for (const row of rows) {
    const key = platformGroupFor(row.platform);
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  return PLATFORM_GROUPS.flatMap((group) => {
    const count = counts.get(group.key) || 0;
    return count ? [{ ...group, count }] : [];
  });
}
