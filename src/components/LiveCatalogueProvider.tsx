import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { CatalogueContext, type PublicHack } from "../lib/catalogue";
import type { HackCard } from "../lib/catalogueStatic";
import { catalogueStatic } from "../lib/catalogueStatic";

function readEmbeddedCatalogue(): PublicHack[] | null {
  if (typeof document === "undefined") return null;
  const element = document.getElementById("pokesmith-data");
  if (!element) return null;
  try {
    const value = JSON.parse(element.textContent || "null") as unknown;
    return Array.isArray(value) ? value as PublicHack[] : null;
  } catch {
    return null;
  }
}

function publicCards(rows: HackCard[], previous: PublicHack[] | null): PublicHack[] {
  const loadedDetails = new Map(
    (previous || []).filter((row) => row.detail_loaded === true).map((row) => [row.id, row]),
  );
  return rows.map((hack) => {
    const existing = loadedDetails.get(hack.id);
    if (existing) {
      return {
        ...existing,
        ...hack,
        description: existing.description || hack.description,
        detail_loaded: true,
      };
    }
    return {
      ...hack,
      download_link: "",
      download_links: [],
      screenshots: [],
      features: [],
      detail_loaded: false,
    };
  });
}

/** Hydrates once from Cloudflare and checks freshness when a visitor returns. */
export default function LiveCatalogueProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [catalogue, setCatalogue] = useState<PublicHack[] | null>(readEmbeddedCatalogue);
  const lastFreshAt = useRef(0);
  const needsCatalogue = pathname === "/" || /^\/hacks?(\/|$)/.test(pathname);

  useEffect(() => {
    const element = document.getElementById("pokesmith-data");
    if (element) element.remove();
  }, []);

  useEffect(() => {
    if (catalogue && !lastFreshAt.current) lastFreshAt.current = Date.now();
    let active = true;

    let refreshInFlight: Promise<void> | null = null;
    let refreshQueued = false;
    const refresh = () => {
      if (refreshInFlight) {
        refreshQueued = true;
        return refreshInFlight;
      }
      refreshInFlight = catalogueStatic.getCatalogue()
        .then((data) => {
          lastFreshAt.current = Date.now();
          if (active) setCatalogue((prev) => publicCards(data.hacks, prev));
        })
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
      if (needsCatalogue && document.visibilityState === "visible"
        && Date.now() - lastFreshAt.current >= 5 * 60 * 1000) void refresh();
    };

    if (needsCatalogue && !catalogue) void refresh();
    window.addEventListener("pokesmith:catalogue-invalidated", invalidateAndRefresh);
    window.addEventListener("focus", refreshOnReturn);
    document.addEventListener("visibilitychange", refreshOnReturn);

    return () => {
      active = false;
      window.removeEventListener("pokesmith:catalogue-invalidated", invalidateAndRefresh);
      window.removeEventListener("focus", refreshOnReturn);
      document.removeEventListener("visibilitychange", refreshOnReturn);
    };
  }, [catalogue, needsCatalogue, pathname]);

  return <CatalogueContext.Provider value={catalogue}>{children}</CatalogueContext.Provider>;
}
