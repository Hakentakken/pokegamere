import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import { initTheme } from "./lib/theme";
import { BrowserRouter } from "react-router-dom";
import LiveCatalogueProvider from "./components/LiveCatalogueProvider";
import { CheatsContext } from "./lib/cheats";
import type { Cheat } from "./lib/catalogueStatic";
import { PublishedRankingsContext, type TopListRecord } from "./lib/topLists";

// 🌙 Apply the saved theme before the first paint so a refresh never flashes
// the wrong palette. Dark is the default and the site's signature look.
initTheme();

const cheatsData = document.getElementById('pokesmith-cheats')?.textContent;
const initialCheats: Cheat[] | null = cheatsData ? JSON.parse(cheatsData) : null;
const rankingsData = document.getElementById('pokesmith-rankings')?.textContent;
const initialRankings: TopListRecord[] | null = rankingsData ? JSON.parse(rankingsData) : null;

const app = (
  <React.StrictMode>
    <BrowserRouter>
      <CheatsContext.Provider value={initialCheats}>
        <PublishedRankingsContext.Provider value={initialRankings}>
          <LiveCatalogueProvider><App /></LiveCatalogueProvider>
        </PublishedRankingsContext.Provider>
      </CheatsContext.Provider>
    </BrowserRouter>
  </React.StrictMode>
);
const root = document.getElementById('root')!;
if (root.hasChildNodes()) ReactDOM.hydrateRoot(root, app);
else ReactDOM.createRoot(root).render(app);
