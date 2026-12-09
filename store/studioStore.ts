"use client";

import { create } from "zustand";

import {
  loadStudioDoc,
  saveStudioDoc,
  type StudioDocRecord,
} from "@/lib/api/client";
import {
  DESK_DEFAULTS,
  DOOR_DEFAULTS,
  COLUMN_DEFAULTS,
  type DeskConfig,
  type DoorConfig,
  type ColumnConfig,
} from "@/lib/studio/furnitureGeometry";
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
  updateSpan as updateSpanMut,
  toggleMergedDeck as toggleMergedDeckMut,
  toggleNoCarcass as toggleNoCarcassMut,
  toggleSpanningFront as toggleSpanningFrontMut,
  toggleOpenJoint as toggleOpenJointMut,
  toggleSubGridCell as toggleSubGridCellMut,
  updateBandingOverride as updateBandingOverrideMut,
  updateCells as updateCellsMut,
  updateColumnWidth,
  updateManualPanel as updateManualPanelMut,
  MAX_MODULE_HEIGHT_CM,
  type CellFace,
  type CellPatch,
  type SpanKind,
  type StudioSpan,
  type ManualPanel,
  type StudioFurnitureMode,
  type StudioColumn,
  type StudioDocument,
  type StudioGlobals,
} from "@/lib/studio/document";

export type StudioTab = "design" | "cutlist";
export type RenderMode = "closed" | "open" | "expanded";
export type ColorMode = "colored" | "uncolored";
export type FurnitureMode = StudioFurnitureMode;

export type { DeskConfig, DoorConfig, ColumnConfig };

interface StudioState {
  doc: StudioDocument;
  activeTab: StudioTab;
  renderMode: RenderMode;
  colorMode: ColorMode;
  furnitureMode: FurnitureMode;
  selection: string[]; // selected cell ids
  saving: boolean;
  publishedAt?: number;

  setActiveTab: (tab: StudioTab) => void;
  setRenderMode: (mode: RenderMode) => void;
  setColorMode: (mode: ColorMode) => void;
  setFurnitureMode: (mode: FurnitureMode) => void;
  setTitle: (title: string) => void;

  deskConfig: DeskConfig;
  doorConfig: DoorConfig;
  columnConfig: ColumnConfig;
  setDeskConfig: (cfg: DeskConfig) => void;
  setDoorConfig: (cfg: DoorConfig) => void;
  setColumnConfig: (cfg: ColumnConfig) => void;

  setSelection: (ids: string[]) => void;
  toggleSelect: (id: string, additive: boolean) => void;
  clearSelection: () => void;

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
  toggleOpenJoint: (leftColId: string, rightColId: string) => void;
  toggleNoCarcass: (colId: string) => void;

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
  furnitureMode: "cabinet",
  selection: [],
  saving: false,
  deskConfig: DESK_DEFAULTS,
  doorConfig: DOOR_DEFAULTS,
  columnConfig: COLUMN_DEFAULTS,

  setActiveTab: (activeTab) => set({ activeTab }),
  setRenderMode: (renderMode) => set({ renderMode }),
  setColorMode: (colorMode) => set({ colorMode }),
  setFurnitureMode: (furnitureMode) => set({ furnitureMode }),
  setDeskConfig: (deskConfig) => set({ deskConfig }),
  setDoorConfig: (doorConfig) => set({ doorConfig }),
  setColumnConfig: (columnConfig) => set({ columnConfig }),
  setTitle: (title) =>
    set((s) => ({ doc: { ...s.doc, title, updatedAt: Date.now() } })),

  setSelection: (selection) => set({ selection }),
  toggleSelect: (id, additive) =>
    set((s) => {
      if (!additive) return { selection: [id] };
      return s.selection.includes(id)
        ? { selection: s.selection.filter((x) => x !== id) }
        : { selection: [...s.selection, id] };
    }),
  clearSelection: () => set({ selection: [] }),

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
  toggleOpenJoint: (leftColId, rightColId) =>
    set((s) => ({ doc: toggleOpenJointMut(s.doc, leftColId, rightColId) })),
  toggleNoCarcass: (colId) =>
    set((s) => ({ doc: toggleNoCarcassMut(s.doc, colId) })),

  newDocument: (title) =>
    set(() => {
      clearActiveStudioDocId();
      return {
        doc: createStudioDocument(title),
        furnitureMode: "cabinet",
        deskConfig: DESK_DEFAULTS,
        doorConfig: DOOR_DEFAULTS,
        columnConfig: COLUMN_DEFAULTS,
        selection: [],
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
    const doc = { ...record.document, manualPanels: record.document.manualPanels ?? [] };
    set({
      doc,
      furnitureMode: doc.furnitureMode ?? "cabinet",
      deskConfig: doc.deskConfig ?? DESK_DEFAULTS,
      doorConfig: doc.doorConfig ?? DOOR_DEFAULTS,
      columnConfig: doc.columnConfig ?? COLUMN_DEFAULTS,
      publishedAt: record.publishedAt,
      selection: [],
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
    furnitureMode: state.furnitureMode,
    deskConfig: state.deskConfig,
    doorConfig: state.doorConfig,
    columnConfig: state.columnConfig,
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
