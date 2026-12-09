"use client";

import {
  Copy,
  FolderOpen,
  Loader2,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { StudioDocSummary } from "@/lib/api/client";
import { isValidStudioTitle } from "@/lib/studio/document";
import {
  formatFullDate,
  formatWhen,
  projectLabel,
} from "@/lib/studio/projects";
import { cn } from "@/lib/utils";

import { ProjectNameForm } from "./ProjectNameForm";
import { ProjectThumbnail } from "./ProjectThumbnail";
import { focusRing, iconButton } from "./styles";

export function ProjectListItem({
  project,
  busy,
  renaming,
  takeFocus,
  onFocusTaken,
  onStartRename,
  onCancelRename,
  onRename,
  onDuplicate,
  onDelete,
}: {
  project: StudioDocSummary;
  /** A duplicate or delete is running for this row. */
  busy: boolean;
  renaming: boolean;
  /** Move keyboard focus to this row's link (after a dialog or form closes). */
  takeFocus: boolean;
  onFocusTaken: () => void;
  onStartRename: () => void;
  onCancelRename: () => void;
  onRename: (name: string) => Promise<void>;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  const named = isValidStudioTitle(project.title);
  const label = projectLabel(project);
  const href = `/studio/${project.id}`;
  const keepFocusRef = useRef(false);
  const deleteAfterCloseRef = useRef(false);

  useEffect(() => {
    if (!takeFocus || renaming) return;
    linkRef.current?.focus();
    onFocusTaken();
  }, [takeFocus, renaming, onFocusTaken]);

  return (
    <li
      aria-busy={busy || undefined}
      data-testid="projects-row"
      className={cn(
        "group relative flex flex-col rounded-2xl border border-[#2b2928] bg-[#1a1918] p-2 transition-colors hover:border-[#4a4744]",
        busy && "opacity-60",
      )}
    >
      <ProjectThumbnail
        preview={project.preview}
        className="aspect-[16/10] w-full rounded-xl bg-[#242221] sm:aspect-[4/3]"
      />

      {renaming ? (
        <div className="px-2 pt-3 pb-1">
          <ProjectNameForm
            label={
              named ? `Nuevo nombre para “${label}”` : "Nombre del proyecto"
            }
            initialName={named ? label : ""}
            placeholder="Ej. Closet dormitorio principal"
            submitLabel="Guardar"
            busyLabel="Guardando…"
            onSubmit={onRename}
            onCancel={onCancelRename}
            testId="projects-rename"
            stacked
          />
        </div>
      ) : (
        <div className="flex items-start gap-1 pt-2.5 pr-0.5 pb-1 pl-2">
          <div className="min-w-0 flex-1 py-0.5">
            <Link
              ref={linkRef}
              href={href}
              data-testid="projects-open"
              className={cn(
                // The ::after stretches the link over the whole card: one big tap target.
                "block truncate text-[15px] leading-6 font-medium after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-0 focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[#ffb800]",
                named ? "text-[#f2efea]" : "text-[#a8a39d]",
              )}
            >
              {label}
            </Link>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-5 text-[#a8a39d]">
              <time
                dateTime={new Date(project.updatedAt).toISOString()}
                title={`Actualizado el ${formatFullDate(project.updatedAt)}`}
              >
                <span className="sr-only">Actualizado </span>
                {formatWhen(project.updatedAt)}
              </time>
              <span aria-hidden="true" className="text-[#5c5855]">
                ·
              </span>
              {project.publishedAt ? (
                <span
                  title={`Publicado el ${formatFullDate(project.publishedAt)}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#10261c] px-2 py-px text-xs font-medium text-[#8fd6b0]"
                >
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-[#5fc592]"
                  />
                  Publicado
                </span>
              ) : (
                <span>Borrador</span>
              )}
            </p>
            {!named && (
              <button
                type="button"
                onClick={onStartRename}
                disabled={busy}
                data-testid="projects-name-it"
                className={cn(
                  "relative z-10 mt-2 inline-flex min-h-11 items-center rounded-lg border border-[#5a4520] px-3 text-[13px] font-medium text-[#ffb800] transition-colors hover:bg-[#2a2010] disabled:opacity-50 md:min-h-9",
                  focusRing,
                )}
              >
                Poner nombre
              </button>
            )}
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={busy}
              aria-label={`Acciones de ${label}`}
              data-testid="projects-actions"
              className={cn(iconButton, "relative z-10")}
            >
              {busy ? (
                <Loader2 className="size-[18px] motion-safe:animate-spin" />
              ) : (
                <MoreVertical className="size-[18px]" />
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              onCloseAutoFocus={(e) => {
                // Rename and delete move focus themselves (to the name field,
                // to the dialog). Letting the menu refocus its button afterwards
                // would pull focus back out of them.
                if (!keepFocusRef.current) return;
                keepFocusRef.current = false;
                e.preventDefault();
                // The dialog opens only now, once the menu is gone, so its
                // first button gets focus and keeps it.
                if (deleteAfterCloseRef.current) {
                  deleteAfterCloseRef.current = false;
                  onDelete();
                }
              }}
            >
              <DropdownMenuItem asChild>
                <Link href={href} data-testid="projects-action-open">
                  <FolderOpen />
                  Abrir
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  keepFocusRef.current = true;
                  onStartRename();
                }}
                data-testid="projects-action-rename"
              >
                <Pencil />
                {named ? "Renombrar" : "Poner nombre"}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={onDuplicate}
                data-testid="projects-action-duplicate"
              >
                <Copy />
                Duplicar
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => {
                  keepFocusRef.current = true;
                  deleteAfterCloseRef.current = true;
                }}
                data-testid="projects-action-delete"
              >
                <Trash2 />
                Eliminar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </li>
  );
}
