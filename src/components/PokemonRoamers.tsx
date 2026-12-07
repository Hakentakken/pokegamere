import { motion } from "framer-motion";
import { useLocation } from "react-router-dom";
import { useMotionPrefs } from "../lib/motion";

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
  const routeSeed = [...pathname].reduce((seed, character) => seed + character.charCodeAt(0), 0);

  return (
    <div className="pokemon-roam-layer" aria-hidden="true">
      {SLOTS.map((slot, index) => {
        const pokemon = ROSTER[(routeSeed + index * 3) % ROSTER.length];
        const x = coarse ? slot.x.map((value) => value * 0.55) : [...slot.x];
        const y = coarse ? slot.y.map((value) => value * 0.65) : [...slot.y];

        return (
          <motion.div
            key={`${slot.name}-${pokemon.id}`}
            className={`pokemon-roamer pokemon-roamer--${slot.name}`}
            initial={false}
            animate={reduced ? { x: 0, y: 0, rotateY: 0, rotateZ: 0 } : {
              x,
              y,
              rotateY: [...slot.rotateY],
              rotateZ: [...slot.rotateZ],
            }}
            transition={reduced ? { duration: 0 } : {
              duration: slot.duration,
              delay: slot.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            <span className="pokemon-roamer__shadow" />
            <img
              src={`/pokemon/${pokemon.id}.png`}
              alt=""
              width="475"
              height="475"
              loading={slot.name === "left" ? "eager" : "lazy"}
              decoding="async"
              draggable={false}
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = "/pokemon/pikachu.png";
              }}
              className="pokemon-roamer__art"
            />
            <span className="sr-only">{pokemon.name}</span>
          </motion.div>
        );
      })}
    </div>
  );
}
