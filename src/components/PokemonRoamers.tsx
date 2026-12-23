import { motion } from "framer-motion";
import { useLocation } from "react-router-dom";
import { useMotionPrefs, usePageVisible } from "../lib/motion";

// Official artwork is bundled locally so ambient creatures never rely on a
// third-party image server while a visitor is browsing.
const ROSTER = [
  { id: "bulbasaur", name: "Bulbasaur" },
  { id: "charmander", name: "Charmander" },
  { id: "squirtle", name: "Squirtle" },
  { id: "pikachu", name: "Pikachu" },
  { id: "gengar", name: "Gengar" },
  { id: "eevee", name: "Eevee" },
  { id: "snorlax", name: "Snorlax" },
  { id: "lucario", name: "Lucario" },
] as const;

const SLOTS = [
  {
    name: "left",
    x: [0, 18, 34, 12, 0],
    y: [0, -20, 8, -12, 0],
    rotateY: [-15, 0, 17, 4, -15],
    rotateZ: [-3, 2, 0, -2, -3],
    duration: 17,
    delay: 0,
  },
  {
    name: "right",
    x: [0, -24, -10, -32, 0],
    y: [0, 14, -19, 6, 0],
    rotateY: [16, 0, -14, 4, 16],
    rotateZ: [3, -2, 1, 0, 3],
    duration: 20,
    delay: 2.5,
  },
  {
    name: "far",
    x: [0, 22, -14, 18, 0],
    y: [0, -14, 8, -5, 0],
    rotateY: [-10, 10, -5, 12, -10],
    rotateZ: [-2, 2, -1, 1, -2],
    duration: 22,
    delay: 4,
  },
] as const;

/** Small, page-aware companions that drift along the outer edges of the UI. */
export default function PokemonRoamers() {
  const { pathname } = useLocation();
  const { reduced, coarse } = useMotionPrefs();
  const pageVisible = usePageVisible();
  const routeSeed = [...pathname].reduce((seed, character) => seed + character.charCodeAt(0), 0);

  return (
    <div className="pokemon-roam-layer" aria-hidden="true">
      {SLOTS.map((slot, index) => {
        const pokemon = ROSTER[(routeSeed + index * 3) % ROSTER.length];
        return (
          <motion.div
            key={`${slot.name}-${pokemon.id}`}
            className={`pokemon-roamer pokemon-roamer--${slot.name}`}
            initial={false}
            animate={reduced || coarse || !pageVisible ? false : {
              x: [...slot.x],
              y: [...slot.y],
              rotateY: [...slot.rotateY],
              rotateZ: [...slot.rotateZ],
            }}
            transition={reduced || coarse || !pageVisible ? { duration: 0 } : {
              duration: slot.duration,
              delay: slot.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            <span className="pokemon-roamer__shadow" />
            <picture className="pokemon-roamer__picture">
              <source type="image/webp" srcSet={`/pokemon/${pokemon.id}.webp`} />
              <img
                src={`/pokemon/${pokemon.id}.png`}
                alt=""
                loading={slot.name === "left" ? "eager" : "lazy"}
                decoding="async"
                draggable={false}
                onError={(event) => {
                  const image = event.currentTarget;
                  if (image.currentSrc.endsWith(".webp") && !image.dataset.pngFallback) {
                    image.dataset.pngFallback = "true";
                    image.closest("picture")?.querySelector("source")?.remove();
                    image.src = `/pokemon/${pokemon.id}.png`;
                    return;
                  }
                  image.onerror = null;
                  image.src = "/pokemon/pikachu.png";
                }}
                className="pokemon-roamer__art"
                style={{ maxWidth: "100%", height: "auto" }}
              />
            </picture>
            <span className="sr-only">{pokemon.name}</span>
          </motion.div>
        );
      })}
    </div>
  );
}
