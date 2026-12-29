import { describe, expect, it } from "vitest";
import {
  backupFilename,
  backupFormat,
  backupVersion,
  formatWorkspaceMarkdown,
  parseBackupJson,
  postgresByteaToBase64,
  renderBlocksToMarkdown,
  validateWorkspaceBackup,
  type WorkspaceBackup,
} from "../../lib/portability";

// Minimal valid 4-byte JPEG header (FF D8 FF E0)
const tinyJpegBase64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0]).toString("base64");

function makeSampleBackup(): WorkspaceBackup {
  return {
    format: backupFormat,
    version: backupVersion,
    exported_at: "2026-12-29T18:00:00.000Z",
    preferences: {
      time_zone: "America/Toronto",
      accent_color: "amber",
      widget_order: ["projects", "today", "recent_notes"],
      hidden_widgets: ["recent_notes"],
      created_at: "2026-12-28T10:00:00.000Z",
      updated_at: "2026-12-29T12:00:00.000Z",
      revision: 3,
    },
    projects: [
      {
        id: "20000000-0000-4000-8000-000000000701",
        title: "RC boat build",
        created_at: "2026-12-20T10:00:00.000Z",
        updated_at: "2026-12-29T11:00:00.000Z",
        revision: 2,
        archived_at: null,
        cover_version: "21000000-0000-4000-8000-000000000701",
        cover_jpeg_base64: tinyJpegBase64,
      },
    ],
    notes: [
      {
        id: "30000000-0000-4000-8000-000000000701",
        project_id: "20000000-0000-4000-8000-000000000701",
        title: "Hatch seal test",
        document: {
          version: 2,
          blocks: [
            { id: "31000000-0000-4000-8000-000000000701", type: "heading", level: 2, text: "Observations" },
            { id: "31000000-0000-4000-8000-000000000702", type: "paragraph", text: "EPDM seal held across 10 minutes." },
            { id: "31000000-0000-4000-8000-000000000703", type: "bullet_item", text: "Dry bilge" },
            { id: "31000000-0000-4000-8000-000000000704", type: "bullet_item", text: "Clean servo bay" },
            { id: "31000000-0000-4000-8000-000000000705", type: "numbered_item", text: "Rinse hull" },
            { id: "31000000-0000-4000-8000-000000000706", type: "numbered_item", text: "Charge pack" },
            { id: "31000000-0000-4000-8000-000000000707", type: "checkbox", checked: true, text: "Check gasket" },
            { id: "31000000-0000-4000-8000-000000000708", type: "checkbox", checked: false, text: "Film retest" },
            {
              id: "31000000-0000-4000-8000-000000000709",
              type: "table",
              headers: ["Run", "Result | Note"],
              rows: [
                ["1", "Minor drip"],
                ["2", "Dry"],
              ],
            },
          ],
        },
        search_text: "Observations\n\nEPDM seal held across 10 minutes.",
        created_at: "2026-12-21T10:00:00.000Z",
        updated_at: "2026-12-29T15:00:00.000Z",
        revision: 4,
        archived_at: null,
      },
      {
        id: "30000000-0000-4000-8000-000000000702",
        project_id: null,
        title: "Shopping list",
        document: {
          version: 1,
          blocks: [
            { id: "31000000-0000-4000-8000-000000000710", type: "paragraph", text: "Oat milk and silicone grease." },
          ],
        },
        search_text: "Oat milk and silicone grease.",
        created_at: "2026-12-22T10:00:00.000Z",
        updated_at: "2026-12-29T14:00:00.000Z",
        revision: 1,
        archived_at: null,
      },
    ],
    tasks: [
      {
        id: "40000000-0000-4000-8000-000000000701",
        project_id: "20000000-0000-4000-8000-000000000701",
        source_note_id: "30000000-0000-4000-8000-000000000701",
        title: "Order spare gasket",
        due_on: "2026-12-30",
        completed_at: null,
        created_at: "2026-12-25T10:00:00.000Z",
        updated_at: "2026-12-29T10:00:00.000Z",
        revision: 1,
        archived_at: null,
      },
      {
        id: "40000000-0000-4000-8000-000000000702",
        project_id: null,
        source_note_id: null,
        title: "Buy oat milk",
        due_on: "2026-12-29",
        completed_at: "2026-12-29T16:00:00.000Z",
        created_at: "2026-12-26T10:00:00.000Z",
        updated_at: "2026-12-29T16:00:00.000Z",
        revision: 2,
        archived_at: null,
      },
    ],
  };
}

describe("portability backup validation", () => {
  it("accepts a complete valid backup with covers, mixed blocks, links and preferences", () => {
    const raw = JSON.stringify(makeSampleBackup());
    const result = parseBackupJson(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.backup.projects).toHaveLength(1);
    expect(result.backup.notes).toHaveLength(2);
    expect(result.backup.tasks).toHaveLength(2);
    expect(result.backup.preferences?.time_zone).toBe("America/Toronto");
    expect(result.backup.preferences?.accent_color).toBe("amber");
  });

  it("rejects wrong format, wrong version, and unexpected top-level fields", () => {
    const badFormat = { ...makeSampleBackup(), format: "other.app" };
    expect(validateWorkspaceBackup(badFormat).ok).toBe(false);

    const badVersion = { ...makeSampleBackup(), version: 99 };
    expect(validateWorkspaceBackup(badVersion).ok).toBe(false);

    const withCreds = { ...makeSampleBackup(), owner_id: "10000000-0000-4000-8000-000000000001" };
    expect(validateWorkspaceBackup(withCreds).ok).toBe(false);

    expect(parseBackupJson("{not json").ok).toBe(false);
  });

  it("rejects broken references, duplicate IDs, and bad records at the end of the file", () => {
    const badTaskRef = makeSampleBackup();
    badTaskRef.tasks[badTaskRef.tasks.length - 1].source_note_id = "30000000-0000-4000-8000-999999999999";
    const refResult = validateWorkspaceBackup(badTaskRef);
    expect(refResult.ok).toBe(false);
    if (!refResult.ok) expect(refResult.error).toMatch(/missing source note/i);

    const badNoteProject = makeSampleBackup();
    badNoteProject.notes[1].project_id = "20000000-0000-4000-8000-999999999999";
    expect(validateWorkspaceBackup(badNoteProject).ok).toBe(false);

    const badCover = makeSampleBackup();
    badCover.projects[0].cover_jpeg_base64 = Buffer.from("PNG!").toString("base64");
    expect(validateWorkspaceBackup(badCover).ok).toBe(false);

    const mismatchedCover = makeSampleBackup();
    mismatchedCover.projects[0].cover_jpeg_base64 = null;
    expect(validateWorkspaceBackup(mismatchedCover).ok).toBe(false);

    const duplicateTask = makeSampleBackup();
    duplicateTask.tasks.push({ ...duplicateTask.tasks[0] });
    expect(validateWorkspaceBackup(duplicateTask).ok).toBe(false);

    const badDate = makeSampleBackup();
    badDate.tasks[1].due_on = "2026-02-30";
    expect(validateWorkspaceBackup(badDate).ok).toBe(false);

    const badPrefs = makeSampleBackup();
    badPrefs.preferences!.time_zone = "Mars/Olympus_Mons";
    expect(validateWorkspaceBackup(badPrefs).ok).toBe(false);
  });

  it("converts Postgres bytea hex strings to base64 cleanly", () => {
    expect(postgresByteaToBase64("\\xffd8ffe0")).toBe(tinyJpegBase64);
    expect(postgresByteaToBase64(null)).toBeNull();
    expect(postgresByteaToBase64("not-hex")).toBeNull();
  });

  it("builds safe export filenames", () => {
    expect(backupFilename("2026-12-29T18:00:00.000Z", "json")).toBe("hypernotes-backup-2026-12-29.json");
    expect(backupFilename("2026-12-29T18:00:00.000Z", "md")).toBe("hypernotes-backup-2026-12-29.md");
  });
});

describe("Markdown export formatting", () => {
  it("renders headings, grouped lists, checkboxes, and escaped pipe tables readably", () => {
    const backup = makeSampleBackup();
    const md = formatWorkspaceMarkdown(backup);

    expect(md).toContain("# HyperNotes export");
    expect(md).toContain("## Project: RC boat build");
    expect(md).toContain("_Cover photo included in JSON backup._");
    expect(md).toContain("### Hatch seal test");
    expect(md).toContain("## Observations");
    expect(md).toContain("- Dry bilge\n- Clean servo bay");
    expect(md).toContain("1. Rinse hull\n2. Charge pack");
    expect(md).toContain("- [x] Check gasket\n- [ ] Film retest");
    expect(md).toContain("| Run | Result \\| Note |\n| --- | --- |\n| 1 | Minor drip |\n| 2 | Dry |");
    expect(md).toContain("## Inbox (project-free notes)");
    expect(md).toContain("### Shopping list");
    expect(md).toContain("- [ ] Order spare gasket (due 2026-12-30; project: RC boat build; note: Hatch seal test)");
    expect(md).toContain("- [x] Buy oat milk (due 2026-12-29; completed 2026-12-29)");
  });

  it("handles empty note blocks gracefully", () => {
    expect(renderBlocksToMarkdown([])).toBe("_(empty note)_");
  });
});
