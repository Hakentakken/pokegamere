import { lazy, Suspense } from "react";
import { Routes, Route, useLocation } from "react-router-dom";

import PokemonRoamers from "./components/PokemonRoamers";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import BackToTop from "./components/BackToTop";
import ScrollToTop from "./components/ScrollToTop";
import PubFutureAd from "./components/PubFutureAd";
const Login = lazy(() => import("./pages/Login"));
import About from "./pages/About";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";
import Contact from "./pages/Contact";
import Home from "./pages/Home";
import Hacks from "./pages/Hacks";
import HackDetail from "./pages/HackDetail";
import Cheats from "./pages/Cheats";
import Emulators from "./pages/Emulators";
import QA from "./pages/QA";
import NotFound from "./pages/NotFound";
const Admin = lazy(() => import("./pages/Admin"));
import Editorial from "./pages/Editorial";
import Guides from "./pages/Guides";
import TopLists from "./pages/TopLists";
import TopListDetail from "./pages/TopListDetail";

export default function App() {
  const { pathname } = useLocation();
  const showSiteAd = !/^\/(admin|login)(\/|$)/.test(pathname);
  return (
      <div className="relative isolate min-h-screen bg-ink-950 text-neutral-200">
        <PokemonRoamers />
        <div className="relative z-[1] flex min-h-screen flex-col">
        <ScrollToTop />
        <Navbar />

        {showSiteAd && (
          <PubFutureAd
            unit="6b27a6e09f1f19003d98f225"
            id="pf-26247-1"
            slotClassName="min-h-[100px] w-full max-w-[970px]"
            className="border-b border-white/10"
          />
        )}

        <div className={showSiteAd
          ? "mx-auto grid w-full min-w-0 flex-1 grid-cols-1 gap-6 min-[1440px]:grid-cols-[300px_minmax(0,1fr)_300px] min-[1440px]:gap-6 min-[1440px]:px-6"
          : "mx-auto flex w-full min-w-0 flex-1 flex-col"}>
          <main id="main-content" className="relative min-w-0 flex-1 min-[1440px]:col-start-2 min-[1440px]:row-start-1">
            <Suspense fallback={<p className="shell py-24">Loading...</p>}>
              <Routes>
                <Route path="/about" element={<About />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/editorial" element={<Editorial />} />
                <Route path="/guides" element={<Guides />} />
                <Route path="/login" element={<Login />} />
                <Route path="/" element={<Home />} />
                <Route path="/hacks" element={<Hacks />} />
                <Route path="/top-5-10" element={<TopLists />} />
                <Route path="/top-5-10/:slug" element={<TopListDetail key={pathname} />} />
                {/* Canonical hack detail URL: readable slug, resolved to the DB id at runtime. */}
                <Route path="/hacks/:slug" element={<HackDetail key={pathname} />} />
                {/* Legacy UUID URLs — still work, and redirect to the canonical slug. */}
                <Route path="/hack/:id" element={<HackDetail key={pathname} />} />
                <Route path="/cheats" element={<Cheats />} />
                <Route path="/emulators" element={<Emulators />} />
                {/* No public patcher route. Its source is retained for future use. */}
                <Route path="/qa" element={<QA />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </main>

          {showSiteAd && (
            <PubFutureAd
              unit="6b27a7789f1f19003d98fbd8"
              id="pf-26248-2"
              slotClassName="min-h-[600px] w-[300px] max-w-full"
              className="hidden min-[1440px]:col-start-1 min-[1440px]:row-start-1 min-[1440px]:mt-12 min-[1440px]:sticky min-[1440px]:top-28 min-[1440px]:h-fit min-[1440px]:px-0 min-[1440px]:flex border-0 py-4"
            />
          )}
          {showSiteAd && (
            <PubFutureAd
              unit="6b265bfb9f1f19003d92b8aa"
              id="pf-26244-2"
              slotClassName="min-h-[250px] w-[300px] max-w-full"
              className="hidden min-[1440px]:col-start-3 min-[1440px]:row-start-1 min-[1440px]:mt-12 min-[1440px]:sticky min-[1440px]:top-28 min-[1440px]:h-fit min-[1440px]:px-0 min-[1440px]:flex border-0 py-4"
            />
          )}
        </div>

        {showSiteAd && (
          <PubFutureAd
            unit="6b27a7789f1f19003d98fbd8"
            id="pf-26248-1"
            slotClassName="min-h-[600px] w-[300px] max-w-full"
            className="min-[1440px]:hidden border-t border-white/10"
          />
        )}

        <Footer />
        <BackToTop />
        </div>
      </div>
  );
}
