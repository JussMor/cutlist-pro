"use client";

import { Edges } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import { MathUtils, type Group, type Mesh } from "three";

import type { Box3D } from "@/lib/studio/geometry";
import type { ColorMode } from "@/store/studioStore";

const LONG_PRESS_MS = 600;

/** People who ask their device for less motion get boards that simply appear. */
export const REDUCED_MOTION =
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How fast a board glides to a new place or angle (higher is quicker). */
const GLIDE = 9;
/** A new board starts this far above its place, and this small. */
const ENTER_DROP = 0.09;
const ENTER_SCALE = 0.55;
/** Spring of the entrance: a little overshoot, so a board lands with a pop. */
const POP_STIFFNESS = 190;
const POP_DAMPING = 17;
const REST = 0.0004;

/** One cabinet panel as a centered box mesh. */
export function PanelMesh({
  box,
  colorMode,
  materialColor,
  enterDelay = 0,
  onLongPress,
  onTap,
  isSelected,
  isGhosted,
  isUnsupported,
}: {
  box: Box3D;
  colorMode: ColorMode;
  /** Melamine color of this board, shown in the material look. */
  materialColor?: string | null;
  /** Seconds a new board waits before it drops in: boards of one build arrive in turn. */
  enterDelay?: number;
  onLongPress?: () => void;
  /** A short tap (not a drag of the view, not a long press). */
  onTap?: () => void;
  /** Picked to be joined: drawn in the brand color. */
  isSelected?: boolean;
  isGhosted?: boolean;
  /** The board rests on nothing (see lib/studio/checks.ts): drawn in red. */
  isUnsupported?: boolean;
}) {
  const color = isSelected
    ? "#ffb800"
    : isUnsupported
      ? "#ff5a4d"
      : colorMode === "uncolored"
        ? (materialColor ?? "#d7d2c8")
        : box.color;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A long press that fired is not also a tap.
  const longFired = useRef(false);

  const cancelTimer = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const matKey = isGhosted ? "g" : "s";

  // Motion. React never sets the board's place or angle: each frame moves it
  // toward where the model says it is, so a mode change opens doors, slides
  // drawers and pulls the piece apart instead of jumping, and a new board
  // drops into place.
  const group = useRef<Group>(null);
  const mesh = useRef<Mesh>(null);
  const motion = useRef({ age: 0, pop: 0, resting: false });
  const [tx, ty, tz] = box.pos;
  const yaw = box.yaw ?? 0;
  const [rx, ry, rz] = box.rotation ?? [0, 0, 0];

  useLayoutEffect(() => {
    const g = group.current;
    const m = mesh.current;
    if (!g || !m) return;
    g.rotation.set(0, yaw, 0);
    m.rotation.set(rx, ry, rz);
    if (REDUCED_MOTION) {
      g.position.set(tx, ty, tz);
      return;
    }
    g.position.set(tx, ty + ENTER_DROP, tz);
    g.scale.setScalar(ENTER_SCALE);
    g.visible = enterDelay <= 0;
    // Mount only: later changes are followed frame by frame below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    motion.current.resting = false;
  }, [tx, ty, tz, yaw, rx, ry, rz]);

  useFrame((_, delta) => {
    const state = motion.current;
    const g = group.current;
    const m = mesh.current;
    if (state.resting || !g || !m) return;
    if (REDUCED_MOTION) {
      g.position.set(tx, ty, tz);
      g.rotation.set(0, yaw, 0);
      m.rotation.set(rx, ry, rz);
      state.resting = true;
      return;
    }
    // A long frame (tab in the background) must not fling the boards.
    const dt = Math.min(delta, 0.05);
    state.age += delta;
    if (state.age < enterDelay) return;
    g.visible = true;

    g.position.set(
      MathUtils.damp(g.position.x, tx, GLIDE, dt),
      MathUtils.damp(g.position.y, ty, GLIDE, dt),
      MathUtils.damp(g.position.z, tz, GLIDE, dt),
    );
    g.rotation.y = MathUtils.damp(g.rotation.y, yaw, GLIDE, dt);
    m.rotation.set(
      MathUtils.damp(m.rotation.x, rx, GLIDE, dt),
      MathUtils.damp(m.rotation.y, ry, GLIDE, dt),
      MathUtils.damp(m.rotation.z, rz, GLIDE, dt),
    );
    const scale = g.scale.x;
    state.pop += ((1 - scale) * POP_STIFFNESS - state.pop * POP_DAMPING) * dt;
    g.scale.setScalar(scale + state.pop * dt);

    const far =
      Math.abs(g.position.x - tx) + Math.abs(g.position.y - ty) + Math.abs(g.position.z - tz) +
      Math.abs(g.rotation.y - yaw) +
      Math.abs(m.rotation.x - rx) + Math.abs(m.rotation.y - ry) + Math.abs(m.rotation.z - rz) +
      Math.abs(g.scale.x - 1) + Math.abs(state.pop) * 0.01;
    if (far < REST) {
      g.position.set(tx, ty, tz);
      g.rotation.y = yaw;
      m.rotation.set(rx, ry, rz);
      g.scale.setScalar(1);
      state.pop = 0;
      state.resting = true;
    }
  });

  return (
    // The group carries the plan-view turn of a run after a corner.
    <group ref={group}>
    <mesh
      ref={mesh}
      onPointerDown={
        onLongPress
          ? (e) => {
              e.stopPropagation();
              longFired.current = false;
              timer.current = setTimeout(() => {
                timer.current = null;
                longFired.current = true;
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
      onClick={
        onTap
          ? (e) => {
              // A drag turns the view; only a still tap picks the board.
              if (e.delta > 4 || longFired.current) return;
              e.stopPropagation();
              onTap();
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
