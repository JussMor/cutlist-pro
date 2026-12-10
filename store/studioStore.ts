"use client";

import { create } from "zustand";

import {
  loadStudioDoc,
  saveStudioDoc,
  type StudioDocRecord,
} from "@/lib/api/client";
import { migrateStudioDocument } from "@/lib/studio/migrate";
import { applyStarter as applyStarterMut, type StarterKind } from "@/lib/studio/starters";
import type { PanelRoleStudio } from "@/lib/studio/despiece";
import {
  setGroupMaterial as setGroupMaterialMut,
  setMainMaterial as setMainMaterialMut,
  setPartMaterial as setPartMaterialMut,
  type SheetRef,
} from "@/lib/studio/materials";
import {
  addCell as addCellMut,
  addColumn as addColumnMut,
  addManualPanel as addManualPanelMut,
  columnIdOfCell,
  createStudioDocument,
  deleteCells as deleteCellsMut,
  deleteManualPanel as deleteManualPanelMut,
  isValidStudioTitle,
  normalizeStudioTitle,
  setGlobals as setGlobalsMut,
  setSubGrid as setSubGridMut,
  toggleCellActive as toggleCellActiveMut,
  toggleRemovedBoard as toggleRemovedBoardMut,
  setCellsFace as setCellsFaceMut,
  toggleSpan as toggleSpanMut,
  setPlanShape as setPlanShapeMut,
  setRunDepth as setRunDepthMut,
  setRunWidth as setRunWidthMut,
  updateSpan as updateSpanMut,
  toggleMergedDeck as toggleMergedDeckMut,
  toggleNoCarcass as toggleNoCarcassMut,
  toggleColumnTurn as toggleColumnTurnMut,
  setTotalWidth as setTotalWidthMut,
  toggleSpanningFront as toggleSpanningFrontMut,
  toggleWideJoint as toggleWideJointMut,
  wideFrontRows,
  setWideFront as setWideFrontMut,
  removeWideFront as removeWideFrontMut,
  toggleOpenJoint as toggleOpenJointMut,
  toggleSubGridCell as toggleSubGridCellMut,
  updateBandingOverride as updateBandingOverrideMut,
  updateCells as updateCellsMut,
  updateColumnWidth,
  updateManualPanel as updateManualPanelMut,
  MAX_MODULE_HEIGHT_CM,
  type CellFace,
  type CellPatch,
  type PlanShape,
  type SpanKind,
  type StudioSpan,
  type ManualPanel,
  type StudioColumn,
  type StudioDocument,
  type StudioGlobals,
  DEFAULT_CUT_SETUP,
  type CutSetup,
  type MaterialGroup,
  type SavedOptimization,
} from "@/lib/studio/document";

export type StudioTab = "design" | "cutlist";
export type RenderMode = "closed" | "open" | "expanded";
export type ColorMode = "colored" | "uncolored";


interface StudioState {
  doc: StudioDocument;
  activeTab: StudioTab;
  renderMode: RenderMode;
  colorMode: ColorMode;
  selection: string[]; // selected cell ids
  /** The whole-piece board (top, plinth, frame) whose sizes are open. */
  activeSpan: SpanKind | null;
  /** The side of the piece (see columnRuns) whose sizes are open. */
  activeRun: number | null;
  saving: boolean;
  publishedAt?: number;

  setActiveTab: (tab: StudioTab) => void;
  setRenderMode: (mode: RenderMode) => void;
  setColorMode: (mode: ColorMode) => void;
  /** Measure tags on the exploded 3D view. */
  showMeasures: boolean;
  setShowMeasures: (show: boolean) => void;
  /** Fill the empty piece with a one-tap starting point. */
  applyStarter: (kind: StarterKind) => void;
  setTitle: (title: string) => void;


  setSelection: (ids: string[]) => void;
  toggleSelect: (id: string, additive: boolean) => void;
  clearSelection: () => void;
  selectSpan: (kind: SpanKind | null) => void;
  selectRun: (index: number | null) => void;
  setPlanShape: (shape: PlanShape) => void;
  setRunDepth: (index: number, depth: number) => void;
  setRunWidth: (index: number, width: number) => void;

  addColumn: (atIndex?: number) => void;
  addCellToColumn: (columnId: string, atIndex?: number) => void;
  patchSelection: (patch: CellPatch) => void;
  setSelectionWidth: (width: number) => void;
  deleteSelection: () => void;
  setGlobals: (patch: Partial<StudioGlobals>) => void;

  addManualPanel: (panel: Omit<ManualPanel, "id">) => void;
  updateManualPanel: (id: string, patch: Partial<Omit<ManualPanel, "id">>) => void;
  deleteManualPanel: (id: string) => void;
  updateBandingOverride: (panelKey: string, banding: { top: boolean; bottom: boolean; left: boolean; right: boolean }) => void;
  /** Melamine of the whole piece, of one group, or of one part; null = follow again. */
  setMainMaterial: (sheet: SheetRef | null) => void;
  setGroupMaterial: (group: MaterialGroup, sheet: SheetRef | null) => void;
  setPartMaterial: (key: string, role: PanelRoleStudio | null, sheet: SheetRef | null) => void;
  setCutSetup: (patch: Partial<CutSetup>) => void;
  setOptimization: (optimization: SavedOptimization | undefined) => void;
  toggleCellActive: (cellId: string) => void;
  /** Remove one generated board (Box3D.key), or put it back. */
  toggleRemovedBoard: (key: string) => void;
  /** Switch one carcass board of the selected blocks on or off. */
  setSelectionFace: (face: CellFace, on: boolean) => void;
  /** Add or remove the top, plinth or trim that runs across the piece. */
  toggleSpan: (kind: SpanKind) => void;
  updateSpan: (id: string, patch: Partial<Omit<StudioSpan, "id" | "kind">>) => void;
  setSubGrid: (cellId: string, cols: number, rows: number) => void;
  toggleSubGridCell: (cellId: string, row: number, col: number) => void;
  toggleMergedDeck: (leftColId: string, rightColId: string, mi: number, j: number) => void;
  toggleSpanningFront: (colId: string, bottomCellId: string, topCellId: string) => void;
  /** Doors across two neighboring blocks: join them, or cut the set at that joint. */
  toggleWideJoint: (leftCellId: string, rightCellId: string) => void;
  setWideFront: (id: string, patch: { doors?: number; first?: number | null }) => void;
  removeWideFront: (id: string) => void;
  toggleOpenJoint: (leftColId: string, rightColId: string) => void;
  toggleNoCarcass: (colId: string) => void;
  /** Put a corner before this column, or take it away. */
  toggleColumnTurn: (colId: string) => void;
  /** Fit all columns to an outer width in cm. */
  setTotalWidth: (width: number) => void;

  /** Replaces the working document with a blank one (not persisted until save). */
  newDocument: (title?: string) => void;
  /** Resolves false when the document no longer exists on the server. */
  load: (id: string) => Promise<boolean>;
  /** Rejects with StudioTitleRequiredError while the project has no real name. */
  save: () => Promise<string>;
  publish: () => Promise<string>;
}

/** Thrown by save/publish when the project has no name (empty or "untitled"). */
export class StudioTitleRequiredError extends Error {
  constructor() {
    super("El proyecto necesita un nombre");
    this.name = "StudioTitleRequiredError";
  }
}

const ACTIVE_STUDIO_DOC_KEY = "cutlist-pro:active-studio-doc-id";
/** Whether the exploded view shows its measure tags; kept on this device. */
export const SHOW_MEASURES_KEY = "cutlist-pro:show-measures";

export function getActiveStudioDocId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_STUDIO_DOC_KEY);
}

function setActiveStudioDocId(id: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ACTIVE_STUDIO_DOC_KEY, id);
}

function clearActiveStudioDocId() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ACTIVE_STUDIO_DOC_KEY);
}

function selectedColumnIds(doc: StudioDocument, selection: string[]): string[] {
  const ids = new Set<string>();
  for (const cellId of selection) {
    const colId = columnIdOfCell(doc, cellId);
    if (colId) ids.add(colId);
  }
  return Array.from(ids);
}

export const useStudioStore = create<StudioState>((set, get) => ({
  doc: createStudioDocument(),
  activeTab: "design",
  renderMode: "open",
  colorMode: "colored",
  selection: [],
  activeSpan: null, activeRun: null,
  saving: false,

  setActiveTab: (activeTab) => set({ activeTab }),
  setRenderMode: (renderMode) => set({ renderMode }),
  setColorMode: (colorMode) => set({ colorMode }),
  showMeasures: true,
  setShowMeasures: (showMeasures) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SHOW_MEASURES_KEY, showMeasures ? "1" : "0");
    }
    set({ showMeasures });
  },
  applyStarter: (kind) =>
    set((s) => ({ doc: applyStarterMut(s.doc, kind), selection: [], activeSpan: null, activeRun: null })),
  setTitle: (title) =>
    set((s) => ({ doc: { ...s.doc, title, updatedAt: Date.now() } })),

  setSelection: (selection) => set({ selection, activeSpan: null, activeRun: null }),
  toggleSelect: (id, additive) =>
    set((s) => {
      // Blocks under one set of doors are one compartment: picked together.
      const row = wideFrontRows(s.doc).find((r) => r.cells.some((c) => c.id === id));
      const ids = row ? row.cells.map((c) => c.id) : [id];
      if (!additive) return { selection: ids, activeSpan: null, activeRun: null };
      return s.selection.includes(id)
        ? { selection: s.selection.filter((x) => !ids.includes(x)), activeSpan: null, activeRun: null }
        : { selection: [...new Set([...s.selection, ...ids])], activeSpan: null, activeRun: null };
    }),
  clearSelection: () => set({ selection: [], activeSpan: null, activeRun: null }),
  selectSpan: (activeSpan) => set({ activeSpan, activeRun: null, selection: [] }),
  selectRun: (activeRun) => set({ activeRun, activeSpan: null, selection: [] }),
  setPlanShape: (shape) =>
    set((s) => ({
      doc: setPlanShapeMut(s.doc, shape),
      activeRun: null,
      activeSpan: null,
      selection: [],
    })),
  setRunDepth: (index, depth) => set((s) => ({ doc: setRunDepthMut(s.doc, index, depth) })),
  setRunWidth: (index, width) => set((s) => ({ doc: setRunWidthMut(s.doc, index, width) })),

  addColumn: (atIndex) => set((s) => ({ doc: addColumnMut(s.doc, atIndex) })),
  addCellToColumn: (columnId, atIndex) =>
    set((s) => ({ doc: addCellMut(s.doc, columnId, atIndex) })),

  patchSelection: (patch) => {
    const clamped =
      patch.height !== undefined
        ? { ...patch, height: Math.min(patch.height, MAX_MODULE_HEIGHT_CM) }
        : patch;
    set((s) => ({ doc: updateCellsMut(s.doc, s.selection, clamped) }));
  },
  setSelectionWidth: (width) =>
    set((s) => ({
      doc: updateColumnWidth(s.doc, selectedColumnIds(s.doc, s.selection), width),
    })),
  deleteSelection: () =>
    set((s) => ({
      doc: deleteCellsMut(s.doc, s.selection),
      selection: [],
    })),
  setGlobals: (patch) => set((s) => ({ doc: setGlobalsMut(s.doc, patch) })),

  addManualPanel: (panel) =>
    set((s) => ({ doc: addManualPanelMut(s.doc, panel) })),
  updateManualPanel: (id, patch) =>
    set((s) => ({ doc: updateManualPanelMut(s.doc, id, patch) })),
  deleteManualPanel: (id) =>
    set((s) => ({ doc: deleteManualPanelMut(s.doc, id) })),
  updateBandingOverride: (panelKey, banding) =>
    set((s) => ({ doc: updateBandingOverrideMut(s.doc, panelKey, banding) })),
  // A chosen melamine shows at once: the design switches to its material look.
  setMainMaterial: (sheet) =>
    set((s) => ({ doc: setMainMaterialMut(s.doc, sheet), colorMode: "uncolored" })),
  setGroupMaterial: (group, sheet) =>
    set((s) => ({ doc: setGroupMaterialMut(s.doc, group, sheet), colorMode: "uncolored" })),
  setPartMaterial: (key, role, sheet) =>
    set((s) => ({ doc: setPartMaterialMut(s.doc, key, role, sheet), colorMode: "uncolored" })),
  setCutSetup: (patch) =>
    set((s) => ({
      doc: {
        ...s.doc,
        cutSetup: { ...DEFAULT_CUT_SETUP, ...(s.doc.cutSetup ?? {}), ...patch },
        updatedAt: Date.now(),
      },
    })),
  setOptimization: (optimization) =>
    set((s) => ({ doc: { ...s.doc, optimization, updatedAt: Date.now() } })),
  toggleCellActive: (cellId) =>
    set((s) => ({ doc: toggleCellActiveMut(s.doc, cellId) })),
  toggleRemovedBoard: (key) =>
    set((s) => ({ doc: toggleRemovedBoardMut(s.doc, key) })),
  setSelectionFace: (face, on) =>
    set((s) => ({ doc: setCellsFaceMut(s.doc, s.selection, face, on) })),
  toggleSpan: (kind) => set((s) => ({ doc: toggleSpanMut(s.doc, kind) })),
  updateSpan: (id, patch) => set((s) => ({ doc: updateSpanMut(s.doc, id, patch) })),
  setSubGrid: (cellId, cols, rows) =>
    set((s) => ({ doc: setSubGridMut(s.doc, cellId, cols, rows) })),
  toggleSubGridCell: (cellId, row, col) =>
    set((s) => ({ doc: toggleSubGridCellMut(s.doc, cellId, row, col) })),
  toggleMergedDeck: (leftColId, rightColId, mi, j) =>
    set((s) => ({ doc: toggleMergedDeckMut(s.doc, leftColId, rightColId, mi, j) })),
  toggleSpanningFront: (colId, bottomCellId, topCellId) =>
    set((s) => ({ doc: toggleSpanningFrontMut(s.doc, colId, bottomCellId, topCellId) })),
  toggleWideJoint: (leftCellId, rightCellId) =>
    set((s) => {
      const doc = toggleWideJointMut(s.doc, leftCellId, rightCellId);
      if (doc === s.doc) return {};
      // Keep in hand the row the first block ends up in (or that block alone).
      const row = wideFrontRows(doc).find((r) => r.cells.some((c) => c.id === leftCellId));
      return { doc, selection: row ? row.cells.map((c) => c.id) : [leftCellId] };
    }),
  setWideFront: (id, patch) => set((s) => ({ doc: setWideFrontMut(s.doc, id, patch) })),
  removeWideFront: (id) => set((s) => ({ doc: removeWideFrontMut(s.doc, id) })),
  toggleOpenJoint: (leftColId, rightColId) =>
    set((s) => ({ doc: toggleOpenJointMut(s.doc, leftColId, rightColId) })),
  toggleNoCarcass: (colId) =>
    set((s) => ({ doc: toggleNoCarcassMut(s.doc, colId) })),
  toggleColumnTurn: (colId) =>
    set((s) => ({ doc: toggleColumnTurnMut(s.doc, colId) })),
  setTotalWidth: (width) => set((s) => ({ doc: setTotalWidthMut(s.doc, width) })),

  newDocument: (title) =>
    set(() => {
      clearActiveStudioDocId();
      return {
        doc: createStudioDocument(title),
        selection: [],
        activeSpan: null, activeRun: null,
        publishedAt: undefined,
      };
    }),

  load: async (id) => {
    const record = await loadStudioDoc(id);
    if (!record) {
      // Deleted elsewhere: stop /studio from bouncing back to a dead id.
      if (getActiveStudioDocId() === id) clearActiveStudioDocId();
      return false;
    }
    const doc = migrateStudioDocument({
      ...record.document,
      manualPanels: record.document.manualPanels ?? [],
    });
    set({
      doc,
      publishedAt: record.publishedAt,
      selection: [],
      activeSpan: null, activeRun: null,
      // A project with chosen melamine opens showing it.
      ...(doc.materials ? { colorMode: "uncolored" as const } : {}),
    });
    setActiveStudioDocId(doc.id);
    return true;
  },

  save: async () => {
    if (!isValidStudioTitle(get().doc.title)) throw new StudioTitleRequiredError();
    set({ saving: true });
    try {
      const state = get();
      await saveStudioDoc(toRecord(state));
      const { doc } = state;
      setActiveStudioDocId(doc.id);
      return doc.id;
    } finally {
      set({ saving: false });
    }
  },

  publish: async () => {
    if (!isValidStudioTitle(get().doc.title)) throw new StudioTitleRequiredError();
    const publishedAt = Date.now();
    set({ saving: true, publishedAt });
    try {
      const state = { ...get(), publishedAt };
      await saveStudioDoc(toRecord(state));
      const { doc } = state;
      setActiveStudioDocId(doc.id);
      return doc.id;
    } finally {
      set({ saving: false });
    }
  },
}));

function toRecord(state: StudioState): StudioDocRecord {
  const now = Date.now();
  const document: StudioDocument = {
    ...state.doc,
    title: normalizeStudioTitle(state.doc.title),
    updatedAt: now,
  };
  return {
    id: document.id,
    title: document.title,
    document,
    publishedAt: state.publishedAt,
  };
}

export type { StudioColumn };
