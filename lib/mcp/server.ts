/**
 * lib/mcp/server.ts
 * A stateless Model Context Protocol server (JSON-RPC over Streamable HTTP,
 * JSON responses only). Claude and ChatGPT read the photo; these tools do the
 * rest without any model: validate the spec, build the project with the
 * editor's own library, save it and report what was built. The host gives
 * the Backend (workers/mcp.ts: the backend Worker's own D1 and Odoo).
 */
import type { StockSheet } from "../domain/types";
import { melamineColor, shortSheetName, type SheetRef } from "../studio/materials";
import { isValidStudioTitle, type StudioDocument } from "../studio/document";

import { PHOTO_GUIDE } from "./guide";
import {
  documentToSpec,
  specSheetIds,
  specToDocument,
  summarizeDocument,
  validateSpec,
  type DesignSpec,
} from "./spec";

export const SERVER_INFO = { name: "cutlist-pro", title: "CutList Pro", version: "1.0.0" };
const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

// ── Backend: the existing REST API ───────────────────────────────────────────

export interface DesignListItem {
  id: string;
  title: string;
  updatedAt: number;
}

export interface Backend {
  listSheets(): Promise<StockSheet[]>;
  listDesigns(): Promise<DesignListItem[]>;
  getDesign(id: string): Promise<StudioDocument | null>;
  saveDesign(doc: StudioDocument): Promise<void>;
}

// ── Tools ────────────────────────────────────────────────────────────────────

const BLOCK_SCHEMA = {
  type: "object",
  required: ["height_cm", "inside"],
  properties: {
    height_cm: { type: "number", minimum: 5, maximum: 240, description: "Outer height of the block in cm." },
    inside: {
      type: "string",
      enum: ["empty", "shelves", "drawers", "hanging", "gap"],
      description: "gap = open wall with no boards (between base and wall cabinets, above a fridge).",
    },
    shelves: { type: "integer", minimum: 0, maximum: 12, description: "Shelf boards inside (inside = shelves). Default 1." },
    drawers: { type: "integer", minimum: 1, maximum: 8, description: "Stacked drawers (inside = drawers). Default 2." },
    door: {
      type: "string",
      enum: ["none", "double", "left", "right", "flip-up", "panel"],
      description: "What closes the block. Default none (open). left/right = hinge side. panel = fixed board.",
    },
    doors: { type: "integer", minimum: 1, maximum: 6, description: "Doors side by side across the block. Needs a door." },
    split: {
      type: "object",
      required: ["cols", "rows"],
      properties: { cols: { type: "integer", minimum: 1, maximum: 6 }, rows: { type: "integer", minimum: 1, maximum: 6 } },
      description: "Equal grid inside the block: cubbies (inside empty) or one drawer per part (inside drawers).",
    },
    depth_cm: {
      type: "number",
      minimum: 10,
      maximum: 120,
      description: "The block's own depth, shallower than the piece (wall cabinets of 35 cm). Flush with the back.",
    },
    boards: {
      type: "object",
      description: "Boards the block does not have (false): a floating L shelf is { left: false, top: false, back: false }. Missing = all.",
      properties: {
        left: { type: "boolean" },
        right: { type: "boolean" },
        top: { type: "boolean" },
        bottom: { type: "boolean" },
        back: { type: "boolean" },
      },
    },
  },
} as const;

export const SPEC_SCHEMA = {
  type: "object",
  required: ["columns"],
  properties: {
    depth_cm: { type: "number", minimum: 10, maximum: 120, description: "Depth of the piece in cm. Default 60." },
    thickness_mm: { type: "number", minimum: 9, maximum: 36, description: "Board thickness in mm. Default 15." },
    wall_mounted: {
      type: "boolean",
      description: "Default true: the piece is fixed to the wall behind it. false only for a piece that stands free of any wall.",
    },
    top: {
      type: "object",
      description: "A board laid over the columns: a countertop, or the top of a piece.",
      properties: {
        thickness_mm: { type: "number", minimum: 9, maximum: 60, description: "Default: the piece's thickness." },
        overhang_mm: { type: "number", minimum: 0, maximum: 100, description: "Past the front and the free ends." },
        on_block: {
          type: "integer",
          minimum: 0,
          description: "Index of the block of the first column it sits on (0 = bottom): a kitchen worktop on the base cabinets, with wall cabinets above. Missing = on top of the piece.",
        },
      },
    },
    plinth_cm: { type: "number", minimum: 3, maximum: 30, description: "Kick board (toe kick) under the piece, cm high." },
    copies: {
      type: "integer",
      minimum: 1,
      maximum: 50,
      description: "Identical pieces of this design (a photo with three equal shelves = one shelf, copies 3).",
    },
    cut_with: {
      type: "array",
      description: "Other designs (from create_design or list_designs) cut on the same sheets as this one: the other different pieces of the same photo.",
      items: {
        type: "object",
        required: ["design_id"],
        properties: { design_id: { type: "string" }, quantity: { type: "integer", minimum: 1, maximum: 50 } },
      },
    },
    part_thickness: {
      type: "object",
      description: "Thickness (mm) of a kind of part when it is not the piece's own. Match the sheet it is cut from.",
      properties: {
        back_mm: { type: "number", minimum: 2, maximum: 40 },
        front_mm: { type: "number", minimum: 2, maximum: 40 },
        drawer_box_mm: { type: "number", minimum: 2, maximum: 40 },
        drawer_bottom_mm: { type: "number", minimum: 2, maximum: 40 },
      },
    },
    columns: {
      type: "array",
      minItems: 1,
      maxItems: 20,
      description: "Left to right as seen from the front.",
      items: {
        type: "object",
        required: ["width_cm", "blocks"],
        properties: {
          width_cm: { type: "number", minimum: 10, maximum: 300 },
          corner_before: { type: "boolean", description: "The piece turns 90° just before this column (L or U)." },
          join_next: {
            type: "string",
            enum: ["parts", "with_gaps"],
            description: "Join with the next column into one body (shared floor, ceiling and back). parts = each stretch between gaps on its own; with_gaps = one body over the gaps too. Refused when a shared board would not fit one sheet.",
          },
          blocks: { type: "array", minItems: 1, maxItems: 12, description: "Bottom to top.", items: BLOCK_SCHEMA },
        },
      },
    },
    materials: {
      type: "object",
      description: "Sheet ids from list_materials.",
      properties: {
        body: { type: "integer", description: "Frame, shelves and everything not listed below." },
        fronts: { type: "integer", description: "Doors and drawer fronts." },
        drawers: { type: "integer", description: "Drawer boxes." },
        backs: { type: "integer", description: "Back panels." },
      },
    },
  },
} as const;

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };

export const TOOLS = [
  {
    name: "get_photo_guide",
    title: "How to read a furniture photo",
    description:
      "Returns the method for turning a furniture photo into a design spec: columns, blocks, sizes, doors, drawers and colors. Call it before create_design when you have a photo.",
    inputSchema: { type: "object", properties: {} },
    annotations: READ_ONLY,
  },
  {
    name: "list_materials",
    title: "List melamine sheets",
    description:
      "Lists the melamine and board sheets in the workshop catalog with id, name, display color (hex), price per sheet and stock. Use the ids in spec.materials.",
    inputSchema: {
      type: "object",
      properties: { in_stock_only: { type: "boolean", description: "Only sheets with stock. Default false." } },
    },
    annotations: READ_ONLY,
  },
  {
    name: "list_designs",
    title: "List projects",
    description: "Lists saved CutList Pro projects, newest first, with id, title and link.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Only titles containing this text." },
        limit: { type: "integer", minimum: 1, maximum: 100, description: "Default 20." },
      },
    },
    annotations: READ_ONLY,
  },
  {
    name: "get_design",
    title: "Read a project",
    description: "Returns a saved project as a spec (the same format create_design takes), its summary and its link.",
    inputSchema: { type: "object", required: ["id"], properties: { id: { type: "string" } } },
    annotations: READ_ONLY,
  },
  {
    name: "create_design",
    title: "Create a project from a spec",
    description:
      "Creates a new CutList Pro project from a design spec and returns its link and a summary (sizes, blocks per column, piece count) to check against the photo.",
    inputSchema: {
      type: "object",
      required: ["title", "spec"],
      properties: { title: { type: "string", description: "Project name shown in the app." }, spec: SPEC_SCHEMA },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: "update_design",
    title: "Replace a project's design",
    description:
      "Replaces the columns, blocks and materials of a saved project with a new spec. Read it first with get_design. Its saved cut optimization is cleared.",
    inputSchema: {
      type: "object",
      required: ["id", "spec"],
      properties: {
        id: { type: "string" },
        title: { type: "string", description: "New name. Omit to keep it." },
        spec: SPEC_SCHEMA,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  },
] as const;

export interface ServerContext {
  backend: Backend;
  /** Where the web app runs, for project links. */
  appUrl: string;
}

/** A mistake the caller can fix (bad spec, unknown id): reported as a tool error, not a crash. */
export class ToolError extends Error {}

const linkOf = (ctx: ServerContext, id: string) => `${ctx.appUrl.replace(/\/$/, "")}/studio/${id}`;

async function resolveSheets(ctx: ServerContext, spec: DesignSpec): Promise<SheetRef[]> {
  const ids = specSheetIds(spec);
  if (ids.length === 0) return [];
  const sheets = await ctx.backend.listSheets();
  const found = sheets.filter((s) => ids.includes(s.odooId)).map((s) => ({ odooId: s.odooId, name: s.name }));
  const missing = ids.filter((id) => !found.some((s) => s.odooId === id));
  if (missing.length > 0) throw new ToolError(`Unknown sheet ids: ${missing.join(", ")}. Call list_materials for valid ids.`);
  return found;
}

/** Titles of the designs a spec cuts with; an unknown id is an error the assistant can fix. */
async function resolveCutWith(ctx: ServerContext, spec: DesignSpec): Promise<Map<string, string>> {
  const titles = new Map<string, string>();
  for (const c of spec.cut_with ?? []) {
    const other = await ctx.backend.getDesign(c.design_id);
    if (!other) throw new ToolError(`cut_with: no design with id ${c.design_id}. Create it first, or call list_designs.`);
    titles.set(c.design_id, other.title);
  }
  return titles;
}

function checkedSpec(spec: unknown): DesignSpec {
  const errors = validateSpec(spec);
  if (errors.length > 0) throw new ToolError(`The spec has problems:\n- ${errors.join("\n- ")}`);
  return spec as DesignSpec;
}

export type Args = Record<string, unknown>;

/** Run one tool. Shared by the MCP route and the REST actions of the custom GPT. */
export async function runTool(name: string, args: Args, ctx: ServerContext): Promise<unknown> {
  switch (name) {
    case "get_photo_guide":
      return { guide: PHOTO_GUIDE };

    case "list_materials": {
      const sheets = await ctx.backend.listSheets();
      return {
        sheets: sheets
          .filter((s) => !args.in_stock_only || s.qty > 0)
          .map((s) => ({
            id: s.odooId,
            name: shortSheetName(s.name),
            color_hex: melamineColor(s.name),
            price_per_sheet: Math.round(s.pricePerSheet * 100) / 100,
            stock_sheets: Math.round(s.qty * 100) / 100,
            size_cm: `${s.L}×${s.W}`,
            material: s.material,
          })),
      };
    }

    case "list_designs": {
      const query = typeof args.query === "string" ? args.query.toLowerCase() : "";
      const limit = typeof args.limit === "number" ? Math.max(1, Math.min(100, args.limit)) : 20;
      const designs = (await ctx.backend.listDesigns())
        .filter((d) => !query || d.title.toLowerCase().includes(query))
        .slice(0, limit)
        .map((d) => ({ id: d.id, title: d.title, updated_at: new Date(d.updatedAt).toISOString(), url: linkOf(ctx, d.id) }));
      return { designs };
    }

    case "get_design": {
      const id = String(args.id ?? "");
      const doc = await ctx.backend.getDesign(id);
      if (!doc) throw new ToolError(`No project with id ${id}. Call list_designs.`);
      const { spec, notes } = documentToSpec(doc);
      return { id: doc.id, title: doc.title, url: linkOf(ctx, doc.id), spec, summary: summarizeDocument(doc), notes };
    }

    case "create_design": {
      const title = String(args.title ?? "");
      if (!isValidStudioTitle(title)) throw new ToolError("title must be a real project name.");
      const spec = checkedSpec(args.spec);
      const { doc, warnings } = specToDocument(title, spec, await resolveSheets(ctx, spec), undefined, await resolveCutWith(ctx, spec));
      await ctx.backend.saveDesign(doc);
      return { id: doc.id, title: doc.title, url: linkOf(ctx, doc.id), summary: summarizeDocument(doc), warnings };
    }

    case "update_design": {
      const id = String(args.id ?? "");
      const current = await ctx.backend.getDesign(id);
      if (!current) throw new ToolError(`No project with id ${id}. Call list_designs.`);
      const title = args.title != null ? String(args.title) : current.title;
      if (!isValidStudioTitle(title)) throw new ToolError("title must be a real project name.");
      const spec = checkedSpec(args.spec);
      if ((spec.cut_with ?? []).some((c) => c.design_id === id)) throw new ToolError("cut_with cannot name the design itself.");
      const { doc, warnings } = specToDocument(title, spec, await resolveSheets(ctx, spec), current, await resolveCutWith(ctx, spec));
      await ctx.backend.saveDesign(doc);
      return { id: doc.id, title: doc.title, url: linkOf(ctx, doc.id), summary: summarizeDocument(doc), warnings };
    }

    default:
      throw new ToolError(`Unknown tool ${name}`);
  }
}

// ── Prompts ──────────────────────────────────────────────────────────────────

const PROMPTS = [
  {
    name: "photo_to_design",
    title: "Design from a photo",
    description: "Build a CutList Pro project from a furniture photo you attach.",
    arguments: [
      { name: "title", description: "Project name", required: false },
      { name: "notes", description: "Real sizes or changes to the photo", required: false },
    ],
  },
];

// ── JSON-RPC ─────────────────────────────────────────────────────────────────

export interface RpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

type RpcResponse =
  | { jsonrpc: "2.0"; id: string | number | null; result: unknown }
  | { jsonrpc: "2.0"; id: string | number | null; error: { code: number; message: string } };

const ok = (id: RpcRequest["id"], result: unknown): RpcResponse => ({ jsonrpc: "2.0", id: id ?? null, result });
const fail = (id: RpcRequest["id"], code: number, message: string): RpcResponse => ({
  jsonrpc: "2.0",
  id: id ?? null,
  error: { code, message },
});

/** Answer one JSON-RPC message. Notifications get null (no response body). */
export async function handleRpc(msg: RpcRequest, ctx: ServerContext): Promise<RpcResponse | null> {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return fail(msg?.id, -32600, "Invalid request");
  }
  const isNotification = msg.id === undefined;
  if (isNotification) return null;
  const params = msg.params ?? {};

  switch (msg.method) {
    case "initialize": {
      const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      return ok(msg.id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions:
          "CutList Pro designs built-in furniture and its cut list. When the user sends a furniture photo, " +
          "call get_photo_guide, read the photo into a spec, call list_materials for colors, then create_design, " +
          "check the summary against the photo and give the user the link.",
      });
    }
    case "ping":
      return ok(msg.id, {});
    case "tools/list":
      return ok(msg.id, { tools: TOOLS });
    case "tools/call": {
      const name = String(params.name ?? "");
      const args = (params.arguments ?? {}) as Args;
      if (!TOOLS.some((t) => t.name === name)) return fail(msg.id, -32602, `Unknown tool ${name}`);
      try {
        const result = await runTool(name, args, ctx);
        return ok(msg.id, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          structuredContent: result,
        });
      } catch (error) {
        const text = error instanceof Error ? error.message : String(error);
        return ok(msg.id, { content: [{ type: "text", text }], isError: true });
      }
    }
    case "prompts/list":
      return ok(msg.id, { prompts: PROMPTS });
    case "prompts/get": {
      if (params.name !== "photo_to_design") return fail(msg.id, -32602, `Unknown prompt ${String(params.name)}`);
      const a = (params.arguments ?? {}) as Record<string, string>;
      const ask =
        `Build a CutList Pro project from the furniture photo I attached` +
        (a.title ? `, named "${a.title}"` : "") +
        (a.notes ? `. Notes: ${a.notes}` : "") +
        ". Follow this method:\n\n" +
        PHOTO_GUIDE;
      return ok(msg.id, {
        description: PROMPTS[0].description,
        messages: [{ role: "user", content: { type: "text", text: ask } }],
      });
    }
    case "resources/list":
      return ok(msg.id, { resources: [] });
    case "resources/templates/list":
      return ok(msg.id, { resourceTemplates: [] });
    default:
      return fail(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}
