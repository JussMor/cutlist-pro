import {
  OptimizeRequestOptions,
  Panel,
  PricingConfig,
  StockSheet,
} from "../lib/domain/types";
import { optimizeGuillotine } from "../lib/optimizer/guillotine";
import { calculateCost } from "../lib/pricing";
import {
  isValidStudioTitle,
  normalizeStudioTitle,
} from "../lib/studio/document";

import { Env } from "./env";
import { json } from "./http";
import { handleGpt, isGptPath } from "./gpt";
import { handleMcp, isMcpPath } from "./mcp";
import { fetchOdooSheets } from "./odoo";
import {
  deleteStudioDoc,
  getStudioDoc,
  getStudioDocs,
  upsertStudioDoc,
  type StudioDocRecord,
} from "./studio-repo";

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    // Normalize trailing slash so /api/sheets/ == /api/sheets
    const path = url.pathname.replace(/\/$/, "") || "/";
    const method = req.method;

    // MCP server for Claude and ChatGPT (workers/mcp.ts): its own auth and CORS.
    if (isMcpPath(path)) return handleMcp(req, env, path);
    // The same tools as REST actions for a custom GPT (workers/gpt.ts).
    if (isGptPath(path)) return handleGpt(req, env, path, url);

    if (req.method === "OPTIONS") return json({ ok: true });

    try {
      if (path === "/" || path === "") {
        return json({
          service: "cutlist-pro-api",
          status: "ok",
          note: "Este es el backend del worker. La app corre en http://localhost:3000",
          endpoints: [
            "GET  /api/health",
            "GET  /api/sheets",
            "GET  /api/studio",
            "GET  /api/studio/:id",
            "POST /api/studio",
            "DELETE /api/studio/:id",
            "POST /api/optimize",
            "POST /mcp/:token  (MCP for Claude and ChatGPT)",
            "GET  /gpt/openapi.json  (actions for a custom GPT)",
          ],
        });
      }

      if (path === "/api/health") {
        return json({ ok: true, service: "cutlist-pro-api" });
      }

      if (path === "/api/sheets" && method === "GET") {
        const forceRefresh = url.searchParams.get("refresh") === "1";
        if (forceRefresh) {
          await env.KV.delete("odoo:sheets:v2");
          await env.KV.delete("odoo:uid");
        }
        const sheets = await fetchOdooSheets(env);
        return json({ sheets, cached: !forceRefresh });
      }

      // ═══════════════════════════ STUDIO DOCUMENTS ═══════════════════════════

      if (path === "/api/studio" && method === "GET") {
        const documents = await getStudioDocs(env);
        return json({ documents });
      }

      if (path === "/api/studio" && method === "POST") {
        const payload = (await req.json()) as StudioDocRecord;
        // A project must be named before it is stored — no "untitled" rows.
        if (!isValidStudioTitle(payload.title)) {
          return json({ error: "El proyecto necesita un nombre" }, 400);
        }
        const title = normalizeStudioTitle(payload.title);
        await upsertStudioDoc(env, {
          ...payload,
          title,
          document: { ...payload.document, title },
        });
        return json({ ok: true }, 201);
      }

      // GET /api/studio/:id
      if (path.startsWith("/api/studio/") && method === "GET") {
        const id = path.split("/").pop();
        if (!id) return json({ error: "Missing studio id" }, 400);
        const document = await getStudioDoc(env, id);
        if (!document) return json({ error: "Studio document not found" }, 404);
        return json({ document });
      }

      // DELETE /api/studio/:id
      if (path.startsWith("/api/studio/") && method === "DELETE") {
        const id = path.split("/").pop();
        if (!id) return json({ error: "Missing studio id" }, 400);
        await deleteStudioDoc(env, id);
        return json({ ok: true });
      }

      if (path === "/api/optimize" && method === "POST") {
        const body = (await req.json()) as {
          panels: Panel[];
          sheets: StockSheet[];
          pricingConfig: PricingConfig;
          optimizerOptions?: OptimizeRequestOptions;
        };

        const cut = optimizeGuillotine(
          body.panels,
          body.sheets,
          body.pricingConfig.kerfCm,
          body.optimizerOptions,
        );
        const totalCost = calculateCost(cut, body.pricingConfig);
        return json({ result: { ...cut, totalCost } });
      }

      return json({ error: "Not found", path, method }, 404);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      return json({ error: message, path, method }, 500);
    }
  },
};
