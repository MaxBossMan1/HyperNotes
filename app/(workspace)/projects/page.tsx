import Link from "next/link";
import { randomUUID } from "node:crypto";
import { getProjects } from "../../../lib/workspace-data";
import { SectionContent } from "../../section-content";
import { ProjectForm } from "./project-form";

export const metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const projects = (await getProjects()).filter((project) => !project.archived_at);
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h1 className="note-heading">Projects</h1>
        <p className="text-sm text-zinc-400">Group related notes in one place.</p>
      </div>
      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        {projects.length
          ? <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
            {projects.map((project) => (
              <li key={project.id}>
                <Link href={`/projects/${project.id}`} className="note-panel flex h-full items-start justify-between gap-4 hover:border-teal-200/60">
                  <span className="min-w-0 break-words font-semibold">{project.title}</span>
                  <span aria-hidden="true" className="text-teal-200">→</span>
                </Link>
              </li>
            ))}
          </ul>
          : <div className="note-panel"><SectionContent section="projects" /></div>}
        <ProjectForm id={randomUUID()} />
      </div>
    </section>
  );
}
