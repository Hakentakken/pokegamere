import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import { initTheme } from "./lib/theme";
import { BrowserRouter } from "react-router-dom";
import LiveCatalogueProvider from "./components/LiveCatalogueProvider";
import HackStatsProvider from "./components/HackStatsProvider";

// 🌙 Apply the saved theme before the first paint so a refresh never flashes
// the wrong palette. Dark is the default and the site's signature look.
initTheme();

const app = (
  <React.StrictMode>
    <BrowserRouter>
      <LiveCatalogueProvider><HackStatsProvider><App /></HackStatsProvider></LiveCatalogueProvider>
    </BrowserRouter>
  </React.StrictMode>
);
const root = document.getElementById('root')!;
if (root.hasChildNodes()) ReactDOM.hydrateRoot(root, app);
else ReactDOM.createRoot(root).render(app);
