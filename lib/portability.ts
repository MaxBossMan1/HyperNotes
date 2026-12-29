import {
  blockLimit,
  documentCharacterCount,
  isId,
  readDocument,
  textLimit,
  titleLimit,
  type NoteBlock,
  type NoteDocument,
} from "./notes";
import {
  isAccentColor,
  validHiddenWidgets,
  validWidgetOrder,
  type AccentColor,
  type DashboardWidgetId,
} from "./preferences";
import { isIsoDate, validTimeZone } from "./tasks";

export const backupFormat = "hypernotes.backup";
export const backupVersion = 1;

export const backupLimits = {
  maxBytes: 16 * 1024 * 1024, // 16 MiB
  maxProjects: 500,
  maxNotes: 5_000,
  maxTasks: 10_000,
  titleLimit,
  coverMinBytes: 4,
  coverMaxBytes: 327_680,
  blockLimit,
  textLimit,
} as const;

export type BackupProject = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  revision: number;
  archived_at: string | null;
  cover_version: string | null;
  cover_jpeg_base64: string | null;
};

export type BackupNote = {
  id: string;
  project_id: string | null;
  title: string;
  document: NoteDocument;
  search_text: string;
  created_at: string;
  updated_at: string;
  revision: number;
  archived_at: string | null;
};

export type BackupTask = {
  id: string;
  project_id: string | null;
  source_note_id: string | null;
  title: string;
  due_on: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  revision: number;
  archived_at: string | null;
};

export type BackupPreferences = {
  time_zone: string;
  accent_color: AccentColor;
  widget_order: DashboardWidgetId[];
  hidden_widgets: DashboardWidgetId[];
  created_at: string;
  updated_at: string;
  revision: number;
};

export type WorkspaceBackup = {
  format: typeof backupFormat;
  version: typeof backupVersion;
  exported_at: string;
  preferences: BackupPreferences | null;
  projects: BackupProject[];
  notes: BackupNote[];
  tasks: BackupTask[];
};

export type RestoreSummary = {
  projects: number;
  notes: number;
  tasks: number;
  preferences_restored: boolean;
};

export type BackupValidationResult =
  | { ok: true; backup: WorkspaceBackup }
  | { ok: false; error: string };

const topLevelKeys = new Set([
  "format",
  "version",
  "exported_at",
  "preferences",
  "projects",
  "notes",
  "tasks",
]);

const projectKeys = new Set([
  "id",
  "title",
  "created_at",
  "updated_at",
  "revision",
  "archived_at",
  "cover_version",
  "cover_jpeg_base64",
]);

const noteKeys = new Set([
  "id",
  "project_id",
  "title",
  "document",
  "search_text",
  "created_at",
  "updated_at",
  "revision",
  "archived_at",
]);

const taskKeys = new Set([
  "id",
  "project_id",
  "source_note_id",
  "title",
  "due_on",
  "completed_at",
  "created_at",
  "updated_at",
  "revision",
  "archived_at",
]);

const preferenceKeys = new Set([
  "time_zone",
  "accent_color",
  "widget_order",
  "hidden_widgets",
  "created_at",
  "updated_at",
  "revision",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyAllowedKeys(obj: Record<string, unknown>, allowed: Set<string>): string | null {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) return key;
  }
  return null;
}

function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(trimmed)) {
    return false;
  }
  return !Number.isNaN(Date.parse(trimmed));
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 2_147_483_647;
}

function isValidTitle(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed.length >= 1 && trimmed.length <= backupLimits.titleLimit;
}

function decodeBase64Bytes(value: string): Uint8Array | null {
  const normalized = value.replace(/\s+/g, "");
  if (!normalized || normalized.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) {
    return null;
  }
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function isValidJpegBase64(value: string): boolean {
  const bytes = decodeBase64Bytes(value);
  if (!bytes) return false;
  if (bytes.byteLength < backupLimits.coverMinBytes || bytes.byteLength > backupLimits.coverMaxBytes) {
    return false;
  }
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

export function postgresByteaToBase64(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith("\\x")) return null;
  const hex = value.slice(2);
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  return Buffer.from(hex, "hex").toString("base64");
}

export function validateWorkspaceBackup(input: unknown): BackupValidationResult {
  if (!isPlainObject(input)) {
    return { ok: false, error: "Backup file must be a JSON object." };
  }

  const extraTop = hasOnlyAllowedKeys(input, topLevelKeys);
  if (extraTop) {
    return { ok: false, error: `Unsupported top-level field "${extraTop}".` };
  }

  if (input.format !== backupFormat) {
    return { ok: false, error: `Unsupported backup format. Expected "${backupFormat}".` };
  }

  if (input.version !== backupVersion) {
    return { ok: false, error: `Unsupported backup version. Expected version ${backupVersion}.` };
  }

  if (!isIsoTimestamp(input.exported_at)) {
    return { ok: false, error: "Backup is missing a valid exported_at timestamp." };
  }

  if (!Array.isArray(input.projects) || !Array.isArray(input.notes) || !Array.isArray(input.tasks)) {
    return { ok: false, error: "Backup must include projects, notes, and tasks arrays." };
  }

  if (input.projects.length > backupLimits.maxProjects) {
    return { ok: false, error: `Backup exceeds the limit of ${backupLimits.maxProjects} projects.` };
  }
  if (input.notes.length > backupLimits.maxNotes) {
    return { ok: false, error: `Backup exceeds the limit of ${backupLimits.maxNotes} notes.` };
  }
  if (input.tasks.length > backupLimits.maxTasks) {
    return { ok: false, error: `Backup exceeds the limit of ${backupLimits.maxTasks} tasks.` };
  }

  // Validate preferences (nullable).
  let preferences: BackupPreferences | null = null;
  if (input.preferences !== null) {
    if (!isPlainObject(input.preferences)) {
      return { ok: false, error: "Workspace preferences must be an object or null." };
    }
    const extraPref = hasOnlyAllowedKeys(input.preferences, preferenceKeys);
    if (extraPref) {
      return { ok: false, error: `Workspace preferences contain unsupported field "${extraPref}".` };
    }
    const timeZone = validTimeZone(input.preferences.time_zone);
    const widgetOrder = validWidgetOrder(input.preferences.widget_order);
    const hiddenWidgets = validHiddenWidgets(input.preferences.hidden_widgets);
    if (
      !timeZone
      || !isAccentColor(input.preferences.accent_color)
      || !widgetOrder
      || !hiddenWidgets
      || !isIsoTimestamp(input.preferences.created_at)
      || !isIsoTimestamp(input.preferences.updated_at)
      || !isPositiveInteger(input.preferences.revision)
    ) {
      return { ok: false, error: "Workspace preferences contain invalid values." };
    }
    preferences = {
      time_zone: timeZone,
      accent_color: input.preferences.accent_color,
      widget_order: widgetOrder,
      hidden_widgets: hiddenWidgets,
      created_at: input.preferences.created_at,
      updated_at: input.preferences.updated_at,
      revision: input.preferences.revision,
    };
  }

  // Validate projects and collect IDs.
  const projectIds = new Set<string>();
  const projects: BackupProject[] = [];
  for (let i = 0; i < input.projects.length; i += 1) {
    const raw = input.projects[i];
    const label = `Project ${i + 1}`;
    if (!isPlainObject(raw)) {
      return { ok: false, error: `${label} must be an object.` };
    }
    const extra = hasOnlyAllowedKeys(raw, projectKeys);
    if (extra) {
      return { ok: false, error: `${label} contains unsupported field "${extra}".` };
    }
    if (!isId(raw.id)) {
      return { ok: false, error: `${label} has an invalid ID.` };
    }
    const normId = raw.id.toLowerCase();
    if (projectIds.has(normId)) {
      return { ok: false, error: `${label} duplicates an existing project ID.` };
    }
    if (!isValidTitle(raw.title)) {
      return { ok: false, error: `${label} has an invalid title.` };
    }
    if (!isIsoTimestamp(raw.created_at) || !isIsoTimestamp(raw.updated_at)) {
      return { ok: false, error: `${label} has invalid timestamps.` };
    }
    if (!isPositiveInteger(raw.revision)) {
      return { ok: false, error: `${label} has an invalid revision.` };
    }
    if (raw.archived_at !== null && !isIsoTimestamp(raw.archived_at)) {
      return { ok: false, error: `${label} has an invalid archived_at timestamp.` };
    }

    const coverVersion = raw.cover_version;
    const coverBase64 = raw.cover_jpeg_base64;
    if ((coverVersion === null) !== (coverBase64 === null)) {
      return { ok: false, error: `${label} cover_version and cover_jpeg_base64 must both be present or null.` };
    }
    let validatedCoverVersion: string | null = null;
    let validatedCoverBase64: string | null = null;
    if (coverVersion !== null) {
      if (!isId(coverVersion) || typeof coverBase64 !== "string" || !isValidJpegBase64(coverBase64)) {
        return { ok: false, error: `${label} has an invalid JPEG cover photo.` };
      }
      validatedCoverVersion = coverVersion;
      validatedCoverBase64 = coverBase64;
    }

    projectIds.add(normId);
    projects.push({
      id: raw.id,
      title: raw.title.trim(),
      created_at: raw.created_at,
      updated_at: raw.updated_at,
      revision: raw.revision,
      archived_at: raw.archived_at,
      cover_version: validatedCoverVersion,
      cover_jpeg_base64: validatedCoverBase64,
    });
  }

  // Validate notes and collect IDs.
  const noteIds = new Set<string>();
  const notes: BackupNote[] = [];
  for (let i = 0; i < input.notes.length; i += 1) {
    const raw = input.notes[i];
    const label = `Note ${i + 1}`;
    if (!isPlainObject(raw)) {
      return { ok: false, error: `${label} must be an object.` };
    }
    const extra = hasOnlyAllowedKeys(raw, noteKeys);
    if (extra) {
      return { ok: false, error: `${label} contains unsupported field "${extra}".` };
    }
    if (!isId(raw.id)) {
      return { ok: false, error: `${label} has an invalid ID.` };
    }
    const normId = raw.id.toLowerCase();
    if (noteIds.has(normId)) {
      return { ok: false, error: `${label} duplicates an existing note ID.` };
    }
    if (raw.project_id !== null) {
      if (!isId(raw.project_id) || !projectIds.has(raw.project_id.toLowerCase())) {
        return { ok: false, error: `${label} references a missing project.` };
      }
    }
    if (!isValidTitle(raw.title)) {
      return { ok: false, error: `${label} has an invalid title.` };
    }
    const document = readDocument(raw.document);
    if (!document) {
      return { ok: false, error: `${label} has an unsupported or malformed document.` };
    }
    if (document.blocks.length > backupLimits.blockLimit) {
      return { ok: false, error: `${label} exceeds the limit of ${backupLimits.blockLimit} blocks.` };
    }
    if (documentCharacterCount(document.blocks) > backupLimits.textLimit) {
      return { ok: false, error: `${label} exceeds the maximum note text length.` };
    }
    if (typeof raw.search_text !== "string") {
      return { ok: false, error: `${label} has invalid search_text.` };
    }
    if (!isIsoTimestamp(raw.created_at) || !isIsoTimestamp(raw.updated_at)) {
      return { ok: false, error: `${label} has invalid timestamps.` };
    }
    if (!isPositiveInteger(raw.revision)) {
      return { ok: false, error: `${label} has an invalid revision.` };
    }
    if (raw.archived_at !== null && !isIsoTimestamp(raw.archived_at)) {
      return { ok: false, error: `${label} has an invalid archived_at timestamp.` };
    }

    noteIds.add(normId);
    notes.push({
      id: raw.id,
      project_id: raw.project_id,
      title: raw.title.trim(),
      document,
      search_text: raw.search_text,
      created_at: raw.created_at,
      updated_at: raw.updated_at,
      revision: raw.revision,
      archived_at: raw.archived_at,
    });
  }

  // Validate tasks and verify project/note references.
  const taskIds = new Set<string>();
  const tasks: BackupTask[] = [];
  for (let i = 0; i < input.tasks.length; i += 1) {
    const raw = input.tasks[i];
    const label = `Task ${i + 1}`;
    if (!isPlainObject(raw)) {
      return { ok: false, error: `${label} must be an object.` };
    }
    const extra = hasOnlyAllowedKeys(raw, taskKeys);
    if (extra) {
      return { ok: false, error: `${label} contains unsupported field "${extra}".` };
    }
    if (!isId(raw.id)) {
      return { ok: false, error: `${label} has an invalid ID.` };
    }
    const normId = raw.id.toLowerCase();
    if (taskIds.has(normId)) {
      return { ok: false, error: `${label} duplicates an existing task ID.` };
    }
    if (raw.project_id !== null) {
      if (!isId(raw.project_id) || !projectIds.has(raw.project_id.toLowerCase())) {
        return { ok: false, error: `${label} references a missing project.` };
      }
    }
    if (raw.source_note_id !== null) {
      if (!isId(raw.source_note_id) || !noteIds.has(raw.source_note_id.toLowerCase())) {
        return { ok: false, error: `${label} references a missing source note.` };
      }
    }
    if (!isValidTitle(raw.title)) {
      return { ok: false, error: `${label} has an invalid title.` };
    }
    if (raw.due_on !== null && !isIsoDate(raw.due_on)) {
      return { ok: false, error: `${label} has an invalid due date.` };
    }
    if (raw.completed_at !== null && !isIsoTimestamp(raw.completed_at)) {
      return { ok: false, error: `${label} has an invalid completed_at timestamp.` };
    }
    if (!isIsoTimestamp(raw.created_at) || !isIsoTimestamp(raw.updated_at)) {
      return { ok: false, error: `${label} has invalid timestamps.` };
    }
    if (!isPositiveInteger(raw.revision)) {
      return { ok: false, error: `${label} has an invalid revision.` };
    }
    if (raw.archived_at !== null && !isIsoTimestamp(raw.archived_at)) {
      return { ok: false, error: `${label} has an invalid archived_at timestamp.` };
    }

    taskIds.add(normId);
    tasks.push({
      id: raw.id,
      project_id: raw.project_id,
      source_note_id: raw.source_note_id,
      title: raw.title.trim(),
      due_on: raw.due_on,
      completed_at: raw.completed_at,
      created_at: raw.created_at,
      updated_at: raw.updated_at,
      revision: raw.revision,
      archived_at: raw.archived_at,
    });
  }

  return {
    ok: true,
    backup: {
      format: backupFormat,
      version: backupVersion,
      exported_at: input.exported_at,
      preferences,
      projects,
      notes,
      tasks,
    },
  };
}

export function parseBackupJson(rawText: string): BackupValidationResult {
  if (Buffer.byteLength(rawText, "utf8") > backupLimits.maxBytes) {
    return { ok: false, error: "Backup file exceeds the 16 MiB size limit." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: "Backup file is not valid JSON." };
  }
  return validateWorkspaceBackup(parsed);
}

function escapeTableCell(cell: string): string {
  return cell
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ");
}

export function renderBlocksToMarkdown(blocks: readonly NoteBlock[]): string {
  if (blocks.length === 0) return "_(empty note)_";

  const sections: string[] = [];
  let listBuffer: string[] = [];
  let listKind: "bullet" | "numbered" | "checkbox" | null = null;
  let numberedIndex = 0;

  const flushList = () => {
    if (listBuffer.length > 0) {
      sections.push(listBuffer.join("\n"));
      listBuffer = [];
      listKind = null;
      numberedIndex = 0;
    }
  };

  for (const block of blocks) {
    switch (block.type) {
      case "bullet_item":
        if (listKind !== "bullet") {
          flushList();
          listKind = "bullet";
        }
        listBuffer.push(`- ${block.text}`);
        break;
      case "numbered_item":
        if (listKind !== "numbered") {
          flushList();
          listKind = "numbered";
          numberedIndex = 0;
        }
        numberedIndex += 1;
        listBuffer.push(`${numberedIndex}. ${block.text}`);
        break;
      case "checkbox":
        if (listKind !== "checkbox") {
          flushList();
          listKind = "checkbox";
        }
        listBuffer.push(`- [${block.checked ? "x" : " "}] ${block.text}`);
        break;
      case "heading":
        flushList();
        sections.push(`${"#".repeat(block.level)} ${block.text}`);
        break;
      case "paragraph":
        flushList();
        sections.push(block.text);
        break;
      case "table": {
        flushList();
        const headerLine = `| ${block.headers.map(escapeTableCell).join(" | ")} |`;
        const dividerLine = `| ${block.headers.map(() => "---").join(" | ")} |`;
        const rowLines = block.rows.map(
          (row) => `| ${row.map(escapeTableCell).join(" | ")} |`,
        );
        sections.push([headerLine, dividerLine, ...rowLines].join("\n"));
        break;
      }
    }
  }

  flushList();
  return sections.join("\n\n");
}

function formatNoteSection(note: BackupNote): string {
  const flags: string[] = [];
  if (note.archived_at) flags.push("Archived");
  const suffix = flags.length > 0 ? ` [${flags.join(", ")}]` : "";
  const lines = [
    `### ${note.title}${suffix}`,
    "",
    `_Updated: ${note.updated_at.slice(0, 10)}_`,
    "",
    renderBlocksToMarkdown(note.document.blocks),
  ];
  return lines.join("\n");
}

export function formatWorkspaceMarkdown(backup: WorkspaceBackup): string {
  const projectMap = new Map(backup.projects.map((p) => [p.id, p]));
  const noteMap = new Map(backup.notes.map((n) => [n.id, n]));

  const lines: string[] = [
    "# HyperNotes export",
    "",
    `Exported: ${backup.exported_at}`,
    `Projects: ${backup.projects.length} | Notes: ${backup.notes.length} | Tasks: ${backup.tasks.length}`,
  ];

  if (backup.preferences) {
    const hidden = backup.preferences.hidden_widgets.length > 0
      ? backup.preferences.hidden_widgets.join(", ")
      : "none";
    lines.push(
      "",
      "## Workspace preferences",
      "",
      `- Time zone: ${backup.preferences.time_zone}`,
      `- Accent color: ${backup.preferences.accent_color}`,
      `- Widget order: ${backup.preferences.widget_order.join(", ")}`,
      `- Hidden widgets: ${hidden}`,
    );
  }

  lines.push("", "## Projects");
  if (backup.projects.length === 0) {
    lines.push("", "_No projects._");
  } else {
    for (const project of backup.projects) {
      const archivedTag = project.archived_at ? " [Archived]" : "";
      lines.push("", `## Project: ${project.title}${archivedTag}`);
      if (project.cover_version) {
        lines.push("", "_Cover photo included in JSON backup._");
      }
      const projectNotes = backup.notes.filter((note) => note.project_id === project.id);
      if (projectNotes.length === 0) {
        lines.push("", "_No notes in this project._");
      } else {
        for (const note of projectNotes) {
          lines.push("", formatNoteSection(note));
        }
      }
    }
  }

  const inboxNotes = backup.notes.filter((note) => note.project_id === null);
  lines.push("", "## Inbox (project-free notes)");
  if (inboxNotes.length === 0) {
    lines.push("", "_No project-free notes._");
  } else {
    for (const note of inboxNotes) {
      lines.push("", formatNoteSection(note));
    }
  }

  lines.push("", "## Tasks");
  if (backup.tasks.length === 0) {
    lines.push("", "_No tasks._");
  } else {
    lines.push("");
    for (const task of backup.tasks) {
      const mark = task.completed_at ? "x" : " ";
      const meta: string[] = [];
      if (task.due_on) meta.push(`due ${task.due_on}`);
      if (task.project_id) {
        const project = projectMap.get(task.project_id);
        if (project) meta.push(`project: ${project.title}`);
      }
      if (task.source_note_id) {
        const note = noteMap.get(task.source_note_id);
        if (note) meta.push(`note: ${note.title}`);
      }
      if (task.archived_at) meta.push("archived");
      if (task.completed_at) meta.push(`completed ${task.completed_at.slice(0, 10)}`);
      const suffix = meta.length > 0 ? ` (${meta.join("; ")})` : "";
      lines.push(`- [${mark}] ${task.title}${suffix}`);
    }
  }

  return `${lines.join("\n")}\n`;
}

export function backupFilename(exportedAt: string, extension: "json" | "md"): string {
  const datePart = exportedAt.slice(0, 10).replace(/[^0-9-]/g, "") || "export";
  return `hypernotes-backup-${datePart}.${extension}`;
}
