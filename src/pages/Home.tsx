import { useEffect, useMemo, useState } from "react";
import PageWrapper from "../components/PageWrapper";
import { useSeo } from "../lib/seo";
import Marquee from "../components/Marquee";
import Hero from "../components/home/Hero";
import CategoryBand, { type Category } from "../components/home/CategoryBand";
import PlatformBand from "../components/home/PlatformBand";
import FieldGuideBand from "../components/home/FieldGuideBand";
import LivingWorld from "../components/living-world/LivingWorld";
import PokeballDeck from "../components/PokeballDeck";
import PubFutureAd from "../components/PubFutureAd";
import LatestReleaseReveal from "../components/home/LatestReleaseReveal";
import { catalogueStatic } from "../lib/catalogueStatic";
import { normalizeImageUrl } from "../lib/imageUrl";
import type { CatalogueCardRow, HackRecord } from "../lib/catalogue";
import type { CatalogueData } from "../lib/catalogueStatic";
import { Link } from "react-router-dom";
import { catalogueCards, useCatalogue } from "../lib/catalogue";
import { countPlatformGroups, type PlatformCount } from "../lib/platforms";
import { baseGameFamily } from "../lib/baseGameFamilies";

type Stats = CatalogueData["counts"] | null;
type HomeData = { latestHacks: HackRecord[]; stats: Stats; categories: Category[]; platforms: PlatformCount[] };
const uploadTime = (value: string | null | undefined) => {
  const parsed = Date.parse(value || "");
  return Number.isFinite(parsed) ? parsed : 0;
};

function buildHomeData(rows: CatalogueCardRow[], stats: Stats = {
  ...import.meta.env.POKESMITH_CATALOGUE_COUNTS,
  hacks: rows.length,
}): HomeData {
  const categoryCounts = new Map<string, number>();
  for (const hack of rows) {
    const family = baseGameFamily(hack.base_game);
    categoryCounts.set(family, (categoryCounts.get(family) || 0) + 1);
  }

  const latestHacks = catalogueCards(rows)
    .sort((a, b) => uploadTime(b.createdAt) - uploadTime(a.createdAt) || a.title.localeCompare(b.title))
    .slice(0, 12);

  return {
    latestHacks,
    stats,
    categories: [...categoryCounts].map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    platforms: countPlatformGroups(rows),
  };
}

const TICKER = [
  "ROM Hacks",
  "Cheats",
  "Emulators",
  "Game guides",
  "Q&A",
  "GBA · NDS · Classic",
  "Fan-made adventures",
  "Fresh drops",
];

export default function Home() {
  const initial = useCatalogue();
  useSeo({
    title: "Pokémon ROM Hacks, Cheats & Emulators",
    description:
      "Discover fan-made Pokémon ROM hacks, cheats and emulators, compare screenshots, features and setup information.",
    canonicalPath: "/",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "PokéSmith",
      url: "https://www.pokesmith.com/",
    },
  });
  const [fetchedHomeData, setFetchedHomeData] = useState<HomeData | null>(null);
  const homeData = useMemo(() => initial ? buildHomeData(initial) : fetchedHomeData, [initial, fetchedHomeData]);
  const latestHacks = homeData?.latestHacks ?? [];
  const stats = homeData?.stats ?? null;
  const categories = homeData?.categories ?? [];
  const platforms = homeData?.platforms ?? [];
  const loading = homeData === null;

  useEffect(() => {
    if (initial) return;
    let active = true;
    void catalogueStatic.getCatalogue()
      .then((catalogue) => {
        if (active) {
          setFetchedHomeData(buildHomeData(catalogue.hacks, catalogue.counts));
        }
      })
      .catch((error: unknown) => {
        if (active) console.error(error);
      })
      .finally(() => {
        if (active) setFetchedHomeData((current) => current ?? buildHomeData([], null));
      });
    return () => { active = false; };
  }, [initial]);

  const covers = latestHacks
    .map((hack) => normalizeImageUrl(hack.coverImage))
    .filter(Boolean)
    .slice(0, 3);
  return (
    <PageWrapper>
      <div className="relative text-white">
        <div className="relative isolate overflow-hidden">
          {/* Lightweight landscape behind the hero; it never touches Supabase. */}
          <LivingWorld />
          <div className="relative z-10">
            <Hero covers={covers} stats={stats} />
          </div>
        </div>

        {/* ⚡ ENERGY TICKER */}
        <div className="border-y border-white/10 bg-ink-900/60 py-3">
          <Marquee items={TICKER} label="PokéSmith — ROM hacks, cheats, emulators and game guides" />
        </div>

        <LatestReleaseReveal
          key={latestHacks[0]?.id ?? "latest-release"}
          hack={latestHacks[0] ?? null}
          loading={loading}
        />

        <PokeballDeck
          hacks={latestHacks}
          loading={loading}
          shuffleKey={latestHacks.map((hack) => hack.id).join("|")}
          eyebrow="01 — fresh drops · from the collection"
          title="Pick a card. Catch a new story."
          description="Every card opens a new fan-made adventure. Roll the ball, deal another, and see where the next journey takes you."
        />

        <PubFutureAd
          unit="6b265bfb9f1f19003d92b8aa"
          id="pf-26244-1"
          slotClassName="min-h-[250px] w-[300px] max-w-full"
          className="border-t border-white/10"
        />

        <PlatformBand platforms={platforms} loading={loading} />
        <CategoryBand categories={categories.slice(0, 6)} loading={loading} />
        <FieldGuideBand />

        {/* Closing invitation */}
        <section className="border-t border-white/10 py-24">
          <div className="shell text-center">
            <div className="max-w-2xl mx-auto">
              <p className="eyebrow mb-4">Ready to play?</p>
              <h2 className="type-display font-display font-bold text-white mb-6">Start your next adventure today</h2>
              <p className="type-lede text-neutral-400 mb-10 max-w-lg mx-auto">
                Browse the full library of fan-made adventures, find cheat codes, or get an emulator to get started.
              </p>
              <div className="flex flex-col gap-4 sm:flex-row sm:justify-center">
                <Link to="/hacks" className="btn-hero group">
                  Browse Fan Games
                  <svg width="15" height="15" viewBox="0 0 14 14" fill="none" aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">
                    <path d="M2 7h10M8.5 3.5 12 7l-3.5 3.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Link>
                <Link to="/emulators" className="btn-hero-ghost">
                  Get an emulator
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </PageWrapper>
  );
}
