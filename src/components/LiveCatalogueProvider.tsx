import type { ReactNode } from "react";
import { CatalogueContext, type PublicHack } from "../lib/catalogue";

function readEmbeddedCatalogue(): PublicHack[] | null {
  if (typeof document === "undefined") return null;
  const element = document.getElementById("pokesmith-data");
  if (!element) return null;
  try {
    return JSON.parse(element.textContent || "null") as PublicHack[] | null;
  } catch {
    return null;
  }
}

const embeddedCatalogue = readEmbeddedCatalogue();

/** Public pages use the static snapshot; runtime visitors never query Supabase. */
export default function LiveCatalogueProvider({ children }: { children: ReactNode }) {
  return <CatalogueContext.Provider value={embeddedCatalogue}>{children}</CatalogueContext.Provider>;
}
