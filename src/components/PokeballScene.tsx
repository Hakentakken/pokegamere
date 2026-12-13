import { useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { Group } from "three";

type Props = { reducedMotion: boolean; visible: boolean; onReady: () => void };
const FRAME_INTERVAL_MS = 1000 / 30;

function PokeballMesh({ reducedMotion, visible }: Pick<Props, "reducedMotion" | "visible">) {
  const ball = useRef<Group | null>(null);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (reducedMotion || !visible) return;

    invalidate();
    const interval = window.setInterval(invalidate, FRAME_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [invalidate, reducedMotion, visible]);

  useFrame((_, delta) => {
    if (!ball.current || reducedMotion || !visible) return;
    // The ball turns slowly, so 30 scheduled frames per second keeps the
    // movement smooth while avoiding work at 60/120 Hz on high-refresh screens.
    ball.current.rotation.y += Math.min(delta, 1 / 15) * 0.13;
    ball.current.rotation.x = Math.sin(performance.now() * 0.00022) * 0.035;
  });

  return (
    <group ref={ball}>
      <mesh>
        <sphereGeometry args={[2.18, 40, 28, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#ec4548" roughness={0.34} metalness={0.1} />
      </mesh>
      <mesh>
        <sphereGeometry args={[2.18, 40, 28, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        <meshStandardMaterial color="#d7d9dd" roughness={0.38} metalness={0.14} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[2.19, 2.19, 0.16, 40]} />
        <meshStandardMaterial color="#17181c" roughness={0.38} metalness={0.56} />
      </mesh>
      <mesh position={[0, 0, 2.15]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.55, 0.55, 0.18, 40]} />
        <meshStandardMaterial color="#202126" metalness={0.65} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0, 2.26]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.13, 40]} />
        <meshStandardMaterial color="#f0f0ed" metalness={0.26} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0, 2.35]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.27, 0.27, 0.08, 36]} />
        <meshStandardMaterial color="#fffdfa" metalness={0.08} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0, 2.25]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.47, 0.045, 8, 32]} />
        <meshStandardMaterial color="#74777d" metalness={0.78} roughness={0.24} />
      </mesh>
    </group>
  );
}

export default function PokeballScene({ reducedMotion, visible, onReady }: Props) {
  return (
    <Canvas
      aria-hidden="true"
      dpr={[1, 1.2]}
      frameloop="demand"
      camera={{ position: [0, 0, 8], fov: 36 }}
      gl={{ alpha: true, antialias: false, powerPreference: "low-power" }}
      fallback={null}
      onCreated={onReady}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
    >
      <ambientLight intensity={1.45} />
      <directionalLight position={[4, 5, 6]} intensity={2.7} />
      <pointLight position={[-4, 1, 3]} color="#ff8980" intensity={10} distance={10} />
      <PokeballMesh reducedMotion={reducedMotion} visible={visible} />
    </Canvas>
  );
}
