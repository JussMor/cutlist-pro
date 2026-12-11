"use client";

import { Html, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";

import { hasTurns, type StudioDocument } from "@/lib/studio/document";
import { findUnsupportedBoards } from "@/lib/studio/checks";
import {
  assemblyBounds,
  type Box3D,
  buildAssembly,
  planAssembly,
  withoutRemovedBoards,
  expandAssembly,
} from "@/lib/studio/geometry";
import type { ColorMode, RenderMode } from "@/store/studioStore";

// The 2D facade editor lays columns out left→right with increasing x. A 3D
// *front* view (the camera sits in front of the doors, on −z) naturally mirrors
// x on screen, so a column added on the right showed up on the left. Mirror the
// built geometry across x for display only — geometry.ts stays the single
// source of truth for the despiece. Negating pos.x and the y-rotation yields a
// correctly-wound box (no inverted normals), and assemblyBounds/camera/floor
// all consume the mirrored boxes so framing stays centered.
function mirrorForView(b: Box3D): Box3D {
  return {
    ...b,
    pos: [-b.pos[0], b.pos[1], b.pos[2]],
    rotation: b.rotation
      ? [b.rotation[0], -b.rotation[1], b.rotation[2]]
      : b.rotation,
    yaw: b.yaw != null ? -b.yaw : b.yaw,
  };
}

import { computeDespiece } from "@/lib/studio/despiece";
import { designColors } from "@/lib/studio/materials";
import { measureLabels, type MeasureLabel } from "@/lib/studio/measureLabels";

import { PanelMesh } from "./PanelMesh";
import {
  CAMERA_FOV,
  CameraRig,
  DottedFloor,
  GroundShadow,
  StudioLights,
} from "./SceneEnvironment";

/** One small tag on a board: cut-list badge, measures, and how many there are. */
function MeasureTag({ label }: { label: MeasureLabel }) {
  return (
    <Html
      position={label.box.pos}
      center
      occlude={false}
      // Stay under the floating toolbar and its popover.
      zIndexRange={[5, 0]}
      style={{ pointerEvents: "none" }}
    >
      <div
        data-testid="measure-tag"
        className="measure-tag flex items-center gap-1 rounded-full bg-[#161514]/75 py-0.5 pr-2 pl-1 text-[10px] leading-none whitespace-nowrap text-[#f2efea] tabular-nums backdrop-blur-[2px]"
      >
        <span className="rounded-full bg-[#f2efea] px-1 py-0.5 text-[9px] font-bold text-[#161514]">
          {label.badge}
        </span>
        <span>{label.text}</span>
        {label.qty > 1 && <span className="font-semibold text-[#ffb800]">×{label.qty}</span>}
      </div>
    </Html>
  );
}

/** Stable key that survives column/cell reordering within the same document. */
function backPanelKey(box: Box3D, doc: StudioDocument): string | null {
  // Grouped back panel spans two adjacent columns
  if (box.meta?.columnRight != null) {
    const ciL = box.meta.column;
    const ciR = box.meta.columnRight;
    const mi = box.meta.module;
    if (ciL == null || mi == null) return null;
    const colL = doc.columns[ciL];
    const colR = doc.columns[ciR];
    if (!colL || !colR) return null;
    return `grouped/${colL.id}/${colR.id}/m${mi}`;
  }
  // Individual back panel
  const ci = box.meta?.column;
  const idx = box.meta?.cell;
  if (ci == null || idx == null) return null;
  const col = doc.columns[ci];
  const cell = col?.cells[idx];
  if (!col || !cell) return null;
  return `${col.id}/${cell.id}`;
}

export default function Scene({
  doc,
  mode,
  colorMode,
  showMeasures,
  onToggleBackPanel,
  onToggleBoard,
  pickedKeys,
  onPickBoard,
}: {
  doc: StudioDocument;
  mode: RenderMode;
  colorMode: ColorMode;
  /** Measure tags on the boards of the exploded view. */
  showMeasures: boolean;
  onToggleBackPanel?: (key: string) => void;
  /** Long-press on any board in the exploded view removes it or puts it back. */
  onToggleBoard?: (key: string) => void;
  /** Boards picked to be joined (exploded view). */
  pickedKeys?: string[];
  /** A tap on a board picks it; a tap on nothing (null) lets go of the picks. */
  onPickBoard?: (key: string | null) => void;
}) {
  const hiddenSet = useMemo(
    () => new Set(doc.globals.hiddenBackPanels ?? []),
    [doc.globals.hiddenBackPanels],
  );

  const removedSet = useMemo(
    () => new Set(doc.globals.removedBoards ?? []),
    [doc.globals.removedBoards],
  );

  const boxes = useMemo(() => {
    // Expanded shows the cabinet disassembled with the doors flat (closed), so
    // it builds closed geometry and then explodes it; only "open" swings doors.
    const all = buildAssembly(doc, mode === "open" ? "open" : "closed");
    // Removed boards stay visible (ghosted) only in the exploded view, where
    // they can be put back; the assembled views show the piece as built.
    // Runs after a corner are built unfolded; place them around the corner here.
    const placed = planAssembly(doc, mode === "expanded" ? all : withoutRemovedBoards(doc, all));
    // The piece comes apart as it stands in the room, corners included.
    return (mode === "expanded" ? expandAssembly(placed) : placed).map(mirrorForView);
  }, [doc, mode]);

  // Identical pieces (cutSetup.copies) stand side by side, so what is cut is
  // what is seen. Only the first one is edited; the others follow it.
  const copies = useMemo(() => {
    const n = Math.max(1, Math.min(50, Math.floor(doc.cutSetup?.copies ?? 1)));
    if (n === 1 || boxes.length === 0) return [];
    const one = assemblyBounds(boxes);
    const step = one.size[0] + 0.2;
    return Array.from({ length: n - 1 }, (_, i) =>
      boxes.map((b): Box3D => ({ ...b, id: `${b.id}@copy${i + 1}`, pos: [b.pos[0] + step * (i + 1), b.pos[1], b.pos[2]] })),
    ).flat();
  }, [boxes, doc.cutSetup?.copies]);

  // Boards that rest on nothing are drawn in red.
  const materialColors = useMemo(() => designColors(doc.materials), [doc.materials]);
  const unsupported = useMemo(
    () => new Set(findUnsupportedBoards(doc).map((b) => b.id)),
    [doc],
  );

  const bounds = useMemo(() => assemblyBounds([...boxes, ...copies]), [boxes, copies]);

  // Measure tags of the exploded view: one per cut-list part, faded boards left out.
  const labels = useMemo(() => {
    if (mode !== "expanded" || !showMeasures) return [];
    return measureLabels(boxes, computeDespiece(doc).panels, bounds.center, (box) => {
      if (box.key != null && removedSet.has(box.key)) return true;
      const backKey = box.role === "back" ? backPanelKey(box, doc) : null;
      return backKey !== null && hiddenSet.has(backKey);
    });
  }, [boxes, bounds.center, doc, hiddenSet, mode, removedSet, showMeasures]);
  // The first build rises from the floor up: each board waits by its height.
  // After that a new board drops in at once.
  const firstBuild = useRef(true);
  useEffect(() => {
    firstBuild.current = false;
  }, []);
  const riseDelay = (box: Box3D) =>
    firstBuild.current
      ? 0.05 + 0.4 * Math.min(1, Math.max(0, (box.pos[1] - bounds.min[1]) / Math.max(bounds.size[1], 0.01)))
      : 0;
  const radius = Math.max(...bounds.size, 0.6);
  // The floor stays at the floor: a piece hung on the wall is drawn in the air.
  const floorY = Math.min(0, bounds.min[1]);
  // The shadow is baked once; re-bake when the silhouette can have changed.
  const layoutKey = `${mode}:${boxes.length}:${bounds.size
    .map((v) => v.toFixed(3))
    .join("x")}`;

  return (
    <Canvas
      camera={{ fov: CAMERA_FOV, position: [3, 2, -3] }}
      dpr={[1, 2]}
      flat
      onPointerMissed={(e) => {
        if (onPickBoard && e.type === "click") onPickBoard(null);
      }}
    >
      <color
        attach="background"
        args={[colorMode === "colored" ? "#4f4c4c" : "#1c1b1a"]}
      />
      <StudioLights center={bounds.center} radius={radius} />
      <group>
        {boxes.map((b) => {
          const key = b.role === "back" ? backPanelKey(b, doc) : null;
          const boardKey = b.key;
          const isRemoved = boardKey != null && removedSet.has(boardKey);
          const isGhosted = isRemoved || (key !== null && hiddenSet.has(key));
          const canToggleBoard =
            mode === "expanded" && onToggleBoard != null && boardKey != null;
          return (
            <PanelMesh
              key={b.id}
              box={b}
              colorMode={colorMode}
              materialColor={materialColors?.box(b)}
              enterDelay={riseDelay(b)}
              onLongPress={
                // A removed board is restored by the same gesture; an intact
                // back keeps its own show/hide toggle.
                canToggleBoard && (isRemoved || key === null)
                  ? () => onToggleBoard(boardKey)
                  : key !== null && mode === "expanded" && onToggleBackPanel
                    ? () => onToggleBackPanel(key)
                    : undefined
              }
              onTap={canToggleBoard && !isGhosted && onPickBoard ? () => onPickBoard(boardKey) : undefined}
              isSelected={boardKey != null && (pickedKeys ?? []).includes(boardKey)}
              isGhosted={isGhosted}
              isUnsupported={!isGhosted && unsupported.has(b.id)}
            />
          );
        })}
        {copies.map((b) => (
          <PanelMesh
            key={b.id}
            box={b}
            colorMode={colorMode}
            materialColor={materialColors?.box(b)}
            enterDelay={riseDelay(b)}
          />
        ))}
        {labels.map((label) => (
          <MeasureTag key={`dim-${label.box.id}`} label={label} />
        ))}
      </group>
      <GroundShadow
        center={bounds.center}
        y={floorY}
        size={bounds.size}
        layoutKey={layoutKey}
      />
      <DottedFloor
        center={bounds.center}
        y={floorY - 0.003}
        radius={radius}
        colorMode={colorMode}
      />
      <OrbitControls makeDefault enableDamping maxPolarAngle={Math.PI * 0.52} />
      <CameraRig center={bounds.center} size={bounds.size} hasCorner={hasTurns(doc)} />
    </Canvas>
  );
}
