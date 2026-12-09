"use client";

import { Plus, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { deleteStudioDoc, fetchStudioDocs } from "@/lib/api/client";
import type { StudioDocSummary } from "@/lib/api/client";
import { isValidStudioTitle, normalizeStudioTitle } from "@/lib/studio/document";
import { useStudioStore } from "@/store/studioStore";

function formatDate(value: number) {
  return new Intl.DateTimeFormat("es-EC", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function StudioProjectsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<StudioDocSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // A project is only created once it has a name — never as "untitled".
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const typedName = normalizeStudioTitle(newName);
  const nameValid = isValidStudioTitle(newName);

  async function loadProjects() {
    try {
      setLoading(true);
      setError(null);
      setProjects(await fetchStudioDocs());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando proyectos");
    } finally {
      setLoading(false);
    }
  }

  async function removeProject(id: string) {
    try {
      await deleteStudioDoc(id);
      setProjects((current) => current.filter((project) => project.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error eliminando proyecto");
    }
  }

  async function createProject(event: FormEvent) {
    event.preventDefault();
    if (!nameValid || submitting) return;
    try {
      setSubmitting(true);
      setError(null);
      const { newDocument, save } = useStudioStore.getState();
      newDocument(typedName);
      const id = await save();
      router.push(`/studio/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error creando proyecto");
      setSubmitting(false);
    }
  }

  function cancelCreate() {
    setCreating(false);
    setNewName("");
  }

  useEffect(() => {
    void loadProjects();
    // "New project" links from the editor land here with ?new=1.
    if (new URLSearchParams(window.location.search).get("new") === "1") {
      setCreating(true);
    }
  }, []);

  return (
    <main className="min-h-screen bg-[#07090d] px-6 py-6 text-[#d7dde9]">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1c2330] pb-4">
          <div>
            <h1 className="text-xl font-semibold">Proyectos Studio</h1>
            <p className="mt-1 text-sm text-[#7d879a]">
              Abre, crea o elimina proyectos guardados.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              data-testid="projects-refresh"
              onClick={() => void loadProjects()}
              className="template-btn"
              disabled={loading}
            >
              <RefreshCw size={14} />
              Actualizar
            </button>
            <button
              type="button"
              data-testid="projects-new"
              onClick={() => setCreating(true)}
              className="template-btn active"
              disabled={creating}
            >
              <Plus size={14} />
              Nuevo proyecto
            </button>
          </div>
        </header>

        {creating && (
          <form
            onSubmit={createProject}
            data-testid="projects-create-form"
            className="flex flex-wrap items-end gap-3 rounded-lg border border-[#1c2330] bg-[#0b1019] p-4"
          >
            <label className="flex min-w-[220px] flex-1 flex-col gap-1.5 text-xs text-[#7d879a]">
              Nombre del proyecto
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") cancelCreate();
                }}
                maxLength={80}
                placeholder="Ej. Closet dormitorio principal"
                data-testid="projects-create-name"
                aria-invalid={typedName !== "" && !nameValid}
                className="h-11 rounded-lg border border-[#2f3850] bg-transparent px-3 text-sm text-[#d7dde9] outline-none placeholder:text-[#566074] focus-visible:border-[#f4b450] focus-visible:ring-1 focus-visible:ring-[#f4b450]/30"
              />
              {typedName !== "" && !nameValid && (
                <span className="text-[#f4b450]">
                  “{typedName}” no es un nombre válido. Escribe el nombre real
                  del proyecto.
                </span>
              )}
            </label>
            <button
              type="submit"
              data-testid="projects-create-submit"
              className="template-btn active disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!nameValid || submitting}
            >
              {submitting ? "Creando..." : "Crear proyecto"}
            </button>
            <button
              type="button"
              data-testid="projects-create-cancel"
              onClick={cancelCreate}
              className="template-btn"
              disabled={submitting}
            >
              Cancelar
            </button>
          </form>
        )}

        {error && (
          <div className="rounded-md border border-[#6b3d2d] bg-[#21130f] px-3 py-2 text-sm text-[#f2a987]">
            {error}
          </div>
        )}

        <section className="overflow-hidden rounded-lg border border-[#1c2330] bg-[#0b1019]">
          {loading ? (
            <div className="p-5 text-sm text-[#7d879a]">Cargando...</div>
          ) : projects.length === 0 ? (
            <div className="p-5 text-sm text-[#7d879a]">
              No hay proyectos guardados.
            </div>
          ) : (
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="text-left text-[#7d879a]">
                  <th className="px-4 py-3 font-medium">Proyecto</th>
                  <th className="px-4 py-3 font-medium">Actualizado</th>
                  <th className="px-4 py-3 font-medium">Publicado</th>
                  <th className="px-4 py-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => {
                  const named = isValidStudioTitle(project.title);
                  const label = named ? project.title : "Sin nombre";
                  return (
                    <tr
                      key={project.id}
                      className="border-t border-[#1c2330]"
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/studio/${project.id}`}
                          data-testid="projects-open"
                          className={
                            named
                              ? "font-semibold text-[#d7dde9] hover:text-[#f4b450]"
                              : "italic text-[#7d879a] hover:text-[#f4b450]"
                          }
                        >
                          {label}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-[#9aa4b6]">
                        {formatDate(project.updatedAt)}
                      </td>
                      <td className="px-4 py-3 text-[#9aa4b6]">
                        {project.publishedAt
                          ? formatDate(project.publishedAt)
                          : "No publicado"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          data-testid="projects-delete"
                          onClick={() => void removeProject(project.id)}
                          className="table-row-action"
                          aria-label={`Eliminar ${label}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </main>
  );
}
