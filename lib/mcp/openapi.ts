/**
 * lib/mcp/openapi.ts
 * The MCP tools as REST "Actions" for a custom GPT in ChatGPT. Same tools,
 * same schemas, same answers: each operationId is the MCP tool name, so one
 * set of instructions works for the connector and for the GPT.
 */
import { SERVER_INFO, SPEC_SCHEMA, TOOLS } from "./server";

export type ToolName = (typeof TOOLS)[number]["name"];

/** Every REST action, and the MCP tool it runs. */
export const GPT_ROUTES: { method: "GET" | "POST" | "PUT"; path: string; tool: ToolName }[] = [
  { method: "GET", path: "/gpt/guide", tool: "get_photo_guide" },
  { method: "GET", path: "/gpt/materials", tool: "list_materials" },
  { method: "GET", path: "/gpt/designs", tool: "list_designs" },
  { method: "GET", path: "/gpt/designs/{id}", tool: "get_design" },
  { method: "POST", path: "/gpt/designs", tool: "create_design" },
  { method: "PUT", path: "/gpt/designs/{id}", tool: "update_design" },
];

const describe = (name: ToolName) => {
  const tool = TOOLS.find((t) => t.name === name)!;
  // ChatGPT keeps action descriptions under 300 characters.
  return { summary: tool.title, description: tool.description.slice(0, 300) };
};

const RESULT = {
  description: "The tool's answer.",
  content: { "application/json": { schema: { type: "object", additionalProperties: true } } },
};
const PROBLEM = {
  description: "A mistake the caller can fix: the message says what to change.",
  content: {
    "application/json": { schema: { type: "object", properties: { error: { type: "string" } } } },
  },
};
const ID_PARAM = { name: "id", in: "path", required: true, schema: { type: "string" } };

/** The OpenAPI document ChatGPT imports when the GPT's action is set up. */
export function gptOpenApi(serverUrl: string) {
  const op = (name: ToolName, extra: Record<string, unknown> = {}) => ({
    operationId: name,
    ...describe(name),
    ...extra,
    responses: { "200": RESULT, "400": PROBLEM, "404": PROBLEM },
  });
  return {
    openapi: "3.1.0",
    info: {
      title: SERVER_INFO.title,
      version: SERVER_INFO.version,
      description: "Build CutList Pro furniture projects and cut lists from a photo.",
    },
    servers: [{ url: serverUrl.replace(/\/$/, "") }],
    components: {
      schemas: { DesignSpec: SPEC_SCHEMA },
      securitySchemes: { token: { type: "http", scheme: "bearer" } },
    },
    security: [{ token: [] }],
    paths: {
      "/gpt/guide": { get: op("get_photo_guide") },
      "/gpt/materials": {
        get: op("list_materials", {
          parameters: [{ name: "in_stock_only", in: "query", required: false, schema: { type: "boolean" } }],
        }),
      },
      "/gpt/designs": {
        get: op("list_designs", {
          parameters: [
            { name: "query", in: "query", required: false, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 100 } },
          ],
        }),
        post: op("create_design", {
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["title", "spec"],
                  properties: { title: { type: "string" }, spec: { $ref: "#/components/schemas/DesignSpec" } },
                },
              },
            },
          },
        }),
      },
      "/gpt/designs/{id}": {
        get: op("get_design", { parameters: [ID_PARAM] }),
        put: op("update_design", {
          parameters: [ID_PARAM],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["spec"],
                  properties: { title: { type: "string" }, spec: { $ref: "#/components/schemas/DesignSpec" } },
                },
              },
            },
          },
        }),
      },
    },
  };
}

/** The tool and its arguments for a REST call, or null when no action matches. */
export function matchGptRoute(
  method: string,
  path: string,
  query: URLSearchParams,
  body: Record<string, unknown> | null,
): { tool: ToolName; args: Record<string, unknown> } | null {
  for (const route of GPT_ROUTES) {
    if (route.method !== method) continue;
    const pattern = new RegExp(`^${route.path.replace("{id}", "([^/]+)")}$`);
    const m = path.match(pattern);
    if (!m) continue;
    const args: Record<string, unknown> = { ...(body ?? {}) };
    if (m[1]) args.id = decodeURIComponent(m[1]);
    const inStock = query.get("in_stock_only");
    if (inStock != null) args.in_stock_only = inStock === "true" || inStock === "1";
    const q = query.get("query");
    if (q != null) args.query = q;
    const limit = query.get("limit");
    if (limit != null && Number.isFinite(Number(limit))) args.limit = Number(limit);
    return { tool: route.tool, args };
  }
  return null;
}
