/**
 * tests/mcp.test.ts
 * The MCP server for Claude and ChatGPT: a spec builds the same project the
 * editor builds by hand, specs round-trip, bad specs are explained, the
 * JSON-RPC surface answers, and the guide copies match the source.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import type { StockSheet } from "@/lib/domain/types";
import { PHOTO_GUIDE } from "@/lib/mcp/guide";
import { gptOpenApi, GPT_ROUTES, matchGptRoute } from "@/lib/mcp/openapi";
import { handleRpc, TOOLS, type Backend } from "@/lib/mcp/server";
import { documentToSpec, specToDocument, summarizeDocument, validateSpec, type DesignSpec } from "@/lib/mcp/spec";
import { computeDespiece } from "@/lib/studio/despiece";
import { buildCutPlan } from "@/lib/studio/cutplan";
import { DEFAULT_CUT_SETUP } from "@/lib/studio/document";
import type { StudioDocument } from "@/lib/studio/document";

const SHEETS: StockSheet[] = [
  { odooId: 202, name: "MELAMINA RH HABANA", qty: 2.6, pricePerSheet: 97.75, L: 244, W: 215, material: "RH" },
  { odooId: 203, name: "MELAMINA RH OLMO GRIS", qty: 14.6, pricePerSheet: 97.75, L: 244, W: 215, material: "RH" },
];
const REFS = SHEETS.map((s) => ({ odooId: s.odooId, name: s.name }));

/** The closet from the photo, as built by hand in the editor on Dec 10, 2026. */
const CLOSET: DesignSpec = {
  depth_cm: 60,
  columns: [
    { width_cm: 90, blocks: [
      { height_cm: 70, inside: "shelves", shelves: 1, door: "double" },
      { height_cm: 135, inside: "empty" },
      { height_cm: 55, inside: "shelves", shelves: 1, door: "double" },
    ] },
    { width_cm: 40, blocks: [
      { height_cm: 20, inside: "drawers", drawers: 1 },
      { height_cm: 90, inside: "shelves", shelves: 3 },
      { height_cm: 95, inside: "hanging" },
      { height_cm: 55, inside: "empty" },
    ] },
    { width_cm: 150, blocks: [
      { height_cm: 55, inside: "drawers", split: { cols: 2, rows: 3 } },
      { height_cm: 150, inside: "hanging", door: "double", doors: 4 },
      { height_cm: 55, inside: "shelves", shelves: 1, door: "double", doors: 4 },
    ] },
    { width_cm: 65, blocks: [
      { height_cm: 55, inside: "drawers", drawers: 3 },
      { height_cm: 150, inside: "hanging" },
      { height_cm: 55, inside: "shelves", shelves: 1, door: "double" },
    ] },
    { width_cm: 35, blocks: [
      { height_cm: 75, inside: "drawers", drawers: 2 },
      { height_cm: 130, inside: "shelves", shelves: 3 },
      { height_cm: 55, inside: "shelves", shelves: 1, door: "right" },
    ] },
  ],
  materials: { body: 202, fronts: 203, drawers: 203 },
};

test("the closet spec builds the same cut list as the closet built by hand", () => {
  const { doc, warnings } = specToDocument("Clóset de la foto", CLOSET, REFS);
  assert.deepEqual(warnings, []);
  const summary = summarizeDocument(doc);
  // Counted in the app's Cutlist tab for the hand-built project.
  assert.deepEqual(summary.pieces, { body: 71, fronts: 27, drawers: 60, backs: 16 });
  assert.equal(summary.outer_width_cm, 381.5);
  assert.equal(summary.tallest_column_cm, 260);
  assert.equal(summary.unsupported_boards, 0);
  assert.equal(doc.globals.wideFronts?.length, 2);
  assert.deepEqual(doc.materials?.groups, { fronts: 203, drawers: 203 });
  assert.equal(doc.materials?.names?.["202"], "MELAMINA RH HABANA");
});

test("a spec survives a trip through a saved project", () => {
  const { doc } = specToDocument("Clóset", CLOSET, REFS);
  const { spec, notes } = documentToSpec(JSON.parse(JSON.stringify(doc)) as StudioDocument);
  assert.deepEqual(notes, []);
  assert.deepEqual(spec, { ...CLOSET, thickness_mm: 15 });
});

test("corners and wall mounting carry over", () => {
  const spec: DesignSpec = {
    wall_mounted: true,
    columns: [
      { width_cm: 60, blocks: [{ height_cm: 72, inside: "shelves", door: "left" }] },
      { width_cm: 60, corner_before: true, blocks: [{ height_cm: 72, inside: "shelves", door: "right" }] },
    ],
  };
  const { doc } = specToDocument("Esquina", spec, []);
  assert.equal(doc.columns[1].turn, true);
  assert.equal(doc.globals.wallMounted, true);
  assert.equal(doc.globals.depth, 60);
});

test("a bad spec gets every problem, in words an assistant can fix", () => {
  const errors = validateSpec({
    columns: [
      { width_cm: 2, corner_before: true, blocks: [{ height_cm: 300, inside: "boxes" }] },
      { width_cm: 80, blocks: [{ height_cm: 60, inside: "drawers", door: "double", doors: 3 }] },
      { width_cm: 80, blocks: [{ height_cm: 60, inside: "shelves", split: { cols: 2, rows: 2 } }] },
    ],
  });
  assert.deepEqual(errors, [
    "columns[0].width_cm must be 10–300",
    "columns[0].corner_before cannot be on the first column",
    "columns[0].blocks[0].height_cm must be 5–240",
    "columns[0].blocks[0].inside must be one of empty, shelves, drawers, hanging, gap",
    "columns[1].blocks[0]: drawers are their own fronts; leave door out of a drawer block",
    "columns[1].blocks[0]: a block with drawers cannot also have doors across",
    'columns[2].blocks[0].split works with inside "empty" (open cubbies) or "drawers" (one drawer per part)',
  ]);
  assert.deepEqual(validateSpec(CLOSET), []);
});

function memoryBackend(): Backend & { saved: Map<string, StudioDocument> } {
  const saved = new Map<string, StudioDocument>();
  return {
    saved,
    listSheets: async () => SHEETS,
    listDesigns: async () => [...saved.values()].map((d) => ({ id: d.id, title: d.title, updatedAt: d.updatedAt })),
    getDesign: async (id) => (saved.has(id) ? JSON.parse(JSON.stringify(saved.get(id))) : null),
    saveDesign: async (doc) => void saved.set(doc.id, JSON.parse(JSON.stringify(doc))),
  };
}

const call = (id: number, method: string, params?: Record<string, unknown>) =>
  ({ jsonrpc: "2.0" as const, id, method, params });

test("the server answers the MCP handshake and lists its tools", async () => {
  const ctx = { backend: memoryBackend(), appUrl: "https://app.test" };
  const init = (await handleRpc(call(1, "initialize", { protocolVersion: "2025-03-26" }), ctx)) as {
    result: { protocolVersion: string; serverInfo: { name: string } };
  };
  assert.equal(init.result.protocolVersion, "2025-03-26");
  assert.equal(init.result.serverInfo.name, "cutlist-pro");
  assert.equal(await handleRpc({ jsonrpc: "2.0", method: "notifications/initialized" }, ctx), null);

  const list = (await handleRpc(call(2, "tools/list"), ctx)) as { result: { tools: { name: string }[] } };
  assert.deepEqual(
    list.result.tools.map((t) => t.name),
    ["get_photo_guide", "list_materials", "list_designs", "get_design", "create_design", "update_design"],
  );
  assert.equal(TOOLS.length, 6);
});

test("create, read and update a design through the tools", async () => {
  const backend = memoryBackend();
  const ctx = { backend, appUrl: "https://app.test/" };
  type ToolAnswer = { result: { isError?: boolean; structuredContent: Record<string, unknown>; content: { text: string }[] } };

  const created = (await handleRpc(
    call(1, "tools/call", { name: "create_design", arguments: { title: "Clóset de la foto", spec: CLOSET } }),
    ctx,
  )) as ToolAnswer;
  assert.equal(created.result.isError, undefined);
  const { id, url, summary } = created.result.structuredContent as { id: string; url: string; summary: { pieces_total: number } };
  assert.equal(url, `https://app.test/studio/${id}`);
  assert.equal(summary.pieces_total, 174);
  assert.equal(backend.saved.size, 1);

  const read = (await handleRpc(call(2, "tools/call", { name: "get_design", arguments: { id } }), ctx)) as ToolAnswer;
  const spec = read.result.structuredContent.spec as DesignSpec;
  spec.columns[4].blocks[2].door = "left";
  const updated = (await handleRpc(
    call(3, "tools/call", { name: "update_design", arguments: { id, spec } }),
    ctx,
  )) as ToolAnswer;
  assert.equal(updated.result.structuredContent.id, id);
  assert.equal(backend.saved.get(id)?.columns[4].cells[2].front, "left");
  assert.equal(backend.saved.get(id)?.title, "Clóset de la foto");

  const listed = (await handleRpc(call(4, "tools/call", { name: "list_designs", arguments: { query: "clóset" } }), ctx)) as ToolAnswer;
  assert.equal((listed.result.structuredContent.designs as unknown[]).length, 1);
});

test("tool mistakes come back as tool errors, not protocol errors", async () => {
  const ctx = { backend: memoryBackend(), appUrl: "https://app.test" };
  type ToolAnswer = { result: { isError?: boolean; content: { text: string }[] } };
  const badSheet = (await handleRpc(
    call(1, "tools/call", {
      name: "create_design",
      arguments: { title: "X", spec: { ...CLOSET, materials: { body: 999 } } },
    }),
    ctx,
  )) as ToolAnswer;
  assert.equal(badSheet.result.isError, true);
  assert.match(badSheet.result.content[0].text, /Unknown sheet ids: 999/);

  const badSpec = (await handleRpc(
    call(2, "tools/call", { name: "create_design", arguments: { title: "X", spec: { columns: [] } } }),
    ctx,
  )) as ToolAnswer;
  assert.equal(badSpec.result.isError, true);
  assert.match(badSpec.result.content[0].text, /columns must list at least one column/);

  const missing = (await handleRpc(call(3, "tools/call", { name: "get_design", arguments: { id: "nope" } }), ctx)) as ToolAnswer;
  assert.equal(missing.result.isError, true);
});

test("the materials list carries the colors the app draws", async () => {
  const ctx = { backend: memoryBackend(), appUrl: "https://app.test" };
  const answer = (await handleRpc(call(1, "tools/call", { name: "list_materials", arguments: {} }), ctx)) as {
    result: { structuredContent: { sheets: { id: number; name: string; color_hex: string }[] } };
  };
  const habana = answer.result.structuredContent.sheets.find((s) => s.id === 202);
  assert.equal(habana?.name, "RH Habana");
  assert.match(habana?.color_hex ?? "", /^#[0-9a-f]{6}$/);
});

test("the custom GPT gets every MCP tool as an action, under the same name", () => {
  const doc = gptOpenApi("https://api.test/");
  assert.equal(doc.servers[0].url, "https://api.test");
  const ops = Object.values(doc.paths).flatMap((p) => Object.values(p as Record<string, { operationId: string; description: string }>));
  assert.deepEqual(ops.map((o) => o.operationId).sort(), TOOLS.map((t) => t.name).sort());
  for (const o of ops) assert.ok(o.description.length <= 300, `${o.operationId} description is too long for ChatGPT`);
  assert.deepEqual(GPT_ROUTES.map((r) => r.tool).sort(), TOOLS.map((t) => t.name).sort());
});

test("REST calls map to the tool and its arguments", () => {
  const q = (s: string) => new URLSearchParams(s);
  assert.deepEqual(matchGptRoute("GET", "/gpt/materials", q("in_stock_only=true"), null), {
    tool: "list_materials",
    args: { in_stock_only: true },
  });
  assert.deepEqual(matchGptRoute("GET", "/gpt/designs", q("query=foto&limit=5"), null), {
    tool: "list_designs",
    args: { query: "foto", limit: 5 },
  });
  assert.deepEqual(matchGptRoute("PUT", "/gpt/designs/studio-1", q(""), { spec: { columns: [] } }), {
    tool: "update_design",
    args: { spec: { columns: [] }, id: "studio-1" },
  });
  assert.equal(matchGptRoute("POST", "/gpt/designs", q(""), { title: "X" })?.tool, "create_design");
  assert.equal(matchGptRoute("DELETE", "/gpt/designs/studio-1", q(""), null), null);
});

test("the example in the guide is a valid spec", () => {
  const example = PHOTO_GUIDE.slice(PHOTO_GUIDE.indexOf("{\n"), PHOTO_GUIDE.lastIndexOf("}") + 1);
  const spec = JSON.parse(example) as DesignSpec;
  assert.deepEqual(validateSpec(spec), []);
  const { doc } = specToDocument("Ejemplo", spec, []);
  assert.equal(summarizeDocument(doc).unsupported_boards, 0);
});

test("the Claude skill and the ChatGPT instructions carry the same guide as the server", () => {
  for (const file of ["integrations/claude/skills/photo-to-cutlist/SKILL.md", "integrations/chatgpt/instructions.md"]) {
    const text = readFileSync(file, "utf8");
    assert.ok(text.includes(PHOTO_GUIDE.trim()), `${file} must contain lib/mcp/guide.ts verbatim (run: npm run mcp:guides)`);
  }
});

test("a kitchen round-trips: countertop, kick board, wall cabinets' depth, part thickness and joins", () => {
  const spec: DesignSpec = {
    depth_cm: 58,
    thickness_mm: 18,
    top: { thickness_mm: 38, overhang_mm: 20, on_block: 0 },
    plinth_cm: 10,
    part_thickness: { drawer_bottom_mm: 4, back_mm: 6 },
    columns: [
      {
        width_cm: 60,
        join_next: "parts",
        blocks: [
          { height_cm: 80, inside: "drawers", drawers: 2 },
          { height_cm: 60, inside: "gap" },
          { height_cm: 70, inside: "shelves", shelves: 1, door: "left", depth_cm: 35 },
        ],
      },
      {
        width_cm: 60,
        blocks: [
          { height_cm: 80, inside: "shelves", shelves: 1, door: "left" },
          { height_cm: 60, inside: "gap" },
          { height_cm: 70, inside: "shelves", shelves: 1, door: "left", depth_cm: 35 },
        ],
      },
    ],
  };
  assert.deepEqual(validateSpec(spec), []);
  const { doc, warnings } = specToDocument("Cocina", spec, []);
  assert.deepEqual(warnings, []);
  assert.equal(doc.spans?.find((s) => s.kind === "top")?.onCellId, doc.columns[0].cells[0].id);
  assert.equal(doc.columns[1].cells[2].depth, 35);
  assert.deepEqual(doc.globals.partThickness, { drawerBottom: 4, back: 6 });
  assert.deepEqual(doc.globals.openJoints, [`${doc.columns[0].id}:${doc.columns[1].id}`]);

  const back = documentToSpec(doc);
  assert.deepEqual(back.notes, []);
  assert.deepEqual(back.spec, spec);
  // Sent back unchanged, it builds the same pieces.
  const again = specToDocument("Cocina", back.spec, []).doc;
  const cut = (d: typeof doc) => computeDespiece(d).panels.map((p) => `${p.role} ${p.width}x${p.height}x${p.thickness} q${p.qty}`).sort();
  assert.deepEqual(cut(again), cut(doc));
});

test("the new parts of a spec are checked too", () => {
  const errors = validateSpec({
    top: { thickness_mm: 5, on_block: 3 },
    plinth_cm: 50,
    part_thickness: { drawer_bottom_mm: 1, lid_mm: 4 },
    columns: [
      { width_cm: 60, join_next: "parts", blocks: [{ height_cm: 80, inside: "shelves", depth_cm: 90 }] },
    ],
  });
  assert.deepEqual(errors, [
    "top.thickness_mm must be 9–60",
    "top.on_block must be the index of a block of the first column (0 = bottom)",
    "plinth_cm must be 3–30",
    "part_thickness.drawer_bottom_mm must be 2–40",
    "part_thickness.lid_mm is not a kind of part",
    "columns[0].join_next: there is no next column",
    "columns[0].blocks[0].depth_cm must be 10–60 (no deeper than the piece)",
  ]);
});

test("three equal floating L shelves: one design, its boards switched off, three copies", () => {
  const spec: DesignSpec = {
    depth_cm: 20,
    thickness_mm: 18,
    copies: 3,
    columns: [
      { width_cm: 60, blocks: [{ height_cm: 12, inside: "empty", boards: { left: false, top: false, back: false } }] },
    ],
  };
  assert.deepEqual(validateSpec(spec), []);
  const { doc } = specToDocument("Repisas en L", spec, []);
  const panels = computeDespiece(doc).panels;
  // Only what is built: the shelf board and its end stop.
  assert.deepEqual(panels.map((p) => p.role).sort(), ["horizontal-deck", "vertical-side"]);
  const summary = summarizeDocument(doc);
  assert.equal(summary.copies, 3);
  assert.equal(summary.pieces_all_copies, 6);
  assert.equal(summary.unsupported_boards, 0, "held by the wall");
  // The cut list cuts three of each.
  const plan = buildCutPlan({ doc, catalog: [], setup: { ...DEFAULT_CUT_SETUP, ...doc.cutSetup } });
  assert.deepEqual(plan.parts.map((p) => p.qty), [3, 3]);
  // Read back, it is the same spec.
  assert.deepEqual(documentToSpec(doc).spec, spec);
});

test("different pieces of one photo are cut together; boards and cut_with are checked", () => {
  const { doc } = specToDocument("Escritorio", { columns: [{ width_cm: 120, blocks: [{ height_cm: 75, inside: "empty" }] }], cut_with: [{ design_id: "studio-shelf", quantity: 2 }] }, [], undefined, new Map([["studio-shelf", "Repisa"]]));
  assert.deepEqual(doc.cutSetup?.extras, [{ id: "studio-shelf", title: "Repisa", quantity: 2 }]);
  assert.deepEqual(documentToSpec(doc).spec.cut_with, [{ design_id: "studio-shelf", quantity: 2 }]);
  assert.deepEqual(
    validateSpec({ copies: 0, cut_with: [{ design_id: "" }], columns: [{ width_cm: 60, blocks: [{ height_cm: 10, inside: "empty", boards: { side: false } }] }] }),
    [
      "copies must be a whole number 1–50",
      "cut_with[0].design_id must be a design id from list_designs",
      "columns[0].blocks[0].boards.side is not a board of a block (left, right, top, bottom, back)",
    ],
  );
});

test("the ChatGPT instructions fit the 8,000 characters a GPT or Project allows", () => {
  const text = readFileSync("integrations/chatgpt/instructions.md", "utf8");
  assert.ok(text.length <= 8000, `${text.length} characters`);
});
