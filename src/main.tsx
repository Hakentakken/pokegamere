import React, { useEffect, useState, type ReactNode } from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import { initTheme } from "./lib/theme";
import { BrowserRouter } from "react-router-dom";
import { CatalogueContext, type PublicHack } from "./lib/catalogue";
import { CATALOGUE_CHANGED_EVENT, getLiveHackCatalogue } from "./lib/liveCatalogue";

// 🌙 Apply the saved theme before the first paint so a refresh never flashes
// the wrong palette. Dark is the default and the site's signature look.
initTheme();

const initial = document.getElementById('pokesmith-data');
const catalogue: PublicHack[] | null = initial ? JSON.parse(initial.textContent || 'null') : null;

function LiveCatalogueProvider({ children }: { children: ReactNode }) {
  const [rows, setRows] = useState<PublicHack[] | null>(catalogue);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const liveRows = await getLiveHackCatalogue();
        if (active) setRows(liveRows);
      } catch (error) {
        // Keep the server-rendered/static catalogue usable if Supabase is down.
        console.error("Could not refresh the live hacks catalogue; using the saved snapshot.", error);
      }
    };

    const handleCatalogueChange = () => { void refresh(); };
    void refresh();
    window.addEventListener(CATALOGUE_CHANGED_EVENT, handleCatalogueChange);
    return () => {
      active = false;
      window.removeEventListener(CATALOGUE_CHANGED_EVENT, handleCatalogueChange);
    };
  }, []);

  return <CatalogueContext.Provider value={rows}>{children}</CatalogueContext.Provider>;
}

const app = (
  <React.StrictMode>
    <LiveCatalogueProvider>
      <BrowserRouter><App /></BrowserRouter>
    </LiveCatalogueProvider>
  </React.StrictMode>
);
const root = document.getElementById('root')!;
if (root.hasChildNodes()) ReactDOM.hydrateRoot(root, app);
else ReactDOM.createRoot(root).render(app);
