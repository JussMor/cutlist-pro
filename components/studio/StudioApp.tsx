"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { getActiveStudioDocId, useStudioStore } from "@/store/studioStore";

import { StudioTopNav } from "./StudioTopNav";
import { CutlistPane } from "./cutlist/CutlistPane";
import { DesignPane } from "./design/DesignPane";

const PROJECTS_ROUTE = "/studio/projects";

export function StudioApp({ documentId }: { documentId?: string }) {
  const router = useRouter();
  const activeTab = useStudioStore((s) => s.activeTab);
  const load = useStudioStore((s) => s.load);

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
      <div className="flex h-screen items-center justify-center bg-[#07090d] text-sm text-[#7d879a]">
        Cargando...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-[#07090d] text-[#d7dde9]">
      <StudioTopNav />
      <div className="min-h-0 flex-1">
        {activeTab === "design" ? <DesignPane /> : <CutlistPane />}
      </div>
    </div>
  );
}
