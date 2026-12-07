import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import SectionHeader from "../SectionHeader";
import Atmosphere from "../Atmosphere";
import type { PlatformCount } from "../../lib/platforms";
import { DUR, EASE, stagger, useReducedMotionSafe } from "../../lib/motion";

type Props = { platforms: PlatformCount[]; loading: boolean };

export default function PlatformBand({ platforms, loading }: Props) {
  const reduced = useReducedMotionSafe();
  return (
    <section className="relative isolate overflow-hidden border-t border-white/10">
      <Atmosphere tone="band" grid={false} />

      <div className="shell relative band">
        <SectionHeader
          index="02 —"
          eyebrow="Browse by platform"
          title="Pick your system"
          lede="Start with the kind of game you can play, then explore the releases built for it."
          action={
            <Link to="/hacks" className="group inline-flex items-center gap-2 text-sm font-medium text-neutral-400 transition-colors duration-300 hover:text-white">
              <span className="link-underline">Full library</span>
              <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">→</span>
            </Link>
          }
        />

        {loading ? (
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Loading platform categories">
            {[0, 1, 2, 3].map((item) => <div key={item} className="h-44 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />)}
          </div>
        ) : platforms.length === 0 ? (
          <p className="panel mt-12 px-6 py-10 text-center text-neutral-400">Platform categories will appear as releases are added.</p>
        ) : (
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {platforms.map((platform, index) => (
              <motion.article
                key={platform.key}
                initial={reduced ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                whileHover={reduced ? undefined : { y: -7, rotateX: 2.5, rotateY: index % 2 ? -2 : 2, z: 16 }}
                viewport={{ once: true, margin: "0px 0px -10% 0px" }}
                transition={{ duration: reduced ? 0 : DUR.section, delay: reduced ? 0 : stagger(index, 0.08), ease: EASE.out }}
                className="group edge-lit relative flex min-h-44 flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-ink-850/40 p-5 transition-[transform,border-color,background-color] duration-500 ease-cinematic hover:-translate-y-1 hover:border-white/20 hover:bg-ink-850/70"
                style={{ transformPerspective: 1000, transformStyle: "preserve-3d" }}
              >
                <span className="light-layer" aria-hidden="true" />
                <div className="relative flex items-start justify-between gap-3">
                  <span className="type-overline text-neutral-500">{platform.count} {platform.count === 1 ? "release" : "releases"}</span>
                  <span className="rounded-full border border-brand-400/25 bg-brand-400/10 px-2.5 py-1 font-mono text-[10px] tracking-wider text-brand-300">{platform.shortLabel}</span>
                </div>
                <div className="relative mt-7">
                  <h3 className="font-display text-lg font-bold leading-tight text-white transition-colors duration-300 group-hover:text-brand-400">{platform.label}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-400">{platform.description}</p>
                  <Link
                    to={`/hacks?platform=${platform.key}`}
                    className="link-underline mt-4 inline-flex items-center gap-2 text-sm font-medium text-neutral-300 transition-colors hover:text-white"
                  >
                    Explore releases <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
