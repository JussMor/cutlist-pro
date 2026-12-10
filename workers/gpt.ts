/**
 * workers/gpt.ts
 * The /gpt routes of the backend Worker: the MCP tools as REST "Actions" for
 * a custom GPT, so anyone with the GPT's link can use CutList Pro from ChatGPT
 * without adding a connector.
 *
 *   GET  /gpt/openapi.json   the schema ChatGPT imports (public, no secrets)
 *   GET  /gpt/privacy        the privacy page a shared GPT must link to
 *   ...  /gpt/*              the actions; Authorization: Bearer <MCP_TOKEN>
 */
import { gptOpenApi, matchGptRoute } from "../lib/mcp/openapi";
import { runTool, ToolError } from "../lib/mcp/server";

import { Env } from "./env";
import { DEFAULT_APP_URL, workerBackend } from "./mcp";
import { bearerOf, sameSecret } from "./token";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const PRIVACY_HTML = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CutList Pro · Privacidad del asistente</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:40rem;margin:2rem auto;padding:0 1rem;color:#222}</style></head>
<body>
<h1>CutList Pro · Privacidad del asistente</h1>
<p>El asistente de CutList Pro en ChatGPT y Claude crea y cambia proyectos de muebles en CutList Pro.</p>
<h2>Qué recibe este servidor</h2>
<ul>
<li>El nombre del proyecto y su diseño: medidas, columnas, bloques, puertas, cajones y colores.</li>
<li>La foto no llega a este servidor. La lee el asistente (ChatGPT o Claude) según su propia política.</li>
</ul>
<h2>Qué guarda</h2>
<ul>
<li>Los proyectos creados o cambiados, en la base de datos de CutList Pro, hasta que se borren desde la app.</li>
<li>No guarda datos personales, no usa cookies y no comparte datos con terceros.</li>
</ul>
<h2>Contacto</h2>
<p>Para borrar un proyecto o hacer una consulta, escribe al dueño de esta instancia de CutList Pro.</p>
</body></html>`;

export function isGptPath(path: string): boolean {
  return path === "/gpt" || path.startsWith("/gpt/");
}

export async function handleGpt(req: Request, env: Env, path: string, url: URL): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (path === "/gpt/openapi.json" && req.method === "GET") return reply(gptOpenApi(url.origin));
  if (path === "/gpt/privacy" && req.method === "GET") {
    return new Response(PRIVACY_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }

  // Never run open: without a token configured the actions refuse every call.
  if (!env.MCP_TOKEN) return reply({ error: "MCP_TOKEN is not configured" }, 503);
  if (!sameSecret(bearerOf(req), env.MCP_TOKEN)) return reply({ error: "Unauthorized" }, 401);

  let body: Record<string, unknown> | null = null;
  if (req.method === "POST" || req.method === "PUT") {
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return reply({ error: "The body must be JSON" }, 400);
    }
  }
  const route = matchGptRoute(req.method, path, url.searchParams, body);
  if (!route) return reply({ error: "Not found" }, 404);

  const ctx = { backend: workerBackend(env), appUrl: env.APP_URL || DEFAULT_APP_URL };
  try {
    return reply(await runTool(route.tool, route.args, ctx));
  } catch (error) {
    if (error instanceof ToolError) {
      return reply({ error: error.message }, /^No project/.test(error.message) ? 404 : 400);
    }
    throw error;
  }
}
