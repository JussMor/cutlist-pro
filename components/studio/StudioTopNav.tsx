"use client";

import { ChevronLeft, MoreVertical, Upload } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { isValidStudioTitle } from "@/lib/studio/document";
import { cn } from "@/lib/utils";
import { useStudioStore } from "@/store/studioStore";

import { FurnitureModeSelector } from "./FurnitureModeSelector";
import { StudioTabs } from "./StudioTabs";

export function StudioTopNav() {
  const router = useRouter();
  const pathname = usePathname();
  const docId = useStudioStore((s) => s.doc.id);
  const title = useStudioStore((s) => s.doc.title);
  const setTitle = useStudioStore((s) => s.setTitle);
  const activeTab = useStudioStore((s) => s.activeTab);
  const save = useStudioStore((s) => s.save);
  const publish = useStudioStore((s) => s.publish);
  const saving = useStudioStore((s) => s.saving);

  const titleValid = isValidStudioTitle(title);
  const [status, setStatus] = useState<{ msg: string; warn: boolean } | null>(
    null,
  );
  const mobileTitleRef = useRef<HTMLInputElement>(null);
  const desktopTitleRef = useRef<HTMLInputElement>(null);
  // Title last known to match the server, per document. Switching documents
  // (load / new) must only move this baseline — it is never a reason to save.
  const syncedRef = useRef({ docId, title });

  const flash = (msg: string, warn = false) => {
    setStatus({ msg, warn });
    setTimeout(() => setStatus(null), 2500);
  };
  const syncDocumentRoute = (id: string) => {
    const target = `/studio/${id}`;
    if (pathname !== target) router.replace(target);
  };
  /** Blocks the save and sends the user to the title field. */
  const requireTitle = () => {
    flash("Name the project to save", true);
    // Only one of the two inputs is laid out (mobile vs desktop).
    const input = [desktopTitleRef.current, mobileTitleRef.current].find(
      (el) => el && el.offsetParent !== null,
    );
    input?.focus();
    input?.select();
  };
  const handleSave = async () => {
    if (!titleValid) {
      requireTitle();
      return;
    }
    try {
      const id = await save();
      syncedRef.current = { docId, title };
      syncDocumentRoute(id);
      flash("Saved");
    } catch {
      flash("Save failed", true);
    }
  };
  const handlePublish = async () => {
    if (!titleValid) {
      requireTitle();
      return;
    }
    try {
      const id = await publish();
      syncedRef.current = { docId, title };
      syncDocumentRoute(id);
      flash("Published");
    } catch {
      flash("Publish failed", true);
    }
  };
  const handleTitleBlur = () => {
    if (titleValid) {
      if (title !== syncedRef.current.title) void handleSave();
      return;
    }
    // Cleared the name of a saved project: put the saved name back.
    const synced = syncedRef.current;
    if (synced.docId === docId && isValidStudioTitle(synced.title)) {
      setTitle(synced.title);
    }
  };

  useEffect(() => {
    if (syncedRef.current.docId !== docId) {
      syncedRef.current = { docId, title };
      return;
    }
    if (title === syncedRef.current.title || !isValidStudioTitle(title)) return;
    const timeout = setTimeout(() => {
      const synced = syncedRef.current;
      if (synced.docId === docId && synced.title === title) return;
      save()
        .then((id) => {
          syncedRef.current = { docId, title };
          syncDocumentRoute(id);
          flash("Saved");
        })
        .catch(() => flash("Save failed", true));
    }, 700);
    return () => clearTimeout(timeout);
  }, [docId, save, title, pathname, router]);

  const titleInputProps = {
    value: title,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setTitle(e.target.value),
    onBlur: handleTitleBlur,
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") e.currentTarget.blur();
    },
    placeholder: "Project name",
    "aria-label": "Project name",
    "aria-invalid": !titleValid,
  };
  const titleInvalidClass =
    !titleValid && "text-[#ffb800] ring-1 ring-[#ffb800]/60";
  const statusNode = status && (
    <span
      data-testid="studio-status"
      className={cn(
        "shrink-0 text-xs",
        status.warn ? "text-[#ffb800]" : "text-[#84c7a6]",
      )}
    >
      {status.msg}
    </span>
  );

  const pillButton =
    "flex size-9 shrink-0 items-center justify-center rounded-full text-[#a8a39d] transition-colors hover:bg-[#353230] hover:text-[#f2efea] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#ffb800]";
  const titleClass =
    "min-w-0 truncate rounded-md bg-transparent px-1.5 py-1 text-[15px] font-medium text-[#f2efea] outline-none placeholder:text-[#8f8a85] focus-visible:bg-[#161514]";

  const moreMenu = (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Project menu"
          data-testid="studio-menu"
          className={pillButton}
        >
          <MoreVertical className="size-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-48 rounded-xl p-1">
        <Link
          href="/studio/projects"
          data-testid="studio-menu-projects"
          className="block w-full rounded-lg px-3 py-2.5 text-left text-sm text-[#e7e4df] hover:bg-[#2a2827] focus-visible:bg-[#2a2827] focus-visible:outline-none"
        >
          Projects
        </Link>
        <button
          type="button"
          data-testid="studio-menu-save"
          onClick={() => void handleSave()}
          className="block w-full rounded-lg px-3 py-2.5 text-left text-sm text-[#e7e4df] hover:bg-[#2a2827] focus-visible:bg-[#2a2827] focus-visible:outline-none"
        >
          Save
        </button>
        <button
          type="button"
          data-testid="studio-menu-publish"
          onClick={() => void handlePublish()}
          className="block w-full rounded-lg px-3 py-2.5 text-left text-sm text-[#e7e4df] hover:bg-[#2a2827] focus-visible:bg-[#2a2827] focus-visible:outline-none"
        >
          Publish
        </button>
        <Link
          href="/studio/projects?new=1"
          data-testid="studio-menu-new-project"
          className="block w-full rounded-lg px-3 py-2.5 text-left text-sm text-[#e7e4df] hover:bg-[#2a2827] focus-visible:bg-[#2a2827] focus-visible:outline-none"
        >
          New project
        </Link>
      </PopoverContent>
    </Popover>
  );

  const backLink = (
    <Link
      href="/studio/projects"
      aria-label="Volver a proyectos"
      title="Volver a proyectos"
      data-testid="studio-back"
      className={pillButton}
    >
      <ChevronLeft className="size-[18px]" />
    </Link>
  );
  const saveButton = (
    <button
      type="button"
      onClick={() => void handleSave()}
      disabled={saving}
      data-testid="studio-save"
      className="inline-flex h-11 shrink-0 items-center rounded-full bg-[#242221] px-4 text-sm font-medium text-[#f2efea] transition-colors hover:bg-[#302e2c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800] disabled:opacity-50"
    >
      Save
    </button>
  );

  return (
    <header className="px-2 pt-2 pb-1 sm:px-3 sm:pt-3">
      {/* ── Compact layout (< lg): two rows. The view toggles float on the 3D pane. ── */}
      <div className="flex flex-col gap-2 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="flex h-11 min-w-0 flex-1 items-center gap-0.5 rounded-full bg-[#242221] px-1">
            {backLink}
            <input
              {...titleInputProps}
              ref={mobileTitleRef}
              data-testid="studio-title-mobile"
              className={cn(titleClass, "flex-1", titleInvalidClass)}
            />
            {moreMenu}
          </div>
          {saveButton}
        </div>
        <div className="flex items-center justify-between gap-2">
          <StudioTabs />
          {statusNode}
          {activeTab === "design" && <FurnitureModeSelector />}
        </div>
      </div>

      {/* ── Wide layout (≥ lg): one row of pills ── */}
      <div className="hidden items-center gap-2 lg:flex">
        <div className="flex h-11 min-w-0 items-center gap-0.5 rounded-full bg-[#242221] px-1">
          {backLink}
          <input
            {...titleInputProps}
            ref={desktopTitleRef}
            data-testid="studio-title"
            className={cn(titleClass, "w-48", titleInvalidClass)}
          />
          {moreMenu}
        </div>
        <StudioTabs />
        {activeTab === "design" && <FurnitureModeSelector />}
        <div className="ml-auto flex items-center gap-2">
          {statusNode}
          {saveButton}
          <button
            type="button"
            onClick={() => void handlePublish()}
            disabled={saving}
            data-testid="studio-publish"
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#ffb800] px-4 text-sm font-medium text-[#1b1305] transition-colors hover:bg-[#ffc933] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2efea] disabled:opacity-50"
          >
            <Upload className="size-4" />
            Publish
          </button>
        </div>
      </div>
    </header>
  );
}
