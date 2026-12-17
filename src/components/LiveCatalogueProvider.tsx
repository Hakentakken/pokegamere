import { useEffect, useState, type ReactNode } from "react";
import { CatalogueContext, type PublicHack } from "../lib/catalogue";
import type { HackCard } from "../lib/catalogueStatic";
import { catalogueStatic } from "../lib/catalogueStatic";
import { supabase } from "../lib/supabase";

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

/** Hydrates from the live catalogue and refreshes when hacks change in Supabase. */
export default function LiveCatalogueProvider({ children }: { children: ReactNode }) {
  const [catalogue, setCatalogue] = useState<PublicHack[] | null>(readEmbeddedCatalogue);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      try {
        const data = await catalogueStatic.getCatalogue();
        if (active) setCatalogue(publicCards(data.hacks));
      } catch (error) {
        console.warn("Live hack catalogue refresh failed.", error);
      }
    };

    const invalidateAndRefresh = () => {
      void refresh();
    };
    const refreshOnFocus = () => {
      if (document.visibilityState === "visible") catalogueStatic.invalidate();
    };

    void refresh();
    const safetyRefresh = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      catalogueStatic.invalidate(false);
      void refresh();
    }, 30000);
    window.addEventListener("pokesmith:catalogue-invalidated", invalidateAndRefresh);
    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshOnFocus);

    const channel = supabase
      .channel("public-hacks-catalogue")
      .on("postgres_changes", { event: "*", schema: "public", table: "hacks" }, () => {
        catalogueStatic.invalidate();
      })
      .subscribe();

    return () => {
      active = false;
      window.clearInterval(safetyRefresh);
      window.removeEventListener("pokesmith:catalogue-invalidated", invalidateAndRefresh);
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshOnFocus);
      void supabase.removeChannel(channel);
    };
  }, []);

  return <CatalogueContext.Provider value={catalogue}>{children}</CatalogueContext.Provider>;
}
