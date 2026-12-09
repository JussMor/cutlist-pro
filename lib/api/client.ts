import {
  CutResult,
  OptimizeRequestOptions,
  Panel,
  PricingConfig,
  StockSheet,
} from "@/lib/domain/types";
import type { StudioDocument } from "@/lib/studio/document";
import type { StudioPreview } from "@/lib/studio/preview";

function resolveApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }

  if (typeof window !== "undefined") {
    const isLocalhost =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";

    // In production, same-origin keeps frontend+API working behind one domain.
    return isLocalhost ? "http://127.0.0.1:8787" : "";
  }

  return "http://127.0.0.1:8787";
}

const API_BASE = resolveApiBase();

/** The worker answers errors as `{ "error": "..." }`; show the message, not the JSON. */
function errorMessage(body: string): string {
  try {
    const data = JSON.parse(body) as { error?: unknown };
    if (typeof data.error === "string") return data.error;
  } catch {
    // Not JSON: fall through to the raw body.
  }
  return body;
}

async function parse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.text();
    throw new Error(errorMessage(body) || `Request failed: ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function fetchSheets(forceRefresh = false): Promise<StockSheet[]> {
  const url = forceRefresh
    ? `${API_BASE}/api/sheets?refresh=1`
    : `${API_BASE}/api/sheets`;
  const res = await fetch(url, { cache: "no-store" });
  const data = await parse<{ sheets: StockSheet[] }>(res);
  return data.sheets;
}

export async function optimize(
  panels: Panel[],
  sheets: StockSheet[],
  pricingConfig: PricingConfig,
  optimizerOptions?: OptimizeRequestOptions,
): Promise<CutResult> {
  const res = await fetch(`${API_BASE}/api/optimize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ panels, sheets, pricingConfig, optimizerOptions }),
  });
  const data = await parse<{ result: CutResult }>(res);
  return data.result;
}

// ════════════════════════ STUDIO DOCUMENTS ════════════════════════

export interface StudioDocRecord {
  id: string;
  title: string;
  document: StudioDocument;
  publishedAt?: number;
}

export interface StudioDocSummary {
  id: string;
  title: string;
  publishedAt?: number;
  updatedAt: number;
  /** Compact front view of the design, drawn on the project card. */
  preview?: StudioPreview;
}

export async function fetchStudioDocs(): Promise<StudioDocSummary[]> {
  const res = await fetch(`${API_BASE}/api/studio`, { cache: "no-store" });
  const data = await parse<{ documents: StudioDocSummary[] }>(res);
  return data.documents;
}

export async function loadStudioDoc(
  id: string,
): Promise<StudioDocRecord | null> {
  const res = await fetch(`${API_BASE}/api/studio/${id}`, { cache: "no-store" });
  if (res.status === 404) return null;
  const data = await parse<{ document: StudioDocRecord }>(res);
  return data.document;
}

export async function saveStudioDoc(record: StudioDocRecord): Promise<void> {
  await parse(
    await fetch(`${API_BASE}/api/studio`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
    }),
  );
}

export async function deleteStudioDoc(id: string): Promise<void> {
  await parse(
    await fetch(`${API_BASE}/api/studio/${id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
    }),
  );
}
