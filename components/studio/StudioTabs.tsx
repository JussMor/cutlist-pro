"use client";

import { cn } from "@/lib/utils";
import { useStudioStore, type StudioTab } from "@/store/studioStore";

export function StudioTabs() {
  const tab = useStudioStore((s) => s.activeTab);
  const setTab = useStudioStore((s) => s.setActiveTab);

  const items: { id: StudioTab; label: string }[] = [
    { id: "design", label: "Diseño" },
    { id: "cutlist", label: "Despiece" },
  ];

  return (
    <div
      role="group"
      aria-label="Vista"
      className="flex h-11 shrink-0 items-center gap-0.5 rounded-full bg-[#242221] p-1"
    >
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          aria-pressed={tab === it.id}
          onClick={() => setTab(it.id)}
          data-testid={`studio-tab-${it.id}`}
          className={cn(
            "h-9 rounded-full px-4 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb800]",
            tab === it.id
              ? "bg-[#f2efea] font-medium text-[#161514]"
              : "text-[#a8a39d] hover:text-[#f2efea]",
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}
