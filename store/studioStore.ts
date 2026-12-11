"use client";

import { create } from "zustand";

import {
  loadStudioDoc,
  saveStudioDoc,
  type StudioDocRecord,
} from "@/lib/api/client";
import { migrateStudioDocument } from "@/lib/studio/migrate";
import {
  applyStarter as applyStarterMut,
  setDoorFrame as setDoorFrameMut,
  type StarterKind,
} from "@/lib/studio/starters";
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
  setBoardsRemoved as setBoardsRemovedMut,
  toggleRemovedBoard as toggleRemovedBoardMut,
  setCellsFace as setCellsFaceMut,
  addDrawerBand as addDrawerBandMut,
  toggleSpanColumn as toggleSpanColumnMut,
  stepSpanLevel as stepSpanLevelMut,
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
  setBlockDoors as setBlockDoorsMut,
  toggleOpenJoint as toggleOpenJointMut,
  setJointGaps as setJointGapsMut,
  joinBoards as joinBoardsMut,
  separateBoards as separateBoardsMut,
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
import { previewBoardJoin } from "@/lib/studio/geometry";
import { canJoin, gapsOversizeCm } from "@/lib/studio/joins";

export type StudioTab = "design" | "cutlist";
export type RenderMode = "closed" | "open" | "expanded";
export type ColorMode = "colored" | "uncolored";


interface StudioState {
  doc: StudioDocument;
  activeTab: StudioTab;
  renderMode: RenderMode;
  colorMode: ColorMode;
  selection: string[]; // selected cell ids
  /** Designs to go back to, oldest first, and the ones undone since. */
  past: StudioDocument[];
  future: StudioDocument[];
  /** Counts undo and redo steps: fields that keep their own text re-read on it. */
  historyTick: number;
  undo: () => void;
  redo: () => void;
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
  /** Door pieces: put the inner frame on, or take it off. */
  setDoorFrame: (on: boolean) => void;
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
  /** Hide the given boards, or bring them back, in one step. */
  setBoardsRemoved: (keys: string[], removed: boolean) => void;
  /** Switch one carcass board of the selected blocks on or off. */
  setSelectionFace: (face: CellFace, on: boolean) => void;
  /** Add or remove the top, plinth or trim that runs across the piece. */
  toggleSpan: (kind: SpanKind) => void;
  updateSpan: (id: string, patch: Partial<Omit<StudioSpan, "id" | "kind">>) => void;
  /** Move a top board one block down (-1) or up (+1). */
  stepSpanLevel: (id: string, delta: number) => void;
  /** Take a column in or out of what a top covers. */
  toggleSpanColumn: (id: string, index: number) => void;
  /** Hang drawers under the top, above the knee block, and select them. */
  addDrawerBand: (cellId: string) => void;
  setSubGrid: (cellId: string, cols: number, rows: number) => void;
  toggleSubGridCell: (cellId: string, row: number, col: number) => void;
  toggleMergedDeck: (leftColId: string, rightColId: string, mi: number, j: number) => void;
  toggleSpanningFront: (colId: string, bottomCellId: string, topCellId: string) => void;
  /** Doors across two neighboring blocks: join them, or cut the set at that joint. */
  toggleWideJoint: (leftCellId: string, rightCellId: string) => void;
  setWideFront: (id: string, patch: { doors?: number; first?: number | null }) => void;
  removeWideFront: (id: string) => void;
  /** Doors of one block: two or more split it under each joint; one goes back to its own door. */
  setBlockDoors: (cellId: string, doors: number) => void;
  toggleOpenJoint: (leftColId: string, rightColId: string) => void;
  /** Joined columns: one body over the gaps, or each part on its own. */
  setJointGaps: (leftColId: string, rightColId: string, include: boolean) => void;
  /** Join two boards into one in the exploded view; refused when they cannot be one. */
  joinBoards: (a: string, b: string) => void;
  /** Separate a joined board ("join:…") into its two boards. */
  separateBoards: (joinedKey: string) => void;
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

// ── Undo and redo ────────────────────────────────────────────────────────────
// Every change to the design keeps the design it replaced. The name of the
// project and its saved cut result are not design: they are never undone.
const HISTORY_LIMIT = 100;
/** Changes closer together than this are one step: typing "130" is one undo. */
const HISTORY_MERGE_MS = 350;
const NOT_DESIGN = new Set(["title", "updatedAt", "optimization"]);
let restoring = false;
let lastHistoryAt = 0;

function designChanged(a: StudioDocument, b: StudioDocument): boolean {
  const x = a as unknown as Record<string, unknown>;
  const y = b as unknown as Record<string, unknown>;
  for (const key of new Set([...Object.keys(x), ...Object.keys(y)])) {
    if (!NOT_DESIGN.has(key) && x[key] !== y[key]) return true;
  }
  return false;
}

function stepHistory(
  set: (patch: Partial<StudioState>) => void,
  get: () => StudioState,
  direction: "undo" | "redo",
): void {
  const { past, future, doc, selection, historyTick } = get();
  const target = direction === "undo" ? past[past.length - 1] : future[0];
  if (!target) return;
  const cellIds = new Set(target.columns.flatMap((c) => c.cells.map((cell) => cell.id)));
  restoring = true;
  try {
    set({
      doc: { ...target, title: doc.title, optimization: doc.optimization, updatedAt: Date.now() },
      past: direction === "undo" ? past.slice(0, -1) : [...past, doc],
      future: direction === "undo" ? [doc, ...future] : future.slice(1),
      selection: selection.filter((id) => cellIds.has(id)),
      activeSpan: null,
      activeRun: null,
      historyTick: historyTick + 1,
    });
  } finally {
    restoring = false;
  }
}

export const useStudioStore = create<StudioState>((set, get) => ({
  doc: createStudioDocument(),
  activeTab: "design",
  renderMode: "open",
  colorMode: "colored",
  selection: [],
  past: [],
  future: [],
  historyTick: 0,
  undo: () => stepHistory(set, get, "undo"),
  redo: () => stepHistory(set, get, "redo"),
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
  setDoorFrame: (on) => set((s) => ({ doc: setDoorFrameMut(s.doc, on) })),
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

  // A new block comes selected: its sizes and options are one tap closer.
  addColumn: (atIndex) =>
    set((s) => {
      const doc = addColumnMut(s.doc, atIndex);
      const before = new Set(s.doc.columns.map((c) => c.id));
      const added = doc.columns.find((c) => !before.has(c.id));
      return { doc, selection: added?.cells[0] ? [added.cells[0].id] : s.selection, activeSpan: null };
    }),
  addCellToColumn: (columnId, atIndex) =>
    set((s) => {
      const doc = addCellMut(s.doc, columnId, atIndex);
      const before = new Set(s.doc.columns.flatMap((c) => c.cells.map((cell) => cell.id)));
      const added = doc.columns.flatMap((c) => c.cells).find((cell) => !before.has(cell.id));
      return { doc, selection: added ? [added.id] : s.selection, activeSpan: null };
    }),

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
  setBoardsRemoved: (keys, removed) =>
    set((s) => ({ doc: setBoardsRemovedMut(s.doc, keys, removed) })),
  toggleRemovedBoard: (key) =>
    set((s) => ({ doc: toggleRemovedBoardMut(s.doc, key) })),
  setSelectionFace: (face, on) =>
    set((s) => ({ doc: setCellsFaceMut(s.doc, s.selection, face, on) })),
  toggleSpan: (kind) => set((s) => ({ doc: toggleSpanMut(s.doc, kind) })),
  updateSpan: (id, patch) => set((s) => ({ doc: updateSpanMut(s.doc, id, patch) })),
  stepSpanLevel: (id, delta) => set((s) => ({ doc: stepSpanLevelMut(s.doc, id, delta) })),
  toggleSpanColumn: (id, index) => set((s) => ({ doc: toggleSpanColumnMut(s.doc, id, index) })),
  addDrawerBand: (cellId) =>
    set((s) => {
      const next = addDrawerBandMut(s.doc, cellId);
      return next.cellId ? { doc: next.doc, selection: [next.cellId] } : {};
    }),
  setSubGrid: (cellId, cols, rows) =>
    set((s) => ({ doc: setSubGridMut(s.doc, cellId, cols, rows) })),
  toggleSubGridCell: (cellId, row, col) =>
    set((s) => ({ doc: toggleSubGridCellMut(s.doc, cellId, row, col) })),
  // A join that would make a board bigger than the sheet is not made.
  toggleMergedDeck: (leftColId, rightColId, mi, j) =>
    set((s) =>
      mi === 0 && j === 0 && !canJoin(s.doc, "floor", leftColId, rightColId)
        ? {}
        : { doc: toggleMergedDeckMut(s.doc, leftColId, rightColId, mi, j) },
    ),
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
  setBlockDoors: (cellId, doors) => set((s) => ({ doc: setBlockDoorsMut(s.doc, cellId, doors) })),
  toggleOpenJoint: (leftColId, rightColId) =>
    set((s) =>
      canJoin(s.doc, "group", leftColId, rightColId)
        ? { doc: toggleOpenJointMut(s.doc, leftColId, rightColId) }
        : {},
    ),
  setJointGaps: (leftColId, rightColId, include) =>
    set((s) =>
      include && gapsOversizeCm(s.doc, leftColId, rightColId) != null
        ? {}
        : { doc: setJointGapsMut(s.doc, leftColId, rightColId, include) },
    ),
  joinBoards: (a, b) =>
    set((s) => (previewBoardJoin(s.doc, a, b).ok ? { doc: joinBoardsMut(s.doc, a, b) } : {})),
  separateBoards: (joinedKey) => set((s) => ({ doc: separateBoardsMut(s.doc, joinedKey) })),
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

useStudioStore.subscribe((state, prev) => {
  if (state.doc === prev.doc || restoring) return;
  // Another project: its history starts empty.
  if (state.doc.id !== prev.doc.id) {
    if (state.past.length > 0 || state.future.length > 0) {
      useStudioStore.setState({ past: [], future: [] });
    }
    return;
  }
  if (!designChanged(state.doc, prev.doc)) return;
  const now = Date.now();
  const sameStep = state.past.length > 0 && now - lastHistoryAt < HISTORY_MERGE_MS;
  lastHistoryAt = now;
  if (sameStep && state.future.length === 0) return;
  useStudioStore.setState({
    past: sameStep ? state.past : [...state.past, prev.doc].slice(-HISTORY_LIMIT),
    future: [],
  });
});
