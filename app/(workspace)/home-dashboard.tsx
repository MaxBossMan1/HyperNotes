"use client";

import Link from "next/link";
import { startTransition, useActionState, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { NoteSummary, Project } from "../../lib/notes";
import {
  accentOptions,
  defaultAccentColor,
  defaultWidgetOrder,
  moveWidgetInOrder,
  visibleWidgetsInOrder,
  widgetMetadata,
  type AccentColor,
  type DashboardWidgetId,
} from "../../lib/preferences";
import { taskDueState, type Task } from "../../lib/tasks";
import { sections, type Section } from "../workspace";
import {
  BoatWireframeIllustration,
  CalendarIcon,
  ChevronRightIcon,
  DocumentPageIcon,
  InboxIcon,
  LayersIcon,
  PlusIcon,
  SlidersIcon,
} from "./icons";
import { saveDashboardPreferences, type DashboardPreferencesState } from "./preferences-actions";
import { mutateTask, type TaskItemState } from "./tasks/actions";
import { useWorkspaceTheme } from "./workspace-shell";

type ExampleMap = Record<Section, { title: string; detail: string } | null>;

const initialPrefState: DashboardPreferencesState = {};
const initialTaskState: TaskItemState = {};

function EmptyOrSynthetic({
  section,
  examples,
}: {
  section: Section;
  examples: ExampleMap;
}) {
  const example = examples[section];
  if (!example) {
    return <p className="text-sm text-zinc-400">{sections[section].empty}</p>;
  }
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-[var(--accent-text)]">Synthetic example</p>
      <p className="font-medium text-zinc-100">{example.title}</p>
      <p className="text-sm text-zinc-400">{example.detail}</p>
    </div>
  );
}

function HomeTodayTaskCard({
  task,
  dueKind,
  project,
}: {
  task: Task;
  dueKind: "overdue" | "today";
  project?: Project;
}) {
  const [copyId] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useActionState(
    (previous: TaskItemState, form: FormData) => mutateTask(task.id, copyId, previous, form),
    initialTaskState,
  );

  return (
    <li className="rounded-xl border border-zinc-800 bg-[#222428] px-3 py-2 sm:px-3.5 sm:py-3">
      <div className="flex items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          <form action={action} className="shrink-0">
            <input type="hidden" name="revision" value={state.revision ?? task.revision} />
            <button
              type="submit"
              name="operation"
              value="complete"
              disabled={pending}
              aria-label={`Complete ${task.title}`}
              className="group inline-flex size-9 items-center justify-center rounded-lg hover:bg-zinc-700/40 disabled:opacity-50"
            >
              <span className="inline-flex size-5 items-center justify-center rounded-md border-2 border-zinc-300 bg-transparent transition-colors group-hover:border-[var(--accent-text)]" />
            </button>
          </form>

          <div className="min-w-0 flex-1">
            <p className="break-words text-sm font-semibold leading-snug text-zinc-100 sm:text-[15px]">
              {task.title}
            </p>
            {project && (
              <Link
                href={`/projects/${project.id}`}
                className="mt-0.5 inline-flex max-w-full items-center gap-1.5 text-xs text-zinc-400 hover:text-[var(--accent-text)] sm:mt-1"
              >
                <LayersIcon className="size-3.5 shrink-0 text-zinc-400" />
                <span className="truncate">{project.title}</span>
              </Link>
            )}
          </div>
        </div>

        {dueKind === "overdue" ? (
          <span className="shrink-0 rounded-full border border-amber-400/25 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
            Overdue
          </span>
        ) : (
          <span
            className="shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
            style={{
              borderColor: "var(--accent-border)",
              backgroundColor: "var(--accent-badge-bg)",
              color: "var(--accent-text)",
            }}
          >
            Today
          </span>
        )}
      </div>
      {state.error && <p role="alert" className="mt-2 text-xs text-rose-300">{state.error}</p>}
    </li>
  );
}

export function HomeDashboard({
  initialAccent,
  initialWidgetOrder,
  initialHiddenWidgets,
  todayTasks,
  todayDate,
  recentNotes,
  projects,
  examples,
}: {
  initialAccent: AccentColor;
  initialWidgetOrder: DashboardWidgetId[];
  initialHiddenWidgets: DashboardWidgetId[];
  todayTasks: Task[];
  todayDate: string;
  recentNotes: NoteSummary[];
  projects: Project[];
  examples: ExampleMap;
}) {
  const theme = useWorkspaceTheme();
  const [customizing, setCustomizing] = useState(false);
  const [accent, setAccent] = useState<AccentColor>(initialAccent);
  const [widgetOrder, setWidgetOrder] = useState<DashboardWidgetId[]>(initialWidgetOrder);
  const [hiddenWidgets, setHiddenWidgets] = useState<DashboardWidgetId[]>(initialHiddenWidgets);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [prefState, prefAction, prefPending] = useActionState(saveDashboardPreferences, initialPrefState);

  const handleRefs = useRef<Partial<Record<DashboardWidgetId, HTMLButtonElement | null>>>({});
  const moveUpRefs = useRef<Partial<Record<DashboardWidgetId, HTMLButtonElement | null>>>({});
  const moveDownRefs = useRef<Partial<Record<DashboardWidgetId, HTMLButtonElement | null>>>({});

  const activeProjects = projects.filter((project) => !project.archived_at);
  const projectMap = new Map(activeProjects.map((project) => [project.id, project]));

  const overdueTasks = todayTasks.filter((task) => taskDueState(task, todayDate) === "overdue");
  const dueTodayTasks = todayTasks.filter((task) => taskDueState(task, todayDate) === "today");

  const visibleWidgets = visibleWidgetsInOrder(widgetOrder, hiddenWidgets);

  function selectAccent(next: AccentColor) {
    setAccent(next);
    theme?.setAccentPreview(next);
  }

  function reorderWidget(
    widgetId: DashboardWidgetId,
    direction: -1 | 1,
    focusSource: "handle" | "up" | "down",
  ) {
    const currentIndex = widgetOrder.indexOf(widgetId);
    const nextOrder = moveWidgetInOrder(widgetOrder, widgetId, direction);
    const nextIndex = nextOrder.indexOf(widgetId);
    if (nextIndex === currentIndex) return;

    setWidgetOrder(nextOrder);
    setLiveAnnouncement(
      `Moved ${widgetMetadata[widgetId].label} to position ${nextIndex + 1} of ${nextOrder.length}.`,
    );

    requestAnimationFrame(() => {
      const active = document.activeElement;
      const focusDropped = !active || active === document.body;
      if (focusSource === "handle") {
        if (focusDropped) handleRefs.current[widgetId]?.focus();
      } else if (focusSource === "up") {
        if (nextIndex === 0 && (focusDropped || active === moveUpRefs.current[widgetId])) {
          moveDownRefs.current[widgetId]?.focus();
        } else if (focusDropped) {
          moveUpRefs.current[widgetId]?.focus();
        }
      } else if (focusSource === "down") {
        if (nextIndex === nextOrder.length - 1 && (focusDropped || active === moveDownRefs.current[widgetId])) {
          moveUpRefs.current[widgetId]?.focus();
        } else if (focusDropped) {
          moveDownRefs.current[widgetId]?.focus();
        }
      }
    });
  }

  function onHandleKeyDown(event: KeyboardEvent<HTMLButtonElement>, widgetId: DashboardWidgetId) {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      reorderWidget(widgetId, -1, "handle");
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      reorderWidget(widgetId, 1, "handle");
    } else if (event.key === "Home") {
      event.preventDefault();
      const idx = widgetOrder.indexOf(widgetId);
      if (idx > 0) {
        const next = [widgetId, ...widgetOrder.filter((id) => id !== widgetId)];
        setWidgetOrder(next);
        setLiveAnnouncement(`Moved ${widgetMetadata[widgetId].label} to position 1 of ${next.length}.`);
        requestAnimationFrame(() => {
          if (!document.activeElement || document.activeElement === document.body) {
            handleRefs.current[widgetId]?.focus();
          }
        });
      }
    } else if (event.key === "End") {
      event.preventDefault();
      const idx = widgetOrder.indexOf(widgetId);
      if (idx !== -1 && idx < widgetOrder.length - 1) {
        const next = [...widgetOrder.filter((id) => id !== widgetId), widgetId];
        setWidgetOrder(next);
        setLiveAnnouncement(`Moved ${widgetMetadata[widgetId].label} to position ${next.length} of ${next.length}.`);
        requestAnimationFrame(() => {
          if (!document.activeElement || document.activeElement === document.body) {
            handleRefs.current[widgetId]?.focus();
          }
        });
      }
    }
  }

  function toggleWidgetVisibility(widgetId: DashboardWidgetId, visible: boolean) {
    setHiddenWidgets((previous) => {
      const next = new Set(previous);
      if (visible) next.delete(widgetId);
      else next.add(widgetId);
      return [...next];
    });
  }

  function resetDefaults() {
    selectAccent(defaultAccentColor);
    setWidgetOrder([...defaultWidgetOrder]);
    setHiddenWidgets([]);
    setLiveAnnouncement("Reset dashboard layout and accent to defaults.");
  }

  function submitPreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => prefAction(form));
  }

  function renderWidget(widgetId: DashboardWidgetId, className = "") {
    if (widgetId === "today") {
      return (
        <section
          key="today"
          data-widget-id="today"
          aria-labelledby="widget-heading-today"
          className={`min-w-0 rounded-2xl border border-zinc-800 bg-[#1c1d20] p-4 sm:p-6 ${className}`}
        >
          <div className="mb-3.5 sm:mb-5">
            <div className="flex items-center gap-2">
              <CalendarIcon className="size-5 shrink-0 text-zinc-200 sm:size-6" />
              <h2 id="widget-heading-today" className="text-xl font-bold tracking-tight text-zinc-100 sm:text-2xl">
                <Link href="/today" className="rounded-sm hover:text-[var(--accent-text)]">
                  Today
                </Link>
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-zinc-400 sm:mt-1 sm:text-sm">Your task agenda for today.</p>
          </div>

          {todayTasks.length === 0 ? (
            <EmptyOrSynthetic section="today" examples={examples} />
          ) : (
            <div className="space-y-3.5 sm:space-y-5">
              {overdueTasks.length > 0 && (
                <div className="space-y-2 sm:space-y-3">
                  <div className="flex items-center gap-3">
                    <h3 className="text-xs font-bold text-amber-400 sm:text-sm">Overdue</h3>
                    <div className="h-px flex-1 bg-zinc-800" aria-hidden="true" />
                  </div>
                  <ul className="space-y-2 sm:space-y-2.5">
                    {overdueTasks.map((task) => (
                      <HomeTodayTaskCard
                        key={task.id}
                        task={task}
                        dueKind="overdue"
                        project={task.project_id ? projectMap.get(task.project_id) : undefined}
                      />
                    ))}
                  </ul>
                </div>
              )}

              {dueTodayTasks.length > 0 && (
                <div className="space-y-2 sm:space-y-3">
                  <div className="flex items-center gap-3">
                    <h3 className="text-xs font-bold text-zinc-100 sm:text-sm">Due today</h3>
                    <div className="h-px flex-1 bg-zinc-800" aria-hidden="true" />
                  </div>
                  <ul className="space-y-2 sm:space-y-2.5">
                    {dueTodayTasks.map((task) => (
                      <HomeTodayTaskCard
                        key={task.id}
                        task={task}
                        dueKind="today"
                        project={task.project_id ? projectMap.get(task.project_id) : undefined}
                      />
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      );
    }

    if (widgetId === "recent_notes") {
      return (
        <section
          key="recent_notes"
          data-widget-id="recent_notes"
          aria-labelledby="widget-heading-recent-notes"
          className={`min-w-0 rounded-2xl border border-zinc-800 bg-[#1c1d20] p-4 sm:p-6 ${className}`}
        >
          <div className="mb-2 flex items-center gap-2 sm:mb-3 sm:gap-2.5">
            <DocumentPageIcon className="size-5 shrink-0 text-zinc-200" />
            <h2 id="widget-heading-recent-notes" className="text-lg font-bold tracking-tight text-zinc-100 sm:text-xl">
              Recent notes
            </h2>
          </div>

          {recentNotes.length === 0 ? (
            <div className="pt-1 sm:pt-2">
              <EmptyOrSynthetic section="inbox" examples={examples} />
            </div>
          ) : (
            <ul className="divide-y divide-zinc-800/90">
              {recentNotes.map((note) => {
                const project = note.project_id ? projectMap.get(note.project_id) : undefined;
                return (
                  <li key={note.id}>
                    <Link
                      href={`/notes/${note.id}`}
                      className="group flex items-center justify-between gap-3 rounded-lg py-2.5 first:pt-1.5 last:pb-0.5 sm:py-3.5 sm:first:pt-2 sm:last:pb-1"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <DocumentPageIcon className="size-5 shrink-0 text-zinc-300 group-hover:text-[var(--accent-text)]" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-zinc-100 group-hover:text-[var(--accent-text)] sm:text-[15px]">
                            {note.title}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-400">
                            {project ? (
                              <>
                                <LayersIcon className="size-3.5 shrink-0 text-zinc-400" />
                                <span className="truncate">{project.title}</span>
                              </>
                            ) : (
                              <>
                                <InboxIcon className="size-3.5 shrink-0 text-zinc-400" />
                                <span>Inbox</span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                      <ChevronRightIcon className="size-4 shrink-0 text-zinc-500 group-hover:text-zinc-200" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      );
    }

    return (
      <section
        key="projects"
        data-widget-id="projects"
        aria-labelledby="widget-heading-projects"
        className={`min-w-0 rounded-2xl border border-zinc-800 bg-[#1c1d20] p-4 sm:p-6 ${className}`}
      >
        <div className="mb-2 flex items-center gap-2 sm:mb-3 sm:gap-2.5">
          <LayersIcon className="size-5 shrink-0 text-zinc-200" />
          <h2 id="widget-heading-projects" className="text-lg font-bold tracking-tight text-zinc-100 sm:text-xl">
            <Link href="/projects" className="rounded-sm hover:text-[var(--accent-text)]">
              Projects
            </Link>
          </h2>
        </div>

        {activeProjects.length === 0 ? (
          <div className="pt-1 sm:pt-2">
            <EmptyOrSynthetic section="projects" examples={examples} />
          </div>
        ) : (
          <ul className="divide-y divide-zinc-800/90">
            {activeProjects.map((project, index) => {
              const showBoatIllustration = index === 0 && /boat/i.test(project.title);
              return (
                <li key={project.id} className="py-1.5 first:pt-0.5 last:pb-0 sm:py-2 sm:first:pt-1">
                  <Link
                    href={`/projects/${project.id}`}
                    className="group block rounded-lg py-0.5 sm:py-1"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0 break-words text-base font-semibold text-zinc-100 group-hover:text-[var(--accent-text)] sm:text-lg">
                        {project.title}
                      </span>
                      <ChevronRightIcon className="size-4 shrink-0 text-zinc-400 group-hover:text-zinc-200" />
                    </div>
                    {showBoatIllustration && (
                      <div className="mt-2 px-1 text-zinc-200/90 sm:mt-3 sm:pt-1">
                        <BoatWireframeIllustration className="mx-auto h-auto w-full max-w-[14rem] sm:max-w-[18rem]" />
                      </div>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }

  let gridClass = "grid gap-3.5 sm:gap-5";
  if (visibleWidgets.length === 3) {
    gridClass = "grid items-start gap-3.5 sm:gap-5 md:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)]";
  } else if (visibleWidgets.length === 2) {
    gridClass = visibleWidgets[0] === "today"
      ? "grid items-start gap-3.5 sm:gap-5 md:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)]"
      : visibleWidgets[1] === "today"
        ? "grid items-start gap-3.5 sm:gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.42fr)]"
        : "grid items-start gap-3.5 sm:gap-5 md:grid-cols-2";
  } else if (visibleWidgets.length === 1) {
    gridClass = "grid max-w-3xl gap-3.5 sm:gap-5";
  }

  return (
    <div>
      {/* Top Home Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/90 px-4 py-3 sm:px-5 sm:py-4 md:px-8">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">Home</h1>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCustomizing((open) => !open)}
            aria-expanded={customizing}
            aria-controls="dashboard-customize-panel"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-700 bg-[#1b1c20] px-3 py-1.5 text-sm font-medium text-zinc-200 hover:border-zinc-500 hover:bg-zinc-800 sm:px-3.5 sm:py-2"
          >
            <SlidersIcon className="size-4 text-zinc-300" />
            <span>Customize</span>
          </button>

          <Link
            href="/notes/new"
            className="note-button note-primary hidden gap-1.5 rounded-xl px-4 md:inline-flex"
          >
            <PlusIcon className="size-4" />
            <span>Capture</span>
          </Link>
        </div>
      </div>

      <div className="space-y-4 px-4 pt-3.5 sm:space-y-5 sm:px-5 sm:pt-5 md:px-8 md:pt-6">
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>

        {customizing && (
          <section
            id="dashboard-customize-panel"
            aria-label="Customize dashboard"
            className="rounded-2xl border border-zinc-700/90 bg-[#1c1d21] p-4 sm:p-5"
          >
            <form action={prefAction} onSubmit={submitPreferences} className="space-y-4 sm:space-y-5">
              {widgetOrder.map((widgetId) => (
                <input key={`order-${widgetId}`} type="hidden" name="widgetOrder" value={widgetId} />
              ))}
              {hiddenWidgets.map((widgetId) => (
                <input key={`hidden-${widgetId}`} type="hidden" name="hiddenWidgets" value={widgetId} />
              ))}

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-zinc-100">Customize Home</h2>
                  <p className="text-xs text-zinc-400 sm:text-sm">
                    Choose an accent color, toggle widgets, or reorder with the arrow keys or move buttons.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCustomizing(false)}
                  className="note-button shrink-0 px-3 py-1.5 text-xs"
                >
                  Close
                </button>
              </div>

              <fieldset className="space-y-2.5">
                <legend className="text-sm font-semibold text-zinc-200">Accent color</legend>
                <div className="flex flex-wrap gap-2">
                  {accentOptions.map((option) => {
                    const selected = accent === option.id;
                    return (
                      <label
                        key={option.id}
                        className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors focus-within:ring-2 focus-within:ring-[var(--accent-focus)] ${
                          selected
                            ? "border-[var(--accent-border)] bg-[var(--accent-muted)] text-zinc-100"
                            : "border-zinc-700 bg-[#16171a] text-zinc-300 hover:border-zinc-500"
                        }`}
                      >
                        <input
                          type="radio"
                          name="accent"
                          value={option.id}
                          checked={selected}
                          onChange={() => selectAccent(option.id)}
                          className="sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className="size-3.5 rounded-full border border-black/30"
                          style={{ backgroundColor: option.swatch }}
                        />
                        <span>{option.label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="space-y-2.5">
                <p className="text-sm font-semibold text-zinc-200">Widgets &amp; order</p>
                <ul aria-label="Widget order" className="space-y-2">
                  {widgetOrder.map((widgetId, index) => {
                    const meta = widgetMetadata[widgetId];
                    const isVisible = !hiddenWidgets.includes(widgetId);
                    return (
                      <li
                        key={widgetId}
                        data-customize-widget={widgetId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#16171a] px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <input
                            id={`toggle-${widgetId}`}
                            type="checkbox"
                            checked={isVisible}
                            onChange={(event) => toggleWidgetVisibility(widgetId, event.target.checked)}
                            aria-label={`Show ${meta.label}`}
                            className="size-5 shrink-0 rounded border-zinc-600 accent-[var(--accent-solid)]"
                          />
                          <div className="min-w-0">
                            <label htmlFor={`toggle-${widgetId}`} className="block cursor-pointer text-sm font-semibold text-zinc-100">
                              {meta.label}
                            </label>
                            <p className="text-xs text-zinc-400">{meta.description}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            ref={(el) => {
                              handleRefs.current[widgetId] = el;
                            }}
                            type="button"
                            onKeyDown={(event) => onHandleKeyDown(event, widgetId)}
                            aria-label={`Reorder ${meta.label} (position ${index + 1} of ${widgetOrder.length}, use Up and Down arrow keys)`}
                            className="inline-flex min-h-11 items-center rounded-lg border border-zinc-700 bg-[#1c1d21] px-2.5 text-xs font-medium text-zinc-300 hover:border-zinc-500 hover:text-zinc-100"
                          >
                            #{index + 1} ↕
                          </button>
                          <button
                            ref={(el) => {
                              moveUpRefs.current[widgetId] = el;
                            }}
                            type="button"
                            disabled={index === 0}
                            onClick={() => reorderWidget(widgetId, -1, "up")}
                            aria-label={`Move ${meta.label} up`}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-zinc-700 bg-[#1c1d21] text-sm font-semibold text-zinc-200 hover:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            ↑
                          </button>
                          <button
                            ref={(el) => {
                              moveDownRefs.current[widgetId] = el;
                            }}
                            type="button"
                            disabled={index === widgetOrder.length - 1}
                            onClick={() => reorderWidget(widgetId, 1, "down")}
                            aria-label={`Move ${meta.label} down`}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-zinc-700 bg-[#1c1d21] text-sm font-semibold text-zinc-200 hover:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            ↓
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button type="submit" disabled={prefPending} className="note-button note-primary">
                  {prefPending ? "Saving…" : "Save preferences"}
                </button>
                <button
                  type="button"
                  disabled={prefPending}
                  onClick={resetDefaults}
                  className="note-button"
                >
                  Reset defaults
                </button>
                {prefState.error && (
                  <p role="alert" className="text-sm text-rose-300">{prefState.error}</p>
                )}
                {prefState.status && !prefState.error && (
                  <p role="status" className="text-sm text-[var(--accent-text)]">{prefState.status}</p>
                )}
              </div>
            </form>
          </section>
        )}

        {visibleWidgets.length === 0 ? (
          <section
            aria-label="Hidden dashboard state"
            className="max-w-2xl rounded-2xl border border-zinc-800 bg-[#1c1d20] p-6"
          >
            <h2 className="text-lg font-semibold text-zinc-100">All dashboard widgets are hidden.</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Quick capture remains available whenever you want to add a note, or open Customize to restore widgets.
            </p>
            {!customizing && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setCustomizing(true)}
                  className="note-button"
                >
                  Show widget settings
                </button>
              </div>
            )}
          </section>
        ) : (
          <div className={gridClass}>
            {visibleWidgets.map((widgetId, index) =>
              renderWidget(
                widgetId,
                visibleWidgets.length === 3 && index === 0 ? "md:col-start-1 md:row-span-2 md:h-full" : "",
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
}
