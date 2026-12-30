import { Link, useParams, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { catalogueStatic } from "../lib/catalogueStatic";
import { withReviewedContent } from "../lib/catalogueContent";
import PageWrapper from "../components/PageWrapper";
import HackCard from "../components/HackCard";
import DownloadLink from "../components/DownloadLink";
import Loader from "../components/Loader";
import SectionHeader from "../components/SectionHeader";
import DetailHero from "../components/hack/DetailHero";
import ScreenshotGallery from "../components/ScreenshotGallery";
import DownloadBand from "../components/hack/DownloadBand";
import PubFutureAd from "../components/PubFutureAd";
import { parseImageList, parseTextList } from "../lib/imageList";
import { useCatalogue, catalogueIndex, type PublicHack } from "../lib/catalogue";
import { findIdBySlug } from "../lib/slug";
import { useSeo } from "../lib/seo";
import { gameMetadata } from "../lib/gameMetadata";
import { hackDates, formatHackDate } from "../lib/hackDates";
import { parseDownloadLinks } from "../lib/downloadLinks";
// unlockOnDownload removed;

const HOW_TO_PLAY = ["Check the required base game and revision in the release notes", "Use your own lawfully obtained base-game file", "Follow the creator instructions for the patch format", "Back up your save and use a compatible emulator"];
const FAN_GAME_STEPS = ["Check the supported operating system and release notes", "Use the creator's installation instructions for this version", "Keep the supplied game files together when extracting an archive", "Back up your saves before installing an update"];

function cardAsPublicHack(card: Awaited<ReturnType<typeof catalogueStatic.getHackCards>>[number]): PublicHack {
  return {
    ...card,
    description: card.description || "",
    download_link: "",
    screenshots: [],
    features: [],
  };
}

export default function HackDetail() {
  // `/hacks/:slug` supplies `slug`; legacy `/hack/:id` supplies `id` (a UUID).
  const { slug, id } = useParams();
  const navigate = useNavigate();
  const catalogue = useCatalogue();
  const initialIndex = useMemo(() => catalogue ? catalogueIndex(catalogue) : null, [catalogue]);
  const initialId = useMemo(() => {
    if (!catalogue || !initialIndex) return null;
    if (id && catalogue.some((row) => row.id === id)) return id;
    return findIdBySlug(initialIndex, catalogue, slug || id);
  }, [catalogue, id, initialIndex, slug]);
  const initialRow = catalogue?.find(row => row.id === initialId);
  const initialHasDetail = initialRow?.detail_loaded === true;
  const initialHack = useMemo(
    () => initialRow && initialHasDetail ? withReviewedContent(initialRow) : null,
    [initialHasDetail, initialRow],
  );
  const [hack, setHack] = useState<PublicHack | null>(initialHack);
  const [showMore, setShowMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [canonicalSlug, setCanonicalSlug] = useState<string | null>(initialId ? initialIndex?.get(initialId) || null : null);
  const [related, setRelated] = useState<PublicHack[]>(() => catalogue?.filter(row => row.id !== initialId && row.base_game === initialHack?.base_game).slice(0, 3).map(withReviewedContent) || []);
  const [loading, setLoading] = useState(!initialHack);

  const requestId = useRef(0);

  useEffect(() => {
    let active = true;
    const request = ++requestId.current;
    const loadHack = async () => {
      setLoadError(false);
      if (initialHack && initialIndex) {
        const canonical = initialIndex.get(initialHack.id);
        setHack(initialHack);
        setCanonicalSlug(canonical || null);
        setRelated(catalogue?.filter(row => row.id !== initialHack.id && row.base_game === initialHack.base_game).slice(0, 3).map(withReviewedContent) || []);
        setLoading(false);
        if (canonical && slug !== canonical) navigate(`/hacks/${canonical}`, { replace: true });
        return;
      }

      setLoading(true);
      setHack(null);
      setCanonicalSlug(null);
      try {
        // Resolve the slug and card from one catalogue response. The embedded
        // SSR catalogue can be a different snapshot from a refresh already in
        // flight in LiveCatalogueProvider; mixing the two can resolve an ID
        // that is absent from `cards` and incorrectly show "Hack not found".
        let cards = catalogue || (await catalogueStatic.getHackCards()).map(cardAsPublicHack);
        let index = catalogueIndex(cards);
        const param = slug || id;
        let recordId = id && cards.some((row) => row.id === id)
          ? id
          : findIdBySlug(index, cards, param);
        let card = recordId ? cards.find((row) => row.id === recordId) : undefined;
        if ((!recordId || !card) && catalogue) {
          cards = (await catalogueStatic.getHackCards()).map(cardAsPublicHack);
          index = catalogueIndex(cards);
          recordId = id && cards.some((row) => row.id === id)
            ? id
            : findIdBySlug(index, cards, param);
          card = recordId ? cards.find((row) => row.id === recordId) : undefined;
        }
        if (!recordId || !card) return;

        const canonical = index.get(recordId) || null;
        const relatedRows = cards.filter((other) => other.id !== recordId && other.base_game === card.base_game).slice(0, 3);
        const applyDetail = (detail: Awaited<ReturnType<typeof catalogueStatic.getHackDetail>>) => {
          if (!detail || !active || request !== requestId.current) return;
          const row = withReviewedContent({ ...card, ...detail, detail_loaded: true } as PublicHack);
          setHack(row);
          setCanonicalSlug(canonical);
          setRelated(relatedRows.map(withReviewedContent));
          setLoading(false);
          if (canonical && slug !== canonical) navigate(`/hacks/${canonical}`, { replace: true });
        };

        const detail = await catalogueStatic.getHackDetail(recordId).catch(() => null);
        if (!active || request !== requestId.current) return;
        if (detail) applyDetail(detail);
        else setLoadError(true);
      } catch (error) {
        if (active && request === requestId.current) setLoadError(true);
        console.error(error);
      } finally {
        if (active && request === requestId.current) setLoading(false);
      }
    };
    void loadHack();
    return () => { active = false; };
  }, [catalogue, id, initialHack, initialIndex, navigate, slug]);

  // SEO — accurate values only: the record's own title/description, and the
  // canonical slug URL. A missing record is noindexed, never described.
  useSeo(hack ? gameMetadata(hack, canonicalSlug) : {
    title: loading
        ? "Loading…"
        : loadError ? "Temporarily unavailable" : "Hack not found",
    canonicalPath: canonicalSlug ? `/hacks/${canonicalSlug}` : undefined,
    robots: loading || loadError ? "index, follow" : "noindex, follow",
  });

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-32">
        <Loader />
        <p className="font-mono text-[11px] tracking-[0.3em] text-neutral-500 uppercase">
          Loading hack…
        </p>
      </div>
    );
  }

  if (!hack) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-32 text-center">
        <span className="text-4xl" aria-hidden="true">
          🕹️
        </span>
        <p className="font-display text-xl font-bold text-white">{loadError ? "Unable to load this game right now" : "Hack not found"}</p>
        <Link to="/hacks" className="btn-ghost">
          Browse other hacks
        </Link>
      </div>
    );
  }

  // 🔥 ARRAY PARSERS — shared codec that understands every legacy encoding
  // stored in `hacks.screenshots` / `hacks.features` (see src/lib/imageList.ts)
  const screenshots = parseImageList(hack.screenshots);
  const features = parseTextList(hack.features);
  const downloadLinks = parseDownloadLinks(hack.download_links, hack.download_link);
  const dates = hackDates(hack);

  return (
    <PageWrapper animateEntrance={false}>
      <DetailHero hack={hack} />
      <dl className="shell flex flex-wrap gap-x-8 gap-y-2 pb-8 text-sm text-neutral-400">
        <div className="flex gap-2"><dt>Added</dt><dd>{dates.added ? <time dateTime={dates.added}>{formatHackDate(dates.added)}</time> : 'Not recorded'}</dd></div>
        <div className="flex gap-2"><dt>Last updated</dt><dd>{dates.updated ? <time dateTime={dates.updated}>{formatHackDate(dates.updated)}</time> : 'Not recorded'}</dd></div>
      </dl>

      {/* SCREENSHOTS */}
      <section id="screenshots" className="scroll-mt-24 relative border-t border-white/10">
        <div className="shell band-tight">
          <SectionHeader
            eyebrow="In motion"
            title="Screenshots"
            lede={
              screenshots.length > 1
                ? "Select any shot to open it full screen — arrow keys work once it is open."
                : undefined
            }
          />
          <div className="mt-10">
            {screenshots.length > 0 ? (
              <ScreenshotGallery images={screenshots} title={hack.title} />
            ) : (
              <p className="text-neutral-500">No screenshots available.</p>
            )}
          </div>
        </div>
      </section>

      {/* DESCRIPTION + FEATURES */}
      <section id="overview" className="shell band-tight scroll-mt-24">
        <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:gap-16">
          <div>
            <SectionHeader eyebrow="The story" title="About this hack" />
            <div className="relative mt-6">
              <p
                className={`type-lede whitespace-pre-line transition-opacity duration-300 ${
                  showMore ? "max-h-auto opacity-100" : "line-clamp-4 max-h-[128px] opacity-90"
                }`}
              >
                {hack.description || "No description available."}
              </p>
              {hack.description && hack.description.length > 200 && (
                <button
                  onClick={() => setShowMore(!showMore)}
                  className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-brand-400 transition-colors duration-300 hover:text-brand-300"
                >
                  {showMore ? "Read less ↑" : "Read more →"}
                  <span
                    aria-hidden="true"
                    className={`transition-transform duration-300 ${
                      showMore ? "rotate-180" : ""
                    }`}
                  >
                    →
                  </span>
                </button>
              )}
            </div>
          </div>

          <div>
            <SectionHeader eyebrow="What's inside" title="Features" />
            {features.length > 0 ? (
              <ul className="mt-6 space-y-3">
                {features.map((feature, i) => (
                  <li key={i} className="flex gap-3 text-neutral-300">
                    <span className="mt-0.5 text-brand-400" aria-hidden="true">▸</span>
                    <span className="leading-relaxed">{feature}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-6 text-neutral-500">No feature list provided.</p>
            )}
          </div>
        </div>
      </section>

      {/* Medium rectangle between the overview and download instructions. */}
      <PubFutureAd
        unit="6b265bfb9f1f19003d92b8aa"
        id="pf-26244-1"
        slotClassName="min-h-[250px] w-[300px] max-w-full"
        className="border-t border-white/10"
      />

      {/* HOW TO PLAY + DOWNLOAD */}
      <DownloadBand
        hack={hack}
        steps={/fangame|fan game|windows|rpg maker|pc/i.test(hack.platform || '') ? FAN_GAME_STEPS : HOW_TO_PLAY}
      />

      {/* RELATED */}
      <section className="relative border-t border-white/10">
        <div className="shell band-tight">
          <SectionHeader
            eyebrow="Keep exploring"
            title="Related hacks"
            action={
              <Link
                to="/hacks"
                className="link-underline text-sm font-medium text-neutral-400 transition-colors duration-300 hover:text-white"
              >
                All hacks →
              </Link>
            }
          />
          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((h, i) => (
              <HackCard
                key={h.id}
                slug={initialIndex?.get(h.id)}
                id={String(h.id)}
                title={h.title}
                author={h.author}
                rating={h.rating}
                baseGame={h.base_game}
                platform={h.platform}
                status={h.status}
                coverImage={h.cover_image}
                description={h.description}
                index={i}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Sticky mobile download bar */}
      <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-white/10 bg-ink-950/95 backdrop-blur-xl md:hidden">
        <div className="shell flex flex-col gap-2 px-6 py-3">
          <span className="type-overline text-neutral-500">Ready to play?</span>
          <div className="flex max-h-[35vh] min-w-0 flex-wrap gap-2 overflow-y-auto">
            {downloadLinks.length > 0 ? (
              downloadLinks.map((link, index) => (
                <DownloadLink
                  key={`${link.url}-${index}`}
                  href={link.url}
                  target="_blank"
                  className="btn-hero min-h-[48px] min-w-0 flex-[1_1_8rem] px-4 py-2.5 text-center text-sm [overflow-wrap:anywhere]"
                  aria-label={`${link.name} for ${hack.title}`}
                >
                  {link.name} ↗
                </DownloadLink>
              ))
            ) : (
              <Link to="/emulators" className="btn-hero-ghost flex-1 text-center text-sm px-4 py-2.5 text-base min-h-[48px]">
                Get emulator
              </Link>
            )}
          </div>
        </div>
      </div>
    </PageWrapper>
  );
}
