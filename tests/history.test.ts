/**
 * tests/history.test.ts
 * Undo and redo of the design, and the options that left the block panel
 * because another control already built the same boards.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { computeDespiece } from "@/lib/studio/despiece";
import { setSubGrid, type StudioCell, type StudioDocument } from "@/lib/studio/document";
import { useStudioStore } from "@/store/studioStore";

const piece = (patch: Partial<StudioCell>): StudioDocument => ({
  id: "piece",
  title: "piece",
  manualPanels: [],
  createdAt: 0,
  updatedAt: 0,
  globals: { depth: 45, thickness: 15, overhang: 0 },
  columns: [
    {
      id: "A",
      width: 60,
      cells: [
        { id: "a1", height: 60, interior: "empty", front: "none" },
        { id: "a2", height: 60, interior: "empty", front: "none", ...patch },
      ],
    },
    { id: "B", width: 60, cells: [{ id: "b1", height: 120, interior: "empty", front: "none" }] },
  ],
});
const cutList = (doc: StudioDocument) =>
  computeDespiece(doc)
    .panels.map((p) => `${p.role} ${p.height}x${p.width} x${p.qty}`)
    .sort();
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("Dividir a lo ancho builds the boards the retired Divider option built", () => {
  for (const n of [1, 2, 3]) {
    assert.deepEqual(
      cutList(setSubGrid(piece({}), "a2", n + 1, 1)),
      cutList(piece({ interior: "divider", dividerCount: n })),
    );
  }
});

test("the retired Appliance option built nothing, as Empty", () => {
  assert.deepEqual(cutList(piece({ interior: "appliance" })), cutList(piece({ interior: "empty" })));
});

test("Dividir a lo alto: the boards span the full width of the space", () => {
  const widths = (doc: StudioDocument) =>
    computeDespiece(doc)
      .panels.filter((p) => p.role === "horizontal-deck" && p.width < 45)
      .map((p) => `${p.height} x${p.qty}`);
  // Same length as the shelves of the Shelves option: nothing is left open at the sides.
  assert.deepEqual(widths(setSubGrid(piece({}), "a2", 1, 3)), widths(piece({ interior: "shelf", shelfCount: 2 })));
  assert.deepEqual(widths(setSubGrid(piece({}), "a2", 1, 3)), ["58.5 x2"]);
  // With a divider in the middle each board stops at the divider's face: (58.5 - 1.5) / 2.
  assert.deepEqual(widths(setSubGrid(piece({}), "a2", 2, 2)), ["28.5 x2"]);
});

test("a split block keeps one back until a part is emptied", () => {
  const backs = (doc: StudioDocument) =>
    computeDespiece(doc).panels.filter((p) => p.role === "back-panel").reduce((n, p) => n + p.qty, 0);
  const split = setSubGrid(piece({}), "a2", 2, 2);
  assert.equal(backs(split), backs(piece({})));
  const holed: StudioDocument = {
    ...split,
    columns: split.columns.map((col) => ({
      ...col,
      cells: col.cells.map((c) =>
        c.subgrid
          ? { ...c, subgrid: { ...c.subgrid, cells: c.subgrid.cells.map((s, i) => (i === 0 ? { ...s, active: false } : s)) } }
          : c,
      ),
    })),
  };
  // Three filled parts, each with its own back, in place of the single one.
  assert.equal(backs(holed), backs(piece({})) - 1 + 3);
});

test("undo and redo walk the design back and forward", async () => {
  const store = useStudioStore;
  store.getState().newDocument("Historia");
  assert.equal(store.getState().past.length, 0);

  store.getState().addColumn();
  await pause(400);
  store.getState().addColumn();
  await pause(400);
  assert.equal(store.getState().doc.columns.length, 2);
  assert.equal(store.getState().past.length, 2);

  store.getState().undo();
  assert.equal(store.getState().doc.columns.length, 1);
  store.getState().undo();
  assert.equal(store.getState().doc.columns.length, 0);
  store.getState().undo(); // nothing left: stays put
  assert.equal(store.getState().doc.columns.length, 0);

  store.getState().redo();
  store.getState().redo();
  assert.equal(store.getState().doc.columns.length, 2);
  assert.equal(store.getState().future.length, 0);

  // A new change after an undo drops the steps that were undone.
  store.getState().undo();
  await pause(400);
  store.getState().setGlobals({ depth: 60 });
  assert.equal(store.getState().future.length, 0);
  assert.equal(store.getState().doc.columns.length, 1);
});

test("undo: fast changes are one step; the name and another project are left alone", async () => {
  const store = useStudioStore;
  store.getState().newDocument("Uno");
  store.getState().addColumn();
  await pause(400);
  // Typing 1, 13, 130 into a measure.
  store.getState().setGlobals({ depth: 1 });
  store.getState().setGlobals({ depth: 13 });
  store.getState().setGlobals({ depth: 130 });
  await pause(400);
  store.getState().setTitle("Otro nombre");
  assert.equal(store.getState().past.length, 2);

  store.getState().undo();
  assert.notEqual(store.getState().doc.globals.depth, 130);
  assert.equal(store.getState().doc.columns.length, 1);
  assert.equal(store.getState().doc.title, "Otro nombre");

  store.getState().newDocument("Dos");
  assert.equal(store.getState().past.length, 0);
  assert.equal(store.getState().future.length, 0);
});
