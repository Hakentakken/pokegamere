import { useRef } from "react";
import { motion } from "framer-motion";
import { useElementVisible, useMotionPrefs, usePageVisible } from "../../lib/motion";

const DUST = [
  { x: 9, y: 67, delay: 0.2 },
  { x: 18, y: 42, delay: 2.1 },
  { x: 27, y: 78, delay: 1.3 },
  { x: 39, y: 54, delay: 3.4 },
  { x: 47, y: 84, delay: 0.8 },
  { x: 58, y: 49, delay: 2.7 },
  { x: 69, y: 73, delay: 1.7 },
  { x: 77, y: 38, delay: 3.1 },
  { x: 86, y: 64, delay: 0.5 },
  { x: 94, y: 46, delay: 2.4 },
];

const ISLANDS = [
  { left: "13%", top: "37%", width: 94, delay: 0, duration: 15 },
  { left: "53%", top: "25%", width: 74, delay: 1.5, duration: 18 },
  { left: "83%", top: "42%", width: 110, delay: 0.8, duration: 20 },
];

/** A restrained, decorative landscape behind the hero. It never touches data. */
export default function LivingWorld() {
  const worldRef = useRef<HTMLDivElement>(null);
  const { reduced, coarse } = useMotionPrefs();
  const sectionVisible = useElementVisible(worldRef);
  const pageVisible = usePageVisible();
  const animateDecorations = !reduced && !coarse && sectionVisible && pageVisible;

  return (
    <div ref={worldRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_72%_70%_at_76%_36%,rgba(42,75,74,0.22),transparent_72%),linear-gradient(180deg,rgba(9,12,18,0.44)_0%,rgba(11,16,22,0.22)_62%,rgba(16,20,23,0.4)_100%)]" />

      {/* Far portal: a quiet light source behind the cover art. */}
      <motion.div
        className="absolute -right-[5%] top-[2%] h-[min(72vw,42rem)] max-h-[75%] w-[min(72vw,42rem)] rounded-full border border-teal-100/10"
        style={{ boxShadow: "inset 0 0 80px rgba(66, 177, 163, 0.08), 0 0 110px rgba(66, 177, 163, 0.08)" }}
        animate={animateDecorations ? { opacity: [0.32, 0.55, 0.32], scale: [0.98, 1.02, 0.98] } : false}
        transition={animateDecorations ? { duration: 18, repeat: Infinity, ease: "easeInOut" } : undefined}
      >
        <span className="absolute inset-[8%] rounded-full border border-teal-100/[0.07]" />
        <span className="absolute inset-[18%] rounded-full border border-teal-100/[0.05]" />
      </motion.div>

      {/* Distant ridge layers establish a horizon without competing with copy. */}
      <svg className="absolute inset-x-0 bottom-0 h-[58%] w-full" viewBox="0 0 1440 520" preserveAspectRatio="none">
        <defs>
          <linearGradient id="world-ridge-back" x1="720" y1="0" x2="720" y2="520" gradientUnits="userSpaceOnUse">
            <stop stopColor="#1a2c31" stopOpacity=".55" />
            <stop offset="1" stopColor="#11171a" />
          </linearGradient>
          <linearGradient id="world-ridge-front" x1="720" y1="100" x2="720" y2="520" gradientUnits="userSpaceOnUse">
            <stop stopColor="#172326" />
            <stop offset="1" stopColor="#0c1012" />
          </linearGradient>
        </defs>
        <path d="M0 280 112 214 211 244 332 96 427 225 552 160 655 254 784 112 892 232 1004 165 1129 257 1242 143 1360 223 1440 188V520H0Z" fill="url(#world-ridge-back)" opacity=".78" />
        <path d="M0 354 121 286 232 332 366 240 500 342 624 272 740 352 876 248 1004 339 1132 270 1262 340 1376 279 1440 309V520H0Z" fill="url(#world-ridge-front)" opacity=".82" />
        <path d="M0 354 121 286 232 332 366 240 500 342 624 272 740 352 876 248 1004 339 1132 270 1262 340 1376 279 1440 309" fill="none" stroke="#b3d0b8" strokeOpacity=".12" strokeWidth="2" />
      </svg>

      {/* Small floating landforms, with only transform animation. */}
      {ISLANDS.map((island, index) => (
        <motion.div
          key={index}
          className="absolute"
          style={{ left: island.left, top: island.top, width: island.width, height: island.width * 0.45 }}
          animate={!reduced && (!coarse || index === 2) && sectionVisible && pageVisible
            ? { y: [0, coarse ? -4 : -8 - index * 2, 0], rotate: coarse ? 0 : [0, index % 2 ? -1 : 1, 0] }
            : false}
          transition={!reduced && (!coarse || index === 2) && sectionVisible && pageVisible
            ? { duration: coarse ? 24 : island.duration, repeat: Infinity, ease: "easeInOut", delay: island.delay }
            : undefined}
        >
          <span className="absolute left-[12%] top-0 h-[45%] w-[76%] rounded-[50%] border border-white/[0.08] bg-[radial-gradient(ellipse_at_48%_30%,rgba(118,157,126,0.28),rgba(29,51,49,0.55)_68%,rgba(13,23,27,0.8))] shadow-[0_14px_24px_rgba(0,0,0,0.28)]" />
          <span className="absolute left-[24%] top-[30%] h-[52%] w-[52%] -skew-x-12 rounded-b-[55%] bg-gradient-to-b from-[#293b39] to-[#101719]" />
          <span className="absolute left-[39%] top-[12%] h-2 w-2 rounded-full bg-[#a3d3a2]/70 blur-[1px]" />
        </motion.div>
      ))}

      {/* A few fixed, deterministic motes: no random render churn or canvas. */}
      {!coarse && DUST.map((particle, index) => (
        <motion.span
          key={index}
          className="absolute h-1 w-1 rounded-full bg-[#d6ead5]/60 shadow-[0_0_10px_rgba(172,224,188,0.7)]"
          style={{ left: `${particle.x}%`, top: `${particle.y}%` }}
          animate={animateDecorations ? { y: [0, -18, 0], opacity: [0.08, 0.62, 0.08] } : false}
          transition={animateDecorations ? { duration: 6 + (index % 3) * 2, repeat: Infinity, ease: "easeInOut", delay: particle.delay } : undefined}
        />
      ))}

      <div className="absolute inset-x-0 bottom-0 h-[45%] bg-gradient-to-t from-[#080b0d] via-[#0b1012]/45 to-transparent" />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(6,9,13,0.34)_0%,transparent_55%,rgba(6,9,13,0.06)_100%)]" />
    </div>
  );
}
