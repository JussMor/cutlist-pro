"use client";

import { Html, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useMemo } from "react";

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

import { designColors } from "@/lib/studio/materials";

import { PanelMesh } from "./PanelMesh";
import {
  CAMERA_FOV,
  CameraRig,
  DottedFloor,
  GroundShadow,
  StudioLights,
} from "./SceneEnvironment";

const CUTTABLE_ROLES = new Set<Box3D["role"]>([
  "deck",
  "side",
  "back",
  "door",
  "drawer-front",
  "drawer-side",
  "drawer-back",
  "drawer-bottom",
  "drawer-inner-front",
  "shelf",
  "divider-panel",
  "fixed-panel",
  "top",
]);

function formatCm(value: number) {
  return `${Math.round(value * 100)} cm`;
}

function roleLabel(box: Box3D) {
  if (box.role === "drawer-front") return "Frente";
  if (box.role === "drawer-side") return "Lateral x2";
  if (box.role === "drawer-back") return "Trasera";
  if (box.role === "drawer-bottom") return "Fondo";
  if (box.role === "drawer-inner-front") return "Frente int.";
  if (box.role === "side") return "Lateral";
  if (box.role === "deck") return "Tapa/Base";
  if (box.role === "shelf") return "Entrepanio";
  if (box.role === "back") return "Fondo";
  if (box.role === "door") return "Puerta";
  if (box.role === "divider-panel") return "Divisor";
  if (box.role === "fixed-panel") return "Panel";
  if (box.role === "top") return "Tapa";
  return "Pieza";
}

function panelFaceDimensions(box: Box3D): [number, number] {
  const [w, h, d] = box.size;
  if (box.role === "side" || box.role === "divider-panel") return [h, d];
  if (box.role === "deck" || box.role === "shelf" || box.role === "drawer-bottom") return [w, d];
  return [h, w];
}

function dimensionText(box: Box3D) {
  const [a, b] = panelFaceDimensions(box);
  return `${formatCm(a)} x ${formatCm(b)}`;
}

function isDrawerPart(box: Box3D) {
  return box.role.startsWith("drawer-");
}

function shouldLabelBox(box: Box3D, seenDrawerParts: Set<string>) {
  if (!CUTTABLE_ROLES.has(box.role)) return false;
  if (box.role === "drawer-inner-front") return false;
  if (isDrawerPart(box)) {
    const key = `${box.role}-${dimensionText(box)}`;
    if (seenDrawerParts.has(key)) return false;
    seenDrawerParts.add(key);
  }
  return true;
}

function DimensionLabel({ box }: { box: Box3D }) {
  const yOffset = Math.max(box.size[1] / 2 + 0.025, 0.04);
  return (
    <Html
      position={[box.pos[0], box.pos[1] + yOffset, box.pos[2]]}
      center
      distanceFactor={4.8}
      occlude={false}
      // Stay under the floating toolbar and its popover.
      zIndexRange={[5, 0]}
      style={{ pointerEvents: "none" }}
    >
      <div className="rounded border border-black/30 bg-black/70 px-1.5 py-1 text-center text-[10px] font-semibold leading-tight text-white shadow">
        <div className="whitespace-nowrap">{roleLabel(box)}</div>
        <div className="whitespace-nowrap text-[9px] font-medium text-[#e7e4df]">
          {dimensionText(box)}
        </div>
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
  onToggleBackPanel,
  onToggleBoard,
}: {
  doc: StudioDocument;
  mode: RenderMode;
  colorMode: ColorMode;
  onToggleBackPanel?: (key: string) => void;
  /** Long-press on any board in the exploded view removes it or puts it back. */
  onToggleBoard?: (key: string) => void;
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
    const laid = mode === "expanded" ? expandAssembly(all) : withoutRemovedBoards(doc, all);
    // Runs after a corner are built unfolded; place them around the corner here.
    return planAssembly(doc, laid).map(mirrorForView);
  }, [doc, mode]);

  // Boards that rest on nothing are drawn in red.
  const materialColors = useMemo(() => designColors(doc.materials), [doc.materials]);
  const unsupported = useMemo(
    () => new Set(findUnsupportedBoards(doc).map((b) => b.id)),
    [doc],
  );

  const labeledBoxes = useMemo(() => {
    if (mode !== "expanded") return [];
    const seenDrawerParts = new Set<string>();
    return boxes.filter(
      (box) =>
        !(box.key != null && removedSet.has(box.key)) &&
        shouldLabelBox(box, seenDrawerParts),
    );
  }, [boxes, mode, removedSet]);

  const bounds = useMemo(() => assemblyBounds(boxes), [boxes]);
  const radius = Math.max(...bounds.size, 0.6);
  const floorY = bounds.min[1];
  // The shadow is baked once; re-bake when the silhouette can have changed.
  const layoutKey = `${mode}:${boxes.length}:${bounds.size
    .map((v) => v.toFixed(3))
    .join("x")}`;

  return (
    <Canvas camera={{ fov: CAMERA_FOV, position: [3, 2, -3] }} dpr={[1, 2]} flat>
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
              onLongPress={
                // A removed board is restored by the same gesture; an intact
                // back keeps its own show/hide toggle.
                canToggleBoard && (isRemoved || key === null)
                  ? () => onToggleBoard(boardKey)
                  : key !== null && mode === "expanded" && onToggleBackPanel
                    ? () => onToggleBackPanel(key)
                    : undefined
              }
              isGhosted={isGhosted}
              isUnsupported={!isGhosted && unsupported.has(b.id)}
            />
          );
        })}
        {labeledBoxes.map((b) => (
          <DimensionLabel key={`dim-${b.id}`} box={b} />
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
