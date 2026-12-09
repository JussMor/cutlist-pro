/**
 * lib/studio/projects.ts
 * Helpers for the Studio project list: filtering, sorting, date labels, and the
 * rename / duplicate operations (both are load → edit → save on the full record).
 */
import {
  loadStudioDoc,
  saveStudioDoc,
  type StudioDocSummary,
} from "@/lib/api/client";

import {
  createStudioDocument,
  isValidStudioTitle,
  normalizeStudioTitle,
} from "./document";
import { buildStudioPreview } from "./preview";

export type ProjectFilter = "all" | "published" | "unnamed";
export type ProjectSort = "recent" | "name";

export const UNNAMED_LABEL = "Sin nombre";

export function projectLabel(project: StudioDocSummary): string {
  return isValidStudioTitle(project.title)
    ? normalizeStudioTitle(project.title)
    : UNNAMED_LABEL;
}

/** Lowercase, accent-insensitive form used to match search text. */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function countProjects(projects: StudioDocSummary[]) {
  let published = 0;
  let unnamed = 0;
  for (const project of projects) {
    if (project.publishedAt) published += 1;
    if (!isValidStudioTitle(project.title)) unnamed += 1;
  }
  return { all: projects.length, published, unnamed };
}

export function selectProjects(
  projects: StudioDocSummary[],
  options: { query: string; filter: ProjectFilter; sort: ProjectSort },
): StudioDocSummary[] {
  const needle = fold(options.query.trim());
  const visible = projects.filter((project) => {
    const named = isValidStudioTitle(project.title);
    if (options.filter === "published" && !project.publishedAt) return false;
    if (options.filter === "unnamed" && named) return false;
    return needle === "" || fold(projectLabel(project)).includes(needle);
  });

  if (options.sort === "recent") {
    return visible.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  // By name: unnamed projects go last, then most recent first among ties.
  const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });
  return visible.sort((a, b) => {
    const aNamed = isValidStudioTitle(a.title);
    const bNamed = isValidStudioTitle(b.title);
    if (aNamed !== bNamed) return aNamed ? -1 : 1;
    return (
      collator.compare(projectLabel(a), projectLabel(b)) ||
      b.updatedAt - a.updatedAt
    );
  });
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const relative = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
const shortDate = new Intl.DateTimeFormat("es-EC", { dateStyle: "medium" });
const fullDate = new Intl.DateTimeFormat("es-EC", {
  dateStyle: "long",
  timeStyle: "short",
});

/** "hace 5 minutos", "ayer", "hace 3 días"; a plain date once it is a week old. */
export function formatWhen(timestamp: number, now = Date.now()): string {
  const elapsed = now - timestamp;
  if (elapsed < MINUTE) return "ahora";
  if (elapsed < HOUR) return relative.format(-Math.floor(elapsed / MINUTE), "minute");
  if (elapsed < DAY) return relative.format(-Math.floor(elapsed / HOUR), "hour");
  if (elapsed < 7 * DAY) return relative.format(-Math.floor(elapsed / DAY), "day");
  return shortDate.format(new Date(timestamp));
}

export function formatFullDate(timestamp: number): string {
  return fullDate.format(new Date(timestamp));
}

/** Renames a saved project. Returns the summary to show in the list. */
export async function renameProject(
  id: string,
  title: string,
): Promise<StudioDocSummary> {
  const record = await loadStudioDoc(id);
  if (!record) throw new Error("El proyecto ya no existe");
  const name = normalizeStudioTitle(title);
  const updatedAt = Date.now();
  await saveStudioDoc({
    ...record,
    title: name,
    document: { ...record.document, title: name, updatedAt },
  });
  return {
    id,
    title: name,
    publishedAt: record.publishedAt,
    updatedAt,
    preview: buildStudioPreview(record.document),
  };
}

/** Saves a copy of a project under a new id and name. The copy is unpublished. */
export async function duplicateProject(
  id: string,
  title: string,
): Promise<StudioDocSummary> {
  const record = await loadStudioDoc(id);
  if (!record) throw new Error("El proyecto ya no existe");
  const blank = createStudioDocument(title);
  const document = {
    ...record.document,
    id: blank.id,
    title: blank.title,
    createdAt: blank.createdAt,
    updatedAt: blank.updatedAt,
  };
  await saveStudioDoc({ id: document.id, title: document.title, document });
  return {
    id: document.id,
    title: document.title,
    updatedAt: document.updatedAt,
    preview: buildStudioPreview(document),
  };
}

/** "Closet" → "Closet (copia)", avoiding names already in the list. */
export function copyName(source: string, existing: string[]): string {
  const taken = new Set(existing.map((name) => fold(name)));
  const base = `${source} (copia)`;
  if (!taken.has(fold(base))) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${source} (copia ${n})`;
    if (!taken.has(fold(candidate))) return candidate;
  }
}
