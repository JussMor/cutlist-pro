"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { legacyModeOf } from "@/lib/studio/migrate";
import { getActiveStudioDocId, useStudioStore } from "@/store/studioStore";

import { StudioTopNav } from "./StudioTopNav";
import { CutlistPane } from "./cutlist/CutlistPane";
import { DesignPane } from "./design/DesignPane";
import { LegacyNotice } from "./design/LegacyNotice";

const PROJECTS_ROUTE = "/studio/projects";

export function StudioApp({ documentId }: { documentId?: string }) {
  const router = useRouter();
  const activeTab = useStudioStore((s) => s.activeTab);
  const load = useStudioStore((s) => s.load);
  const legacyMode = useStudioStore((s) => legacyModeOf(s.doc));

  useEffect(() => {
    if (documentId) {
      let cancelled = false;
      load(documentId)
        .then((found) => {
          // The project was deleted: there is nothing to edit here.
          if (!found && !cancelled) router.replace(PROJECTS_ROUTE);
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }

    // The editor only opens on a saved, named project. Without an id, resume the
    // last one or send the user to the project list to pick or create one.
    const wantsNew =
      new URLSearchParams(window.location.search).get("new") === "1";
    if (wantsNew) {
      router.replace(`${PROJECTS_ROUTE}?new=1`);
      return;
    }
    const activeDocId = getActiveStudioDocId();
    router.replace(activeDocId ? `/studio/${activeDocId}` : PROJECTS_ROUTE);
  }, [documentId, load, router]);

  if (!documentId) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#121110] text-sm text-[#8f8a85]">
        Cargando...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-[#121110] text-[#e7e4df]">
      <StudioTopNav />
      <div className="min-h-0 flex-1">
        {/* A design made with the old Desk / Door / Column mode: offer to rebuild it. */}
        {legacyMode ? (
          <LegacyNotice mode={legacyMode} />
        ) : activeTab === "design" ? (
          <DesignPane />
        ) : (
          <CutlistPane />
        )}
      </div>
    </div>
  );
}
