export const accentColors = ["teal", "cyan", "amber", "coral", "violet"] as const;
export type AccentColor = (typeof accentColors)[number];

export const defaultAccentColor: AccentColor = "teal";

export const accentOptions: ReadonlyArray<{
  id: AccentColor;
  label: string;
  swatch: string;
}> = [
  { id: "teal", label: "Teal", swatch: "#4ee1c1" },
  { id: "cyan", label: "Cyan", swatch: "#38bdf8" },
  { id: "amber", label: "Amber", swatch: "#fbbf24" },
  { id: "coral", label: "Coral", swatch: "#fb7185" },
  { id: "violet", label: "Violet", swatch: "#a78bfa" },
];

export const dashboardWidgets = ["today", "recent_notes", "projects"] as const;
export type DashboardWidgetId = (typeof dashboardWidgets)[number];

export const defaultWidgetOrder: readonly DashboardWidgetId[] = [
  "today",
  "recent_notes",
  "projects",
];

export const widgetMetadata: Record<DashboardWidgetId, { label: string; description: string }> = {
  today: {
    label: "Today",
    description: "Overdue tasks first, followed by tasks due today.",
  },
  recent_notes: {
    label: "Recent notes",
    description: "Latest project and Inbox notes.",
  },
  projects: {
    label: "Projects",
    description: "Active project workspaces.",
  },
};

const allowedAccentSet = new Set<string>(accentColors);
const allowedWidgetSet = new Set<string>(dashboardWidgets);

export function isAccentColor(value: unknown): value is AccentColor {
  return typeof value === "string" && allowedAccentSet.has(value);
}

export function resolveAccentColor(value: unknown, fallback: AccentColor = defaultAccentColor): AccentColor {
  if (typeof value === "string") {
    const trimmed = value.trim().toLowerCase();
    if (isAccentColor(trimmed)) return trimmed;
  }
  return fallback;
}

export function isDashboardWidgetId(value: unknown): value is DashboardWidgetId {
  return typeof value === "string" && allowedWidgetSet.has(value);
}

export function validWidgetOrder(value: unknown): DashboardWidgetId[] | null {
  if (!Array.isArray(value) || value.length !== dashboardWidgets.length) return null;
  const seen = new Set<DashboardWidgetId>();
  const ordered: DashboardWidgetId[] = [];
  for (const item of value) {
    if (!isDashboardWidgetId(item) || seen.has(item)) return null;
    seen.add(item);
    ordered.push(item);
  }
  return ordered.length === dashboardWidgets.length ? ordered : null;
}

export function resolveWidgetOrder(value: unknown): DashboardWidgetId[] {
  const exact = validWidgetOrder(value);
  if (exact) return exact;
  if (!Array.isArray(value)) return [...defaultWidgetOrder];

  const seen = new Set<DashboardWidgetId>();
  const ordered: DashboardWidgetId[] = [];
  for (const item of value) {
    if (isDashboardWidgetId(item) && !seen.has(item)) {
      seen.add(item);
      ordered.push(item);
    }
  }
  for (const fallback of defaultWidgetOrder) {
    if (!seen.has(fallback)) {
      seen.add(fallback);
      ordered.push(fallback);
    }
  }
  return ordered;
}

export function validHiddenWidgets(value: unknown): DashboardWidgetId[] | null {
  if (!Array.isArray(value) || value.length > dashboardWidgets.length) return null;
  const seen = new Set<DashboardWidgetId>();
  const hidden: DashboardWidgetId[] = [];
  for (const item of value) {
    if (!isDashboardWidgetId(item) || seen.has(item)) return null;
    seen.add(item);
    hidden.push(item);
  }
  return hidden;
}

export function resolveHiddenWidgets(value: unknown): DashboardWidgetId[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<DashboardWidgetId>();
  const hidden: DashboardWidgetId[] = [];
  for (const item of value) {
    if (isDashboardWidgetId(item) && !seen.has(item)) {
      seen.add(item);
      hidden.push(item);
    }
  }
  return hidden;
}

export function moveWidgetInOrder(
  order: readonly DashboardWidgetId[],
  widgetId: DashboardWidgetId,
  direction: -1 | 1,
): DashboardWidgetId[] {
  const normalized = resolveWidgetOrder(order);
  const index = normalized.indexOf(widgetId);
  const target = index + direction;
  if (index === -1 || target < 0 || target >= normalized.length) {
    return normalized;
  }
  const next = [...normalized];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function visibleWidgetsInOrder(
  order: readonly DashboardWidgetId[],
  hidden: readonly DashboardWidgetId[],
): DashboardWidgetId[] {
  const hiddenSet = new Set(resolveHiddenWidgets(hidden));
  return resolveWidgetOrder(order).filter((widgetId) => !hiddenSet.has(widgetId));
}
