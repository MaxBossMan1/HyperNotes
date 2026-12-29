export type Task = {
  id: string;
  title: string;
  project_id: string | null;
  source_note_id: string | null;
  due_on: string | null;
  completed_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  revision: number;
};

export type TaskDueState = "completed" | "overdue" | "today" | "upcoming" | "undated";

export const defaultTimeZone = "UTC";

const fallbackTimeZones = [
  "UTC",
  "Pacific/Pago_Pago",
  "Pacific/Honolulu",
  "America/Anchorage",
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "America/Toronto",
  "America/Halifax",
  "America/Sao_Paulo",
  "Atlantic/South_Georgia",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Africa/Maputo",
  "Africa/Johannesburg",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Pacific/Auckland",
  "Pacific/Kiritimati",
] as const;

export function validTimeZone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 120 || !/^[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+)*$/.test(trimmed)) {
    return null;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return trimmed;
  } catch {
    return null;
  }
}

export function resolveTimeZone(value: unknown, fallback = defaultTimeZone): string {
  return validTimeZone(value) ?? validTimeZone(fallback) ?? defaultTimeZone;
}

export function supportedTimeZones(extra: (string | null | undefined)[] = []): string[] {
  const zones = new Set<string>(["UTC"]);
  for (const item of extra) {
    const valid = validTimeZone(item);
    if (valid) zones.add(valid);
  }
  try {
    for (const zone of Intl.supportedValuesOf("timeZone")) zones.add(zone);
  } catch {
    for (const zone of fallbackTimeZones) zones.add(zone);
  }
  for (const zone of fallbackTimeZones) zones.add(zone);
  return [...zones];
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return candidate.getUTCFullYear() === year
    && candidate.getUTCMonth() === month - 1
    && candidate.getUTCDate() === day;
}

export function parseDueDate(value: unknown): string | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return isIsoDate(trimmed) ? trimmed : undefined;
}

export function localDateInTimeZone(timeZone: string, now: Date = new Date()): string {
  const resolved = resolveTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: resolved,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) throw new Error("Could not determine local date.");
  return `${year}-${month}-${day}`;
}

export function shiftIsoDate(isoDate: string, days: number): string {
  if (!isIsoDate(isoDate)) throw new Error("Invalid ISO date.");
  const [year, month, day] = isoDate.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  const y = String(shifted.getUTCFullYear()).padStart(4, "0");
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const dueDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function formatIsoDate(isoDate: string): string {
  if (!isIsoDate(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split("-").map(Number);
  return dueDateFormatter.format(new Date(Date.UTC(year, month - 1, day)));
}

export function taskDueState(
  task: Pick<Task, "due_on" | "completed_at">,
  today: string,
): TaskDueState {
  if (task.completed_at) return "completed";
  if (!task.due_on) return "undated";
  if (task.due_on < today) return "overdue";
  if (task.due_on === today) return "today";
  return "upcoming";
}

function compareCreatedAndId(
  left: Pick<Task, "id" | "created_at">,
  right: Pick<Task, "id" | "created_at">,
) {
  if (left.created_at !== right.created_at) {
    return left.created_at < right.created_at ? -1 : 1;
  }
  return left.id.localeCompare(right.id);
}

export function selectTodayTasks<
  T extends Pick<Task, "id" | "due_on" | "completed_at" | "archived_at" | "created_at">,
>(tasks: readonly T[], today: string): T[] {
  return tasks
    .filter((task) => !task.archived_at && !task.completed_at && task.due_on !== null && task.due_on <= today)
    .sort((left, right) => {
      if (left.due_on !== right.due_on) {
        return left.due_on! < right.due_on! ? -1 : 1;
      }
      return compareCreatedAndId(left, right);
    });
}

export function sortOpenTasks<
  T extends Pick<Task, "id" | "due_on" | "created_at">,
>(tasks: readonly T[]): T[] {
  return [...tasks].sort((left, right) => {
    if (left.due_on && right.due_on) {
      if (left.due_on !== right.due_on) return left.due_on < right.due_on ? -1 : 1;
      return compareCreatedAndId(left, right);
    }
    if (left.due_on && !right.due_on) return -1;
    if (!left.due_on && right.due_on) return 1;
    return compareCreatedAndId(left, right);
  });
}

export function sortCompletedTasks<
  T extends Pick<Task, "id" | "completed_at" | "updated_at">,
>(tasks: readonly T[]): T[] {
  return [...tasks].sort((left, right) => {
    const leftCompleted = left.completed_at ?? left.updated_at;
    const rightCompleted = right.completed_at ?? right.updated_at;
    if (leftCompleted !== rightCompleted) return leftCompleted > rightCompleted ? -1 : 1;
    if (left.updated_at !== right.updated_at) return left.updated_at > right.updated_at ? -1 : 1;
    return left.id.localeCompare(right.id);
  });
}
