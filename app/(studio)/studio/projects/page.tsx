import type { Metadata } from "next";

import { ProjectsView } from "@/components/studio/projects/ProjectsView";

export const metadata: Metadata = {
  title: "Proyectos · Panelex Pro",
  description: "Abre, crea y organiza tus proyectos de Studio.",
};

export default function StudioProjectsPage() {
  return <ProjectsView />;
}
