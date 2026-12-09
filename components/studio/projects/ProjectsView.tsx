"use client";

import { FolderPlus, Plus, RefreshCw, Search, SearchX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  deleteStudioDoc,
  fetchStudioDocs,
  type StudioDocSummary,
} from "@/lib/api/client";
import {
  copyName,
  countProjects,
  duplicateProject,
  projectLabel,
  renameProject,
  selectProjects,
  type ProjectFilter,
  type ProjectSort,
} from "@/lib/studio/projects";
import { isValidStudioTitle } from "@/lib/studio/document";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studioStore";

import { DeleteProjectDialog } from "./DeleteProjectDialog";
import { ProjectListItem } from "./ProjectListItem";
import { ProjectNameForm } from "./ProjectNameForm";
import {
  focusRing,
  iconButton,
  primaryButton,
  secondaryButton,
  textField,
} from "./styles";

const FILTERS: { id: ProjectFilter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "published", label: "Publicados" },
  { id: "unnamed", label: "Sin nombre" },
];

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export function ProjectsView() {
  const router = useRouter();
  const [projects, setProjects] = useState<StudioDocSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ProjectFilter>("all");
  const [sort, setSort] = useState<ProjectSort>("recent");

  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<StudioDocSummary | null>(
    null,
  );
  const [focusRowId, setFocusRowId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const newButtonRef = useRef<HTMLButtonElement>(null);
  const summaryRef = useRef<HTMLParagraphElement>(null);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setProjects(await fetchStudioDocs());
      setLoaded(true);
    } catch (e) {
      setError(
        e instanceof Error && e.message
          ? e.message
          : "No se pudieron cargar los proyectos",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
    // "New project" in the editor links here with ?new=1.
    if (new URLSearchParams(window.location.search).get("new") === "1") {
      setCreating(true);
    }
  }, [loadProjects]);

  // Status messages clear themselves; screen readers get them via role="status".
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timeout);
  }, [notice]);

  const counts = useMemo(() => countProjects(projects), [projects]);
  const visible = useMemo(
    () => selectProjects(projects, { query, filter, sort }),
    [projects, query, filter, sort],
  );
  const narrowed = query.trim() !== "" || filter !== "all";
  const clearFocusRow = useCallback(() => setFocusRowId(null), []);

  // A filter chip can disappear (no unnamed projects left): fall back to "Todos".
  useEffect(() => {
    if (filter === "unnamed" && counts.unnamed === 0) setFilter("all");
    if (filter === "published" && counts.published === 0) setFilter("all");
  }, [filter, counts.unnamed, counts.published]);

  function closeCreate() {
    setCreating(false);
    newButtonRef.current?.focus();
  }

  async function createProject(name: string) {
    const { newDocument, save } = useStudioStore.getState();
    newDocument(name);
    const id = await save();
    router.push(`/studio/${id}`);
  }

  async function rename(project: StudioDocSummary, name: string) {
    const updated = await renameProject(project.id, name);
    setProjects((list) => list.map((p) => (p.id === updated.id ? updated : p)));
    setRenamingId(null);
    setFocusRowId(updated.id);
    setNotice(`Proyecto renombrado a “${updated.title}”.`);
  }

  async function duplicate(project: StudioDocSummary) {
    setBusyId(project.id);
    setError(null);
    try {
      const base = isValidStudioTitle(project.title)
        ? projectLabel(project)
        : "Proyecto";
      const name = copyName(base, projects.map(projectLabel));
      const copy = await duplicateProject(project.id, name);
      setProjects((list) => [copy, ...list]);
      setFocusRowId(copy.id);
      setNotice(`Copia creada: “${copy.title}”.`);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo duplicar el proyecto",
      );
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    const project = pendingDelete;
    if (!project) return;
    setPendingDelete(null);
    setBusyId(project.id);
    setError(null);
    try {
      await deleteStudioDoc(project.id);
      setProjects((list) => list.filter((p) => p.id !== project.id));
      setNotice(`Proyecto “${projectLabel(project)}” eliminado.`);
      summaryRef.current?.focus();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo eliminar el proyecto",
      );
      setFocusRowId(project.id);
    } finally {
      setBusyId(null);
    }
  }

  const shownFilters = FILTERS.filter(
    (f) => f.id === "all" || counts[f.id] > 0,
  );

  return (
    <div className="min-h-dvh bg-[#121110] text-[#e7e4df] [color-scheme:dark]">
      <a
        href="#lista-proyectos"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-[#ffb800] focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-[#1b1305]"
      >
        Saltar a la lista de proyectos
      </a>

      <header className="sticky top-0 z-20 border-b border-[#2b2928] bg-[#121110]/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-[#8f8a85]">
              Panelex Pro · Studio
            </p>
            <h1 className="truncate text-xl font-semibold tracking-tight text-white">
              Proyectos
            </h1>
          </div>
          <button
            ref={newButtonRef}
            type="button"
            onClick={() => setCreating(true)}
            aria-expanded={creating}
            aria-controls="nuevo-proyecto"
            data-testid="projects-new"
            className={primaryButton}
          >
            <Plus className="size-4" aria-hidden="true" />
            Nuevo proyecto
          </button>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pt-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:gap-5 sm:px-6 sm:pt-6">
        {creating && (
          <section
            id="nuevo-proyecto"
            aria-label="Nuevo proyecto"
            className="rounded-xl border border-[#3d3a38] bg-[#1a1918] p-4 sm:p-5"
          >
            <ProjectNameForm
              label="Nombre del proyecto"
              placeholder="Ej. Closet dormitorio principal"
              submitLabel="Crear proyecto"
              busyLabel="Creando…"
              onSubmit={createProject}
              onCancel={closeCreate}
              testId="projects-create"
            />
          </section>
        )}

        {error && (
          <div
            role="alert"
            data-testid="projects-error"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#6b3d2d] bg-[#21130f] px-4 py-3 text-sm text-[#f6b899]"
          >
            <span>{error}</span>
            {!loaded && (
              <button
                type="button"
                onClick={() => void loadProjects()}
                data-testid="projects-retry"
                className={secondaryButton}
              >
                Reintentar
              </button>
            )}
          </div>
        )}

        {loaded && projects.length > 0 && (
          <section
            aria-label="Buscar y filtrar"
            className="flex flex-col gap-3"
          >
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#8f8a85]"
              />
              <label htmlFor="buscar-proyectos" className="sr-only">
                Buscar proyectos por nombre
              </label>
              <input
                id="buscar-proyectos"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar proyectos"
                autoComplete="off"
                enterKeyHint="search"
                data-testid="projects-search"
                className={cn(textField, "pl-9")}
              />
            </div>

            <div
              role="group"
              aria-label="Filtrar proyectos"
              className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden"
            >
              {shownFilters.map((f) => {
                const active = filter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(f.id)}
                    data-testid={`projects-filter-${f.id}`}
                    className={cn(
                      "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors md:min-h-9",
                      focusRing,
                      active
                        ? "border-[#f2efea] bg-[#f2efea] text-[#161514]"
                        : "border-[#3d3a38] text-[#c4bfb9] hover:bg-[#262423]",
                    )}
                  >
                    {f.label}
                    <span
                      className={cn(
                        "tabular-nums",
                        active ? "text-[#4a4744]" : "text-[#8f8a85]",
                      )}
                    >
                      {counts[f.id]}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section
          id="lista-proyectos"
          aria-label="Lista de proyectos"
          aria-busy={loading}
        >
          {!loaded && loading ? (
            <div
              role="status"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
            >
              <span className="sr-only">Cargando proyectos…</span>
              {Array.from({ length: 6 }, (_, i) => (
                <div
                  key={i}
                  aria-hidden="true"
                  className="rounded-2xl border border-[#2b2928] bg-[#1a1918] p-2"
                >
                  <div className="aspect-[16/10] rounded-xl bg-[#242221] motion-safe:animate-pulse sm:aspect-[4/3]" />
                  <div className="flex flex-col gap-2.5 px-2 pt-4 pb-3">
                    <div
                      className="h-4 rounded bg-[#2a2827] motion-safe:animate-pulse"
                      style={{ width: `${45 + ((i * 17) % 34)}%` }}
                    />
                    <div className="h-3 w-28 rounded bg-[#262423] motion-safe:animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : !loaded ? null : projects.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-[#3d3a38] px-6 py-14 text-center">
              <FolderPlus
                aria-hidden="true"
                className="size-8 text-[#8f8a85]"
              />
              <h2 className="text-base font-semibold text-white">
                Aún no tienes proyectos
              </h2>
              <p className="max-w-sm text-sm leading-6 text-[#a8a39d]">
                Crea el primero para diseñar el mueble y obtener su lista de
                corte.
              </p>
              {!creating && (
                <button
                  type="button"
                  onClick={() => setCreating(true)}
                  data-testid="projects-empty-new"
                  className={cn(primaryButton, "mt-2")}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Nuevo proyecto
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between gap-3">
                <p
                  ref={summaryRef}
                  tabIndex={-1}
                  aria-live="polite"
                  data-testid="projects-summary"
                  className="min-w-0 px-1 text-[13px] text-[#a8a39d] tabular-nums focus-visible:outline-0"
                >
                  {narrowed
                    ? `Mostrando ${visible.length} de ${plural(counts.all, "proyecto", "proyectos")}`
                    : plural(counts.all, "proyecto", "proyectos")}
                  {!narrowed &&
                    counts.unnamed > 0 &&
                    ` · ${counts.unnamed} sin nombre`}
                </p>
                <div className="flex shrink-0 items-center gap-1">
                  <label htmlFor="ordenar-proyectos" className="sr-only">
                    Ordenar proyectos
                  </label>
                  <select
                    id="ordenar-proyectos"
                    value={sort}
                    onChange={(e) => setSort(e.target.value as ProjectSort)}
                    data-testid="projects-sort"
                    className={cn(
                      "h-11 rounded-lg border border-[#3d3a38] bg-[#1a1918] px-2.5 text-[13px] text-[#e7e4df] md:h-9",
                      focusRing,
                    )}
                  >
                    <option value="recent">Recientes</option>
                    <option value="name">Nombre A–Z</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void loadProjects()}
                    disabled={loading}
                    aria-label="Actualizar lista"
                    title="Actualizar lista"
                    data-testid="projects-refresh"
                    className={iconButton}
                  >
                    <RefreshCw
                      aria-hidden="true"
                      className={cn(
                        "size-4",
                        loading && "motion-safe:animate-spin",
                      )}
                    />
                  </button>
                </div>
              </div>

              {visible.length === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-[#3d3a38] px-6 py-12 text-center">
                  <SearchX
                    aria-hidden="true"
                    className="size-7 text-[#8f8a85]"
                  />
                  <p className="text-sm text-[#c4bfb9]">
                    Ningún proyecto coincide con la búsqueda.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setFilter("all");
                    }}
                    data-testid="projects-clear-search"
                    className={secondaryButton}
                  >
                    Ver todos los proyectos
                  </button>
                </div>
              ) : (
                <ul
                  role="list"
                  data-testid="projects-list"
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
                >
                  {visible.map((project) => (
                    <ProjectListItem
                      key={project.id}
                      project={project}
                      busy={busyId === project.id}
                      renaming={renamingId === project.id}
                      takeFocus={focusRowId === project.id}
                      onFocusTaken={clearFocusRow}
                      onStartRename={() => setRenamingId(project.id)}
                      onCancelRename={() => {
                        setRenamingId(null);
                        setFocusRowId(project.id);
                      }}
                      onRename={(name) => rename(project, name)}
                      onDuplicate={() => void duplicate(project)}
                      onDelete={() => setPendingDelete(project)}
                    />
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      </main>

      <DeleteProjectDialog
        projectName={pendingDelete ? projectLabel(pendingDelete) : null}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          if (pendingDelete) setFocusRowId(pendingDelete.id);
          setPendingDelete(null);
        }}
      />

      <div
        role="status"
        data-testid="projects-notice"
        className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex justify-center px-4"
      >
        {notice && (
          <p className="rounded-full border border-[#3d3a38] bg-[#262423] px-4 py-2.5 text-sm text-[#f2efea] shadow-xl">
            {notice}
          </p>
        )}
      </div>
    </div>
  );
}
