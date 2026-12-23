import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import PageWrapper from "../components/PageWrapper";
import PageHero from "../components/PageHero";
import Skeleton from "../components/Skeleton";
import CtaBand from "../components/CtaBand";
import PubFutureAd from "../components/PubFutureAd";
import { DUR, EASE, stagger } from "../lib/motion";
import { useSeo } from "../lib/seo";
import EmulatorGuide from "../components/EmulatorGuide";
import { catalogueStatic, type Emulator } from "../lib/catalogueStatic";

export default function Emulators() {
  useSeo({
    title: "Pokémon Emulators",
    description: "Everything you need to run fan-made Pokémon adventures on any device.",
    canonicalPath: "/emulators",
  });
  const [emulators, setEmulators] = useState<Emulator[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchEmulators = async () => {
    try {
      setEmulators(await catalogueStatic.getEmulators());
    } catch (err) {
      console.error(err);
      setError("The emulator catalogue could not be loaded. Please try again later.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchEmulators();
  }, []);

  return (
    <PageWrapper>
      <PageHero
        eyebrow="Toolkit"
        title="Emulators"
        lede="Everything you need to run your fan-made adventures on any device."
      />

      <EmulatorGuide />
      <div className="shell pb-12">
        {error && <p role="alert" className="mb-5 text-amber-300">{error}</p>}
        {loading ? (
          <div className="grid gap-6 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-64 w-full rounded-2xl" />
            ))}
          </div>
        ) : emulators.length === 0 ? null : (
          <div className="grid gap-6 md:grid-cols-3">
            {emulators.map((e, i) => (
              <motion.article
                key={e.id}
                initial={{ opacity: 0, y: 26 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "0px 0px -8% 0px" }}
                transition={{ duration: DUR.section, delay: stagger(i, 0.09), ease: EASE.out }}
                className="group glass edge-lit relative flex h-full flex-col rounded-2xl p-6 transition-[border-color,transform,box-shadow] duration-500 ease-cinematic hover:-translate-y-1 hover:border-white/20 hover:shadow-panel"
              >
                <span className="light-layer" aria-hidden="true" />

                <span className="eyebrow relative">
                  <span className="h-px w-6 bg-brand/70" aria-hidden="true" />
                  {e.platform}
                </span>

                <h2 className="relative mt-3 font-display text-xl font-bold text-white transition-colors duration-300 group-hover:text-brand-400">
                  {e.name}
                </h2>

                <p className="relative mt-2 text-sm leading-relaxed text-neutral-400">
                  {e.description}
                </p>

                <div className="relative mt-auto pt-5">
                  <span className="block rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2.5 text-center text-sm text-neutral-500">
                    Consult the official project documentation before installing.
                  </span>
                </div>
              </motion.article>
            ))}
          </div>
        )}
      </div>

      <PubFutureAd
        unit="6b27a6e09f1f19003d98f225"
        id="pf-26247-1-emulators"
        slotClassName="min-h-[250px] w-[300px] max-w-full"
        className="border-t border-white/10"
      />

      <CtaBand
        eyebrow="First time patching?"
        title="Start with a clean base game"
        lede="Grab an emulator, apply a patch to your own copy, and you are playing in minutes."
        primary={{ label: "Browse hacks", to: "/hacks" }}
        secondary={{ label: "Read the Q&A", to: "/qa" }}
      />
    </PageWrapper>
  );
}
