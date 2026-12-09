import { useState, useRef, useEffect } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";
import { useReducedMotionSafe } from "../../lib/motion";

export type CreatureType =
  | "fire"
  | "water"
  | "grass"
  | "electric"
  | "psychic"
  | "ice"
  | "dragon"
  | "dark";

export type CreatureProps = {
  type: CreatureType;
  placement: "edge-left" | "edge-right" | "edge-top" | "edge-bottom" | "free";
  position?: { x: number; y: number };
  followCursor?: boolean;
  onClick?: () => void;
};

const BIOME_COLOURS: Record<CreatureType, { primary: string; glow: string; secondary: string }> = {
  fire: { primary: "#ef4444", glow: "#f97316", secondary: "#7f1d1d" },
  water: { primary: "#0ea5e9", glow: "#38bdf8", secondary: "#0c4a6e" },
  grass: { primary: "#22c55e", glow: "#4ade80", secondary: "#14532d" },
  electric: { primary: "#eab308", glow: "#facc15", secondary: "#713f12" },
  psychic: { primary: "#a855f7", glow: "#c084fc", secondary: "#581c87" },
  ice: { primary: "#06b6d4", glow: "#22d3ee", secondary: "#0f5257" },
  dragon: { primary: "#8b5cf6", glow: "#a78bfa", secondary: "#3b0764" },
  dark: { primary: "#4b5563", glow: "#818cf8", secondary: "#1f2937" },
};

const BODY_PATHS: Record<CreatureType, string> = {
  fire: "M 50 12 Q 55 2 60 12 Q 65 22 50 30 Q 35 22 40 12 Q 45 2 50 12 Z",
  water: "M 50 8 Q 60 8 64 20 Q 68 32 50 38 Q 32 32 36 20 Q 40 8 50 8 Z",
  grass: "M 50 10 Q 58 10 62 22 Q 66 34 50 40 Q 34 34 38 22 Q 42 10 50 10 Z",
  electric: "M 50 6 Q 56 6 60 18 Q 64 6 50 14 Q 36 6 40 18 Q 44 6 50 6 Z",
  psychic: "M 50 8 Q 58 8 62 20 Q 66 32 50 38 Q 34 32 38 20 Q 42 8 50 8 Z",
  ice: "M 50 6 Q 54 6 58 14 Q 62 6 50 12 Q 38 6 42 14 Q 46 6 50 6 Z",
  dragon: "M 50 8 Q 58 8 64 20 Q 68 34 50 40 Q 32 34 36 20 Q 42 8 50 8 Z",
  dark: "M 50 10 Q 58 10 62 22 Q 66 34 50 40 Q 34 34 38 22 Q 42 10 50 10 Z",
};

const EYE_OFFSET: Record<CreatureType, { left: string; top: string; right: string }> = {
  fire: { left: "42%", top: "40%", right: "58%" },
  water: { left: "40%", top: "38%", right: "60%" },
  grass: { left: "42%", top: "42%", right: "58%" },
  electric: { left: "38%", top: "35%", right: "62%" },
  psychic: { left: "40%", top: "38%", right: "60%" },
  ice: { left: "44%", top: "36%", right: "56%" },
  dragon: { left: "38%", top: "38%", right: "62%" },
  dark: { left: "40%", top: "40%", right: "60%" },
};

export default function Creature({
  type,
  placement = "edge-left",
  position,
  followCursor = false,
  onClick,
}: CreatureProps) {
  const reduced = useReducedMotionSafe();
  const [blink, setBlink] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const cursorRef = useRef<{ x: number; y: number } | null>(null);
  const cursorX = useMotionValue(0);
  const cursorY = useMotionValue(0);
  const springX = useSpring(cursorX, { stiffness: 100, damping: 24, mass: 0.7 });
  const springY = useSpring(cursorY, { stiffness: 100, damping: 24, mass: 0.7 });

  useEffect(() => {
    if (reduced) return;
    let blinkTimeout: ReturnType<typeof setTimeout> | undefined;
    const interval = setInterval(() => {
      setBlink(true);
      blinkTimeout = setTimeout(() => setBlink(false), 150);
    }, 4000 + Math.random() * 3000);
    return () => {
      clearInterval(interval);
      if (blinkTimeout) clearTimeout(blinkTimeout);
    };
  }, [reduced]);

  useEffect(() => {
    if (!followCursor || reduced) return;
    const handleMove = (e: MouseEvent) => {
      const next = { x: e.clientX - 36, y: e.clientY - 36 };
      cursorRef.current = next;
      cursorX.set(next.x);
      cursorY.set(next.y);
    };
    window.addEventListener("mousemove", handleMove);
    return () => window.removeEventListener("mousemove", handleMove);
  }, [cursorX, cursorY, followCursor, reduced]);

  const colours = BIOME_COLOURS[type];
  const eyes = EYE_OFFSET[type];
  const interactive = typeof onClick === "function";
  const anchorStyle = placement === "free"
    ? { left: `${position?.x ?? 50}%`, top: `${position?.y ?? 50}%` }
    : {
        "edge-left": { left: "2%", top: "48%" },
        "edge-right": { right: "2%", top: "58%" },
        "edge-top": { left: "66%", top: "3%" },
        "edge-bottom": { left: "40%", bottom: "3%" },
      }[placement];

  return (
    <motion.div
      aria-hidden={!interactive}
      aria-label={interactive ? `${type} creature` : undefined}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : -1}
      className={`fixed z-30 h-[4.5rem] w-[4.5rem] select-none ${interactive ? "pointer-events-auto cursor-pointer" : "pointer-events-none"}`}
      style={followCursor && !reduced ? { left: 0, top: 0, x: springX, y: springY } : anchorStyle}
      animate={reduced ? undefined : {
        y: followCursor ? 0 : [0, -5, 0],
        rotate: isHovered ? [0, -4, 4, 0] : [0, 2, -2, 0],
        scale: isActive ? 0.94 : isHovered ? 1.08 : 1,
      }}
      transition={reduced ? undefined : {
        duration: isHovered ? 0.6 : 3.6,
        repeat: isHovered ? 0 : Infinity,
        ease: "easeInOut",
      }}
      onClick={onClick}
      onKeyDown={(event) => {
        if (interactive && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onClick();
        }
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setIsActive(false);
      }}
      onPointerDown={() => setIsActive(true)}
      onPointerUp={() => setIsActive(false)}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible drop-shadow-[0_0_16px_var(--creature-glow)]" style={{ "--creature-glow": BIOME_COLOURS[type].glow } as React.CSSProperties}>
        <ellipse cx="50" cy="84" rx="27" ry="8" fill={colours.secondary} opacity=".35" />
        <path d={BODY_PATHS[type]} fill={colours.primary} stroke={colours.secondary} strokeWidth="3" />
        <ellipse cx={eyes.left} cy={eyes.top} rx="3" ry={blink ? "0.8" : "4"} fill="#fff" />
        <ellipse cx={eyes.right} cy={eyes.top} rx="3" ry={blink ? "0.8" : "4"} fill="#fff" />
        <circle cx={eyes.left} cy={eyes.top} r={blink ? "0" : "1.5"} fill="#111827" />
        <circle cx={eyes.right} cy={eyes.top} r={blink ? "0" : "1.5"} fill="#111827" />
        <path d="M45 52 Q50 56 55 52" fill="none" stroke={colours.secondary} strokeWidth="2" strokeLinecap="round" />
        <circle cx="50" cy="25" r="5" fill={colours.glow} opacity=".85" />
      </svg>
    </motion.div>
  );
}
