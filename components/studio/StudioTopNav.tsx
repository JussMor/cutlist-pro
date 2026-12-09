"use client";

import {
  Box,
  Boxes,
  ChevronLeft,
  DraftingCompass,
  DoorClosed,
  DoorOpen,
  MoreVertical,
  Palette,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { isValidStudioTitle } from "@/lib/studio/document";
import { cn } from "@/lib/utils";
import {
  useStudioStore,
  type ColorMode,
  type RenderMode,
} from "@/store/studioStore";

import { FurnitureModeSelector } from "./FurnitureModeSelector";
import { StudioTabs } from "./StudioTabs";

const MODES: { id: RenderMode; icon: typeof Box; label: string }[] = [
  { id: "closed", icon: DoorClosed, label: "Closed" },
  { id: "open", icon: DoorOpen, label: "Open" },
  { id: "expanded", icon: Boxes, label: "Expanded" },
];

const COLOR_MODES: { id: ColorMode; icon: typeof Box; label: string }[] = [
  { id: "uncolored", icon: DraftingCompass, label: "Uncolored" },
  { id: "colored", icon: Palette, label: "Colored" },
];

function ViewToolbar({
  activeTab,
  renderMode,
  setRenderMode,
  colorMode,
  setColorMode,
}: {
  activeTab: string;
  renderMode: RenderMode;
  setRenderMode: (m: RenderMode) => void;
  colorMode: ColorMode;
  setColorMode: (m: ColorMode) => void;
}) {
  if (activeTab !== "design") return null;
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex items-center gap-0.5 rounded-full bg-[#11151d] p-0.5">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            title={m.label}
            onClick={() => setRenderMode(m.id)}
            className={cn(
              "flex size-7 items-center justify-center rounded-full transition",
              renderMode === m.id
                ? "bg-[#e8eaee] text-[#0b0e14]"
                : "text-[#9aa4b6] hover:text-[#d7dde9]",
            )}
          >
            <m.icon className="size-4" />
          </button>
        ))}
      </div>
      <div className="flex items-center gap-0.5 rounded-full bg-[#11151d] p-0.5">
        {COLOR_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            title={m.label}
            onClick={() => setColorMode(m.id)}
            className={cn(
              "flex size-7 items-center justify-center rounded-full transition",
              colorMode === m.id
                ? "bg-[#e8eaee] text-[#0b0e14]"
                : "text-[#9aa4b6] hover:text-[#d7dde9]",
            )}
          >
            <m.icon className="size-4" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function StudioTopNav() {
  const router = useRouter();
  const pathname = usePathname();
  const docId = useStudioStore((s) => s.doc.id);
  const title = useStudioStore((s) => s.doc.title);
  const setTitle = useStudioStore((s) => s.setTitle);
  const activeTab = useStudioStore((s) => s.activeTab);
  const renderMode = useStudioStore((s) => s.renderMode);
  const setRenderMode = useStudioStore((s) => s.setRenderMode);
  const colorMode = useStudioStore((s) => s.colorMode);
  const setColorMode = useStudioStore((s) => s.setColorMode);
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
    !titleValid && "rounded-sm text-[#f4b450] ring-1 ring-[#f4b450]/50";
  const statusNode = status && (
    <span
      data-testid="studio-status"
      className={cn(
        "shrink-0 text-xs",
        status.warn ? "text-[#f4b450]" : "text-[#84c7a6]",
      )}
    >
      {status.msg}
    </span>
  );

  const moreMenu = (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Menu">
          <MoreVertical className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-44 p-1">
        <Link
          href="/studio/projects"
          className="block w-full rounded-md px-3 py-2 text-left text-xs text-[#d7dde9] hover:bg-[#11151d]"
        >
          Projects
        </Link>
        <button
          type="button"
          data-testid="studio-menu-save"
          onClick={() => void handleSave()}
          className="w-full rounded-md px-3 py-2 text-left text-xs text-[#d7dde9] hover:bg-[#11151d]"
        >
          Save
        </button>
        <button
          type="button"
          onClick={() => void handlePublish()}
          className="w-full rounded-md px-3 py-2 text-left text-xs text-[#d7dde9] hover:bg-[#11151d]"
        >
          Publish
        </button>
        <Link
          href="/studio/projects?new=1"
          data-testid="studio-menu-new-project"
          className="block w-full rounded-md px-3 py-2 text-left text-xs text-[#d7dde9] hover:bg-[#11151d]"
        >
          New project
        </Link>
      </PopoverContent>
    </Popover>
  );

  return (
    <header className="border-b border-[#1c2330]">
      {/* ── Mobile layout (< md): two rows ── */}
      <div className="md:hidden">
        {/* Row 1: back · title · menu | save */}
        <div className="flex items-center gap-2 px-3 py-2">
          <Link
            href="/studio/projects"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-[#9aa4b6] hover:bg-[#11151d] hover:text-[#d7dde9]"
            title="Volver"
          >
            <ChevronLeft className="size-4" />
          </Link>
          <input
            {...titleInputProps}
            ref={mobileTitleRef}
            data-testid="studio-title-mobile"
            className={cn(
              "min-w-0 flex-1 truncate bg-transparent px-1 text-sm font-medium text-[#d7dde9] outline-none placeholder:text-[#7d879a]",
              titleInvalidClass,
            )}
          />
          {statusNode}
          {moreMenu}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleSave()}
            disabled={saving}
            className="shrink-0 text-xs"
          >
            Save
          </Button>
        </div>
        {/* Row 2: tabs | view toolbar */}
        <div className="flex items-center justify-between gap-2 border-t border-[#1c2330] px-3 py-1.5">
          <StudioTabs />
          <ViewToolbar
            activeTab={activeTab}
            renderMode={renderMode}
            setRenderMode={setRenderMode}
            colorMode={colorMode}
            setColorMode={setColorMode}
          />
        </div>
        {/* Row 3: furniture mode (design only) */}
        {activeTab === "design" && (
          <div className="flex justify-center border-t border-[#1c2330] px-3 py-1.5">
            <FurnitureModeSelector />
          </div>
        )}
      </div>

      {/* ── Desktop layout (≥ md): single row + furniture sub-row ── */}
      <div className="hidden md:block">
        <div className="flex items-center justify-between gap-4 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/studio/projects"
              className="flex size-7 items-center justify-center rounded-full text-[#9aa4b6] hover:bg-[#11151d] hover:text-[#d7dde9]"
              title="Volver"
            >
              <ChevronLeft className="size-4" />
            </Link>
            <input
              {...titleInputProps}
              ref={desktopTitleRef}
              data-testid="studio-title"
              className={cn(
                "w-44 truncate bg-transparent px-1 text-sm font-medium text-[#d7dde9] outline-none placeholder:text-[#7d879a]",
                titleInvalidClass,
              )}
            />
            {moreMenu}
          </div>

          <StudioTabs />

          <div className="flex items-center gap-2">
            <ViewToolbar
              activeTab={activeTab}
              renderMode={renderMode}
              setRenderMode={setRenderMode}
              colorMode={colorMode}
              setColorMode={setColorMode}
            />
            {statusNode}
            <Button
              variant="outline"
              onClick={() => void handleSave()}
              disabled={saving}
              className="gap-1.5"
            >
              Save
            </Button>
            <Button
              onClick={() => void handlePublish()}
              disabled={saving}
              className="gap-1.5 bg-[#e8eaee] text-[#0b0e14] hover:bg-white"
            >
              <Upload className="size-4" />
              Publish
            </Button>
          </div>
        </div>
        {/* Furniture mode sub-row (design only) */}
        {activeTab === "design" && (
          <div className="flex justify-center border-t border-[#1c2330] px-4 py-1.5">
            <FurnitureModeSelector />
          </div>
        )}
      </div>
    </header>
  );
}
