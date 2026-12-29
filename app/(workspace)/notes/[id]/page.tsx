import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { isId, readDocument } from "../../../../lib/notes";
import { localDateInTimeZone, sortCompletedTasks, sortOpenTasks } from "../../../../lib/tasks";
import { getNote, getProjects, getWorkspacePreferences, listNotes, listTasks } from "../../../../lib/workspace-data";
import { TaskForm } from "../../tasks/task-form";
import { TaskList } from "../../tasks/task-list";
import { NoteEditor } from "../editor";

export const metadata = { title: "Note" };

export default async function NotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  const [note, projects, notes, linkedTasks, preferences] = await Promise.all([
    getNote(id),
    getProjects(),
    listNotes(),
    listTasks({ sourceNote: id }),
    getWorkspacePreferences(),
  ]);
  if (!note) notFound();
  const document = readDocument(note.document);
  const project = projects.find((item) => item.id === note.project_id && !item.archived_at);
  const today = localDateInTimeZone(preferences.timeZone);
  const orderedLinkedTasks = [
    ...sortOpenTasks(linkedTasks.filter((task) => !task.completed_at)),
    ...sortCompletedTasks(linkedTasks.filter((task) => Boolean(task.completed_at))),
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={note.archived_at ? "/archive" : project ? `/projects/${project.id}` : "/inbox"}
        className="break-words text-sm font-medium text-teal-200">
        ← {note.archived_at ? "Archive" : project?.title ?? "Inbox"}
      </Link>
      <h1 className="note-heading">{note.archived_at ? "Archived note" : "Edit note"}</h1>
      {document
        ? <NoteEditor key={note.id} id={note.id} copyId={randomUUID()} initialTitle={note.title}
          initialBlocks={document.blocks.length ? document.blocks : [{ id: randomUUID(), type: "paragraph", text: "" }]}
          projectId={note.project_id ?? ""} projects={projects} revision={note.revision} archived={!!note.archived_at} />
        : <section className="note-panel space-y-2">
          <h2 className="break-words text-lg font-semibold">{note.title}</h2>
          <p className="text-sm text-zinc-400">This note uses a document format this editor cannot open.</p>
        </section>}

      {(!note.archived_at || orderedLinkedTasks.length > 0) && (
        <section aria-labelledby="linked-tasks" className="space-y-4 border-t border-zinc-800 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="linked-tasks" className="text-xl font-semibold tracking-tight">Linked tasks</h2>
            <Link href="/today" className="text-sm font-medium text-teal-200 hover:underline">Today →</Link>
          </div>
          {orderedLinkedTasks.length > 0 && (
            <TaskList
              tasks={orderedLinkedTasks}
              today={today}
              projects={projects}
              notes={notes}
              empty="No tasks linked to this note."
              hideNoteLink
            />
          )}
          {!note.archived_at && (
            <TaskForm
              initialId={randomUUID()}
              projects={projects}
              lockedSourceNoteId={note.id}
              defaultProjectId={project?.id ?? ""}
              heading="Add linked task"
              submitLabel="Add linked task"
            />
          )}
        </section>
      )}
    </div>
  );
}
