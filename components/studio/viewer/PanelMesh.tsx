"use client";

import { Edges } from "@react-three/drei";
import { useRef } from "react";

import type { Box3D } from "@/lib/studio/geometry";
import type { ColorMode } from "@/store/studioStore";

const LONG_PRESS_MS = 600;

/** One cabinet panel as a centered box mesh. */
export function PanelMesh({
  box,
  colorMode,
  materialColor,
  onLongPress,
  isGhosted,
  isUnsupported,
}: {
  box: Box3D;
  colorMode: ColorMode;
  /** Melamine color of this board, shown in the material look. */
  materialColor?: string | null;
  onLongPress?: () => void;
  isGhosted?: boolean;
  /** The board rests on nothing (see lib/studio/checks.ts): drawn in red. */
  isUnsupported?: boolean;
}) {
  const color = isUnsupported ? "#ff5a4d" : colorMode === "uncolored" ? (materialColor ?? "#d7d2c8") : box.color;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelTimer = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const matKey = isGhosted ? "g" : "s";

  return (
    // The group carries the plan-view turn of a run after a corner.
    <group position={box.pos} rotation={[0, box.yaw ?? 0, 0]}>
    <mesh
      rotation={box.rotation ?? [0, 0, 0]}
      onPointerDown={
        onLongPress
          ? (e) => {
              e.stopPropagation();
              timer.current = setTimeout(() => {
                timer.current = null;
                onLongPress();
              }, LONG_PRESS_MS);
            }
          : undefined
      }
      onPointerUp={
        onLongPress
          ? () => {
              cancelTimer();
            }
          : undefined
      }
      onPointerLeave={
        onLongPress
          ? () => {
              cancelTimer();
            }
          : undefined
      }
    >
      <boxGeometry args={box.size} />
      {/* key forces material recreation when transparent toggles — Three.js
          requires needsUpdate for that property; this is the R3F idiom. */}
      {/* Matte, diffuse-only: flat color planes that read like a diagram. */}
      <meshLambertMaterial
        key={matKey}
        color={color}
        transparent={isGhosted}
        opacity={isGhosted ? 0.18 : 1}
        depthWrite={!isGhosted}
      />
      {/* With a single material color, outlines are what separate the panels. */}
      {colorMode === "uncolored" && !isGhosted && (
        <Edges threshold={15} color="#6f6a64" />
      )}
      {/* Finger holes on drawer fronts, like the 2D drawing. Display only. */}
      {box.role === "drawer-front" &&
        !isGhosted &&
        box.size[0] > 0.12 &&
        [-1, 1].map((side) => (
          <mesh
            key={side}
            position={[
              side * 0.032,
              box.size[1] * 0.18,
              -box.size[2] / 2 - 0.0006,
            ]}
            rotation={[0, Math.PI, 0]}
          >
            <circleGeometry args={[Math.min(0.011, box.size[1] * 0.12), 20]} />
            <meshBasicMaterial color="#2a2320" />
          </mesh>
        ))}
    </mesh>
    </group>
  );
}
