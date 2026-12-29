import Link from "next/link";
import { randomUUID } from "node:crypto";
import { getProjects } from "../../../../lib/workspace-data";
import { NoteEditor } from "../editor";

export const metadata = { title: "New note" };

export default async function NewNotePage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const [{ project }, projects] = await Promise.all([searchParams, getProjects()]);
  const active = projects.filter((item) => !item.archived_at);
  const selected = active.find((item) => item.id === project);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href={selected ? `/projects/${selected.id}` : "/inbox"} className="text-sm font-medium text-teal-200">
        ← {selected?.title ?? "Inbox"}
      </Link>
      <h1 className="note-heading">New note</h1>
      <NoteEditor id={randomUUID()} copyId={randomUUID()} initialTitle=""
        initialBlocks={[{ id: randomUUID(), type: "paragraph", text: "" }]}
        projectId={selected?.id ?? ""} projects={active} />
    </div>
  );
}
