import { useEffect, useState, type ReactNode } from "react";
import { CatalogueContext, type PublicHack } from "../lib/catalogue";
import type { HackCard } from "../lib/catalogueStatic";
import { catalogueStatic } from "../lib/catalogueStatic";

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

function publicCards(rows: HackCard[]): PublicHack[] {
  return rows.map((hack) => ({
    ...hack,
    download_link: "",
    download_links: [],
    screenshots: [],
    features: [],
    detail_loaded: false,
  }));
}

/** Hydrates once from Cloudflare and checks freshness when a visitor returns. */
export default function LiveCatalogueProvider({ children }: { children: ReactNode }) {
  const [catalogue, setCatalogue] = useState<PublicHack[] | null>(readEmbeddedCatalogue);

  useEffect(() => {
    let active = true;

    let refreshInFlight: Promise<void> | null = null;
    let refreshQueued = false;
    const refresh = () => {
      if (refreshInFlight) {
        refreshQueued = true;
        return refreshInFlight;
      }
      refreshInFlight = catalogueStatic.getCatalogue()
        .then((data) => { if (active) setCatalogue(publicCards(data.hacks)); })
        .catch((error: unknown) => { console.warn("Live hack catalogue refresh failed.", error); })
        .finally(() => {
          refreshInFlight = null;
          if (active && refreshQueued) {
            refreshQueued = false;
            void refresh();
          }
        });
      return refreshInFlight;
    };

    const invalidateAndRefresh = () => {
      void refresh();
    };
    const refreshOnReturn = () => {
      if (document.visibilityState === "visible" && catalogueStatic.isCatalogueStale()) void refresh();
    };

    void refresh();
    window.addEventListener("pokesmith:catalogue-invalidated", invalidateAndRefresh);
    window.addEventListener("focus", refreshOnReturn);
    document.addEventListener("visibilitychange", refreshOnReturn);

    return () => {
      active = false;
      window.removeEventListener("pokesmith:catalogue-invalidated", invalidateAndRefresh);
      window.removeEventListener("focus", refreshOnReturn);
      document.removeEventListener("visibilitychange", refreshOnReturn);
    };
  }, []);

  return <CatalogueContext.Provider value={catalogue}>{children}</CatalogueContext.Provider>;
}
