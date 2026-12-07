const families = [
  { label: "Pokémon Emerald", pattern: /\bemerald\b/ },
  { label: "Pokémon FireRed", pattern: /\bfirered\b|\bfire red\b/ },
  { label: "Pokémon LeafGreen", pattern: /\bleafgreen\b|\bleaf green\b/ },
  { label: "Pokémon Ruby", pattern: /\bruby\b/ },
  { label: "Pokémon Sapphire", pattern: /\bsapphire\b/ },
  { label: "HeartGold / SoulSilver", pattern: /\bheartgold\b|\bheart gold\b|\bsoulsilver\b|\bsoul silver\b/ },
  { label: "Black 2 / White 2", pattern: /\bblack\s*2\b|\bwhite\s*2\b/ },
  { label: "Black / White", pattern: /\bblack\b(?!\s*2)|\bwhite\b(?!\s*2)/ },
  { label: "Platinum", pattern: /\bplatinum\b/ },
  { label: "Diamond / Pearl", pattern: /\bdiamond\b|\bpearl\b/ },
  { label: "Red / Blue / Yellow", pattern: /\bred\b|\bblue\b|\byellow\b/ },
] as const;

const normalize = (value: string) => value
  .normalize("NFD")
  .replace(/\p{M}/gu, "")
  .toLowerCase()
  .replace(/\s+/g, " ")
  .trim();

/** Collapse catalogue spelling/version variants into a small useful set of filters. */
export function baseGameFamily(value: string | null | undefined): string {
  const raw = (value || "").trim();
  const normalized = normalize(raw);
  if (!normalized) return "Other projects";

  if (/\bfangame\b|fan game|pokemon essentials/.test(normalized)) return "Standalone fan games";

  const matches = families.filter((family) => family.pattern.test(normalized));
  if (matches.length > 1) return "Multi-game projects";
  if (matches.length === 1) return matches[0].label;

  return raw.replace(/\s+/g, " ");
}

export function matchesBaseGameFamily(value: string | null | undefined, family: string): boolean {
  return baseGameFamily(value) === baseGameFamily(family);
}
