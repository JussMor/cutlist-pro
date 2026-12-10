"use client";

import { create } from "zustand";

import { fetchSheets } from "@/lib/api/client";
import type { StockSheet } from "@/lib/domain/types";

interface SheetsState {
  sheets: StockSheet[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
  /** Loads the board catalog once; `force` asks the supplier again. */
  load: (force?: boolean) => Promise<void>;
}

/** The board catalog, shared by the design and the cut list: one request for both. */
export const useSheetsStore = create<SheetsState>((set, get) => ({
  sheets: [],
  loading: false,
  loaded: false,
  error: null,
  load: async (force = false) => {
    if (get().loading || (get().loaded && !force)) return;
    set({ loading: true, error: null });
    try {
      set({ sheets: await fetchSheets(force), loaded: true });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : "No se pudo cargar el catálogo de tableros" });
    } finally {
      set({ loading: false });
    }
  },
}));
