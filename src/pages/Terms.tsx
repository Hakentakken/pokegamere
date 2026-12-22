import PageWrapper from "../components/PageWrapper";
import PageHero from "../components/PageHero";
import LegalSections, { type LegalSection } from "../components/LegalSections";
import Reveal from "../components/Reveal";
import PubFutureAd from "../components/PubFutureAd";
import { useSeo } from "../lib/seo";

const CONTACT = "mailto:pokesmithoriginal@gmail.com";

const SECTIONS: LegalSection[] = [
  {
    heading: "What this site is",
    body: (
      <p>
        PokéSmith is a fan-made catalogue of Pokémon fan modifications, cheat codes and emulator
        guides. It is a hobby project maintained for fans. The site links to content that
        already exists elsewhere; it may display advertising. PokéSmith does not host or
        distribute complete game images.
      </p>
    ),
  },
  {
    heading: "External releases and file formats",
    body: (
      <p>
        Download links on PokéSmith point to external creator sources; PokéSmith does not host
        or distribute complete game images. A listed release is either a patch file to apply to
        a base game you lawfully own, or a standalone fan game. A patch file describes changes
        and does not itself contain the base game. A listing, creator credit or external hosting
        location does not establish permission to redistribute all material in a release.
      </p>
    ),
  },
  {
    heading: "Fan-made content and trademarks",
    body: (
      <p>
        Pokémon and related names and assets belong to their respective owners. This project is
        unofficial and is not affiliated with, endorsed by, or sponsored by Nintendo, Game Freak,
        The Pokémon Company or any other rights holder. Credits identify the listed project’s
        creator; they do not imply that the creator owns all underlying game assets or that
        the original rights holders have endorsed the project.
      </p>
    ),
  },
  {
    heading: "Downloads, patches and your device",
    body: (
      <p>
        Read the source’s release notes, file format and permissions before downloading.
        A patch generally requires a specified base-game version that you lawfully own; a
        standalone fan game has its own system requirements. PokéSmith does not provide a
        blanket legal or safety certification for linked releases. Obtain any required base
        game lawfully from your own copy and check the permissions and laws applicable to
        your use.
      </p>
    ),
  },
  {
    heading: "Links to other sites",
    body: (
      <p>
        The catalogue contains outbound links to sites we do not control. We are not responsible
        for their content, availability or practices. If a link breaks or points somewhere
        inappropriate, please let us know.
      </p>
    ),
  },
  {
    heading: "Accuracy and availability",
    body: (
      <p>
        Listings, ratings and external links are maintained on a best-effort basis and may change
        or become outdated. If a linked release does not match a listing’s stated patch-file or
        standalone format, report it so the entry can be corrected or removed. Features may be
        added, altered or removed without notice.
      </p>
    ),
  },
  {
    heading: "Contact",
    body: (
      <p>
        Questions, takedown requests or corrections can be raised by email:{" "}
        <a
          href={CONTACT}
          target="_blank"
          rel="noreferrer"
          className="link-underline text-brand-400 transition-colors duration-300 hover:text-brand-300"
        >
          pokesmithoriginal@gmail.com
        </a>
        .
      </p>
    ),
  },
];

/**
 * Terms & Disclaimer.
 *
 * IMPORTANT: this page is plain-language project copy written to describe what the
 * site actually does. It has not been reviewed by a lawyer, and it is not legal
 * advice — the sections marked below are placeholders that should be replaced or
 * confirmed by qualified counsel before being relied on.
 */
export default function Terms() {
  useSeo({
    title: "Terms & Disclaimer",
    description: "The plain-language version of how this project works, what it links to, and what it does not host.",
    canonicalPath: "/terms",
  });
  return (
    <PageWrapper>
      <PageHero
        eyebrow="Legal"
        title="Terms & Disclaimer"
        lede="The plain-language version of how this project works, what it links to, and what it does not host."
      />

      <div className="shell pb-24">
        <Reveal delay={0.1}>
          <p className="type-lede max-w-2xl">
            PokéSmith is an independent fan project for discovering and understanding fan-made
            games and modifications. This page explains how listings, external releases and
            rights-related requests are handled.
          </p>
        </Reveal>

        <LegalSections sections={SECTIONS} />


      </div>

      <PubFutureAd
        unit="6b27a6e09f1f19003d98f225"
        id="pf-26247-1-terms"
        slotClassName="min-h-[250px] w-[300px] max-w-full"
        className="border-t border-white/10"
      />
    </PageWrapper>
  );
}
