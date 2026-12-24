import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Edges, Line, OrbitControls } from "@react-three/drei";
import type { Mesh } from "three";
import { categoryColor, type PackedItem, type PackedPlan } from "./types";

type Props = {
  plan: PackedPlan;
  selected?: string;
  matches: Set<string>;
  xray: boolean;
  onSelect: (id?: string) => void;
};

const S = 0.01; // visual cm to scene units

function BoxStack({
  item,
  active,
  dim,
  xray,
  onSelect,
}: {
  item: PackedItem;
  active: boolean;
  dim: boolean;
  xray: boolean;
  onSelect: () => void;
}) {
  const ref = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.scale.setScalar(active ? 1 + Math.sin(clock.elapsedTime * 5) * 0.02 : 1);
    }
  });
  const sliceH = (item.h / item.slices) * S;
  const color = categoryColor(item.category);
  const edgeColor = active ? "#111827" : "#431407";

  return (
    <group position={[(item.x + item.l / 2) * S, item.y * S, (item.z + item.w / 2) * S]}>
      {Array.from({ length: item.slices }, (_, idx) => (
        <mesh
          key={idx}
          ref={idx === 0 ? ref : undefined}
          position={[0, sliceH * (idx + 0.5), 0]}
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
          onPointerOver={() => {
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "";
          }}
        >
          <boxGeometry args={[Math.max(0.08, item.l * S - 0.02), Math.max(0.05, sliceH - 0.015), Math.max(0.08, item.w * S - 0.02)]} />
          <meshStandardMaterial
            color={color}
            transparent={dim || xray}
            opacity={dim ? 0.1 : xray ? 0.32 : 1}
            emissive={active ? "#ffffff" : "#000000"}
            emissiveIntensity={active ? 0.3 : 0}
          />
          <Edges color={edgeColor} lineWidth={active ? 2.5 : 1} />
        </mesh>
      ))}
    </group>
  );
}

export default function CargoScene({ plan, selected, matches, xray, onSelect }: Props) {
  const L = plan.bay.l * S;
  const H = plan.bay.h * S;
  const W = plan.bay.w * S;
  const item = plan.items.find((i) => i.id === selected);
  const axles = [L * 0.72, L * 0.85, -0.75, -2.05];

  return (
    <Canvas
      camera={{ position: [-L * 0.32, H * 2.05, L * 1.1], fov: 40 }}
      onPointerMissed={() => onSelect(undefined)}
    >
      <ambientLight intensity={1.35} />
      <directionalLight position={[6, 12, 9]} intensity={1.55} />
      <group position={[-L / 2, -H / 2, -W / 2]}>
        {/* Cargo bay floor */}
        <mesh position={[L / 2, -0.09, W / 2]}>
          <boxGeometry args={[L, 0.18, W]} />
          <meshStandardMaterial color="#374151" />
        </mesh>
        {/* Cargo bay wireframe envelope */}
        <mesh position={[L / 2, H / 2, W / 2]} raycast={() => null}>
          <boxGeometry args={[L, H, W]} />
          <meshBasicMaterial color="#f97316" transparent opacity={xray ? 0.02 : 0.06} depthWrite={false} />
          <Edges color="#ea580c" />
        </mesh>
        {/* Cab */}
        <mesh position={[-1.3, H * 0.42, W / 2]}>
          <boxGeometry args={[2.05, H * 0.92, W * 0.96]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
        {/* Windshield */}
        <mesh position={[-2.34, H * 0.62, W / 2]}>
          <boxGeometry args={[0.04, H * 0.3, W * 0.82]} />
          <meshStandardMaterial color="#93c5fd" />
        </mesh>
        {/* Wheels */}
        {axles.flatMap((x) =>
          [-0.04, W + 0.04].map((z) => (
            <mesh key={`${x}${z}`} position={[x, -0.5, z]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.42, 0.42, 0.32, 24]} />
              <meshStandardMaterial color="#111827" />
            </mesh>
          )),
        )}
        {/* Solver-allocated product stacks */}
        {plan.items.map((i) => (
          <BoxStack
            key={i.id}
            item={i}
            xray={xray}
            active={i.id === selected}
            dim={!matches.has(i.id)}
            onSelect={() => onSelect(i.id)}
          />
        ))}
        {/* Clearance guides for selected SKU */}
        {item &&
          [
            [0, item.y + 1, item.z + item.w / 2],
            [item.x + item.l / 2, item.y + 1, 0],
            [item.x + item.l / 2, 0, item.z + item.w / 2],
          ].map((from, idx) => (
            <Line
              key={idx}
              color="#111827"
              dashed
              dashSize={0.14}
              gapSize={0.08}
              points={[
                [from[0] * S, from[1] * S + 0.03, from[2] * S],
                [(item.x + item.l / 2) * S, item.y * S + 0.03, (item.z + item.w / 2) * S],
              ]}
            />
          ))}
      </group>
      <OrbitControls makeDefault target={[-0.65, 0, 0]} maxPolarAngle={Math.PI / 2} />
    </Canvas>
  );
}
