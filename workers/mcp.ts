/**
 * workers/mcp.ts
 * The /mcp route of the backend Worker: the CutList Pro MCP server for
 * Claude and ChatGPT.
 *
 *   POST /mcp/<MCP_TOKEN>               JSON-RPC (Streamable HTTP, JSON responses)
 *   POST /mcp + Authorization: Bearer    the same, for clients that send headers
 *
 * It reads and writes the same D1 table and Odoo catalog as /api, directly.
 */
import { handleRpc, type Backend, type RpcRequest } from "../lib/mcp/server";
import { migrateStudioDocument, type StoredStudioDocument } from "../lib/studio/migrate";

import { Env } from "./env";
import { fetchOdooSheets } from "./odoo";
import { getStudioDoc, getStudioDocs, upsertStudioDoc } from "./studio-repo";

const DEFAULT_APP_URL = "https://cutlist-pro-frontend.jussmor.workers.dev";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(body == null ? null : JSON.stringify(body), {
    status,
    headers: { ...CORS, ...(body == null ? {} : { "Content-Type": "application/json" }) },
  });

/** Same length and same characters, without stopping at the first difference. */
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function authorized(req: Request, path: string, token: string): boolean {
  const fromPath = path.startsWith("/mcp/") ? decodeURIComponent(path.slice(5)) : "";
  const header = req.headers.get("Authorization") ?? "";
  const fromHeader = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return sameSecret(fromPath, token) || sameSecret(fromHeader, token);
}

/** The MCP tools on the Worker's own bindings: no HTTP round trip to /api. */
function workerBackend(env: Env): Backend {
  return {
    listSheets: () => fetchOdooSheets(env),
    listDesigns: async () =>
      (await getStudioDocs(env)).map((d) => ({ id: d.id, title: d.title, updatedAt: d.updatedAt })),
    getDesign: async (id) => {
      const record = await getStudioDoc(env, id);
      return record ? migrateStudioDocument(record.document as StoredStudioDocument) : null;
    },
    saveDesign: (doc) => upsertStudioDoc(env, { id: doc.id, title: doc.title, document: doc }),
  };
}

export function isMcpPath(path: string): boolean {
  return path === "/mcp" || path.startsWith("/mcp/");
}

export async function handleMcp(req: Request, env: Env, path: string): Promise<Response> {
  if (req.method === "OPTIONS") return reply(null, 204);

  // Never run open: without a token configured the route refuses every call.
  if (!env.MCP_TOKEN) return reply({ error: "MCP_TOKEN is not configured" }, 503);
  if (!authorized(req, path, env.MCP_TOKEN)) return reply({ error: "Unauthorized" }, 401);

  // Stateless server: no server-to-client stream to open, no session to end.
  if (req.method === "GET") return reply({ error: "Use POST" }, 405);
  if (req.method === "DELETE") return reply(null, 204);
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return reply({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }

  const ctx = { backend: workerBackend(env), appUrl: env.APP_URL || DEFAULT_APP_URL };
  if (Array.isArray(body)) {
    const answers = (await Promise.all(body.map((m) => handleRpc(m as RpcRequest, ctx)))).filter((a) => a != null);
    return answers.length > 0 ? reply(answers) : reply(null, 202);
  }
  const answer = await handleRpc(body as RpcRequest, ctx);
  return answer ? reply(answer) : reply(null, 202);
}
