"use client";

import { ContactShadows } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, type PerspectiveCamera, Vector3 } from "three";

import type { ColorMode } from "@/store/studioStore";

type Vec3 = [number, number, number];

/**
 * In front, slightly above, and off to the side of the last column: shows the
 * front, the top and the right-hand side, with columns in the same left-to-right
 * order as the 2D drawing (the scene is mirrored in x for display).
 */
const DEFAULT_DIRECTION = new Vector3(-0.6, 0.44, -0.67).normalize();
/**
 * For a piece with a corner: from the open side of the L and higher up, so the
 * view looks into the corner instead of at the back of the second run.
 */
const CORNER_DIRECTION = new Vector3(0.55, 0.7, -0.5).normalize();
const WORLD_UP = new Vector3(0, 1, 0);
export const CAMERA_FOV = 34;

/**
 * Frames the piece: picks the distance at which the whole bounding box fits the
 * viewport, along the current viewing direction. Runs when the piece's bounds
 * or the viewport change, so orbiting is never fought and edits never leave
 * the piece cropped or tiny.
 */
export function CameraRig({
  center,
  size,
  hasCorner = false,
}: {
  center: Vec3;
  size: Vec3;
  /** The piece has a corner: start from the view that looks into it. */
  hasCorner?: boolean;
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const controls = useThree((s) => s.controls) as {
    target: Vector3;
    update: () => void;
  } | null;
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  const invalidate = useThree((s) => s.invalidate);
  const lastTarget = useRef<Vector3 | null>(null);
  const lastCorner = useRef(hasCorner);

  const [cx, cy, cz] = center;
  const [sx, sy, sz] = size;

  useEffect(() => {
    if (width === 0 || height === 0) return;
    const target = new Vector3(cx, cy, cz);
    const start = hasCorner ? CORNER_DIRECTION : DEFAULT_DIRECTION;
    // Adding or removing a corner changes the shape: go back to its start view.
    if (lastCorner.current !== hasCorner) {
      lastCorner.current = hasCorner;
      lastTarget.current = null;
    }
    const direction = lastTarget.current
      ? camera.position.clone().sub(lastTarget.current).normalize()
      : start.clone();
    if (direction.lengthSq() < 0.5) direction.copy(start);

    // Camera basis for that direction.
    const right = new Vector3().crossVectors(WORLD_UP, direction);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const up = new Vector3().crossVectors(direction, right).normalize();

    const tanV = Math.tan((camera.fov * Math.PI) / 360);
    const tanH = tanV * (width / height);
    const half = [Math.max(sx, 0.3) / 2, Math.max(sy, 0.3) / 2, Math.max(sz, 0.3) / 2];
    let distance = 0.5;
    const corner = new Vector3();
    for (const kx of [-1, 1]) {
      for (const ky of [-1, 1]) {
        for (const kz of [-1, 1]) {
          corner.set(kx * half[0], ky * half[1], kz * half[2]);
          const toward = corner.dot(direction);
          distance = Math.max(
            distance,
            toward + Math.abs(corner.dot(up)) / tanV,
            toward + Math.abs(corner.dot(right)) / tanH,
          );
        }
      }
    }
    distance *= 1.1; // breathing room, and space for the floating toolbars

    camera.position.copy(target).addScaledVector(direction, distance);
    camera.near = Math.max(0.01, distance / 200);
    camera.far = distance * 40;
    camera.updateProjectionMatrix();
    camera.lookAt(target);
    if (controls) {
      controls.target.copy(target);
      controls.update();
    }
    lastTarget.current = target;
    invalidate();
  }, [camera, controls, invalidate, width, height, cx, cy, cz, sx, sy, sz, hasCorner]);

  return null;
}

function useDotTexture() {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(32, 32, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    return new CanvasTexture(canvas);
  }, []);
}

/** Sparse round dots on the ground, fading out away from the piece. */
export function DottedFloor({
  center,
  y,
  radius,
  colorMode,
}: {
  center: Vec3;
  y: number;
  radius: number;
  colorMode: ColorMode;
}) {
  const texture = useDotTexture();
  const step = 0.3;
  // Snap the grid to the world so it does not slide while the piece grows.
  const ox = Math.round(center[0] / step) * step;
  const oz = Math.round(center[2] / step) * step;
  const span = Math.min(14, Math.max(3.6, radius * 3.2));

  const { positions, colors } = useMemo(() => {
    const pos: number[] = [];
    const col: number[] = [];
    const n = Math.ceil(span / step);
    for (let i = -n; i <= n; i += 1) {
      for (let j = -n; j <= n; j += 1) {
        const dx = i * step;
        const dz = j * step;
        const fade = 1 - Math.min(1, Math.hypot(dx, dz) / span);
        if (fade <= 0.02) continue;
        pos.push(ox + dx, y, oz + dz);
        col.push(1, 1, 1, Math.min(1, fade * 2.6));
      }
    }
    return { positions: new Float32Array(pos), colors: new Float32Array(col) };
  }, [ox, oz, y, span]);

  return (
    <points key={positions.length} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 4]} />
      </bufferGeometry>
      <pointsMaterial
        map={texture}
        color={colorMode === "colored" ? "#9a9693" : "#4f4b48"}
        size={0.05}
        sizeAttenuation
        vertexColors
        transparent
        alphaTest={0.02}
        depthWrite={false}
      />
    </points>
  );
}

/** Soft daylight: sky fill, one key light from the viewer's side, a faint rim. */
export function StudioLights({ center, radius }: { center: Vec3; radius: number }) {
  const [cx, cy, cz] = center;
  const r = Math.max(radius, 1);
  return (
    <>
      <hemisphereLight args={["#ffffff", "#7d7873", 1.55]} />
      <directionalLight position={[cx - r * 1.2, cy + r * 3, cz - r * 2.2]} intensity={1.75} />
      <directionalLight position={[cx + r * 3, cy + r * 1.2, cz - r * 0.6]} intensity={0.35} />
    </>
  );
}

/** Blurred contact shadow under the piece. Rendered once per layout. */
export function GroundShadow({
  center,
  y,
  size,
  layoutKey,
}: {
  center: Vec3;
  y: number;
  size: Vec3;
  layoutKey: string;
}) {
  const footprint = Math.max(size[0], size[2], 0.6);
  return (
    <ContactShadows
      key={layoutKey}
      position={[center[0], y + 0.001, center[2]]}
      scale={footprint * 2.6}
      far={Math.max(size[1], 0.4) + 0.3}
      blur={2.2}
      opacity={0.42}
      resolution={512}
      frames={1}
      color="#0b0a09"
    />
  );
}
