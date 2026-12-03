import { useEffect, useState } from "react";
import PageWrapper from "../components/PageWrapper";
import { useSeo } from "../lib/seo";
import Marquee from "../components/Marquee";
import CtaBand from "../components/CtaBand";
import Hero from "../components/home/Hero";
import FeaturedBand from "../components/home/FeaturedBand";
import CategoryBand, { type Category } from "../components/home/CategoryBand";
import ProcessBand from "../components/home/ProcessBand";
import StudioBand from "../components/home/StudioBand";
import FieldGuideBand from "../components/home/FieldGuideBand";
import { catalogueStatic } from "../lib/catalogueStatic";
import { normalizeImageUrl } from "../lib/imageUrl";
import type { HackRecord } from "../components/FeaturedHack";

import { useCatalogue, catalogueCards } from "../lib/catalogue";

type Stats = { hacks: number; cheats: number; emulators: number } | null;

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

/**
 * Home — the full arc: arrival → discovery → categories → how it works →
 * studio → call to action.
 *
 * The existing `hacks` query is unchanged. Two extra read-only queries add the
 * category breakdown and the live counts; both are optional, and the page
 * simply omits those bands if they fail.
 */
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
  const [latestHacks, setLatestHacks] = useState<HackRecord[]>(() => initial ? catalogueCards(initial).sort((a,b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0,4) : []);
  const [categories, setCategories] = useState<Category[]>([]);
  const [stats, setStats] = useState<Stats>(null);
  const [loading, setLoading] = useState(!initial);

  const fetchLatest = async () => {
    try {
      const cards = await catalogueStatic.getHackCards();
      const formatted: HackRecord[] = cards
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        .slice(0, 4)
        .map((hack) => ({
          id: String(hack.id),
          title: hack.title,
          author: hack.author,
          rating: hack.rating || 0,
          baseGame: hack.base_game || "",
          platform: hack.platform || "",
          status: hack.status || "",
          coverImage: hack.cover_image || "",
          description: "",
        }));

      setLatestHacks(formatted);
      setLoading(false);

      // Optional enrichment — never blocks or breaks the page above.
      void loadCategories();
      void loadStats();
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!initial) void fetchLatest();
    else { void loadCategories(); void loadStats(); }
  }, []);

  /** Base games that actually exist in the catalogue, with counts. */
  const loadCategories = async () => {
    try {
      const categoryCounts = await catalogueStatic.getCategoryCounts();
      setCategories(
        Object.entries(categoryCounts)
          .slice(0, 6)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      );
    } catch (err) {
      console.error(err);
    }
  };

  /** Row counts for the hero's stat strip. */
  const loadStats = async () => {
    try {
      const counts = await catalogueStatic.getCounts();
      setStats({
        hacks: counts.hacks,
        cheats: counts.cheats,
        emulators: counts.emulators,
      });
    } catch (err) {
      console.error(err);
    }
  };

  const covers = latestHacks
    .map((hack) => normalizeImageUrl(hack.coverImage))
    .filter(Boolean)
    .slice(0, 3);

  return (
    <PageWrapper>
      <div className="bg-ink-950 text-white">
        <Hero covers={covers} stats={stats} />

        {/* ⚡ ENERGY TICKER */}
        <div className="border-y border-white/10 bg-ink-900/60 py-3">
          <Marquee items={TICKER} label="PokéSmith — ROM hacks, cheats, emulators and game guides" />
        </div>

        <FeaturedBand hacks={latestHacks} loading={loading} />
        <FieldGuideBand />
        <CategoryBand categories={categories} loading={loading} />
        <ProcessBand />
        <StudioBand />

        <CtaBand
          primary={{ label: "Browse ROM Hacks", to: "/hacks" }}
          secondary={{ label: "Read the Q&A", to: "/qa" }}
        />
      </div>
    </PageWrapper>
  );
}
