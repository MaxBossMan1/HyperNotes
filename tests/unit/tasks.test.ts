import { describe, expect, it } from "vitest";
import {
  formatIsoDate,
  isIsoDate,
  localDateInTimeZone,
  parseDueDate,
  resolveTimeZone,
  selectTodayTasks,
  shiftIsoDate,
  sortCompletedTasks,
  sortOpenTasks,
  taskDueState,
  validTimeZone,
  type Task,
} from "../../lib/tasks";

function buildTask(overrides: Partial<Task> & Pick<Task, "id" | "title">): Task {
  return {
    project_id: null,
    source_note_id: null,
    due_on: null,
    completed_at: null,
    archived_at: null,
    created_at: "2026-12-28T12:00:00.000Z",
    updated_at: "2026-12-28T12:00:00.000Z",
    revision: 1,
    ...overrides,
  };
}

describe("time zone and due date validation", () => {
  it("accepts valid IANA time zones and falls back to UTC for missing or invalid values", () => {
    expect(validTimeZone("America/Toronto")).toBe("America/Toronto");
    expect(validTimeZone("  Pacific/Kiritimati ")).toBe("Pacific/Kiritimati");
    expect(validTimeZone("Mars/Olympus")).toBeNull();
    expect(validTimeZone("")).toBeNull();
    expect(resolveTimeZone(undefined)).toBe("UTC");
    expect(resolveTimeZone("Invalid/Zone", "America/New_York")).toBe("America/New_York");
  });

  it("validates real calendar due dates and supports clearing", () => {
    expect(isIsoDate("2026-12-29")).toBe(true);
    expect(isIsoDate("2024-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(parseDueDate("")).toBeNull();
    expect(parseDueDate("   ")).toBeNull();
    expect(parseDueDate(null)).toBeNull();
    expect(parseDueDate("2026-12-30")).toBe("2026-12-30");
    expect(parseDueDate("2026-02-30")).toBeUndefined();
  });

  it("shifts and formats date-only values without time zone drift", () => {
    expect(shiftIsoDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftIsoDate("2027-01-01", -1)).toBe("2026-12-31");
    expect(formatIsoDate("2026-12-29")).toBe("Dec 29, 2026");
  });
});

describe("Today across local midnight, overdue and undated cases", () => {
  it("computes local calendar dates across midnight in the owner time zone", () => {
    const beforeLocalMidnight = new Date("2026-12-30T04:59:59.999Z"); // 23:59:59.999 in America/New_York (UTC-5)
    const atLocalMidnight = new Date("2026-12-30T05:00:00.000Z"); // 00:00:00.000 in America/New_York (UTC-5)

    expect(localDateInTimeZone("UTC", beforeLocalMidnight)).toBe("2026-12-30");
    expect(localDateInTimeZone("America/New_York", beforeLocalMidnight)).toBe("2026-12-29");
    expect(localDateInTimeZone("America/New_York", atLocalMidnight)).toBe("2026-12-30");
  });

  it("transitions Today items across local midnight with overdue first and excludes undated, upcoming and completed tasks", () => {
    const tasks: Task[] = [
      buildTask({ id: "00000000-0000-4000-8000-000000000001", title: "Due Dec 29", due_on: "2026-12-29", created_at: "2026-12-28T10:00:00.000Z" }),
      buildTask({ id: "00000000-0000-4000-8000-000000000002", title: "Already overdue Dec 28", due_on: "2026-12-28", created_at: "2026-12-28T11:00:00.000Z" }),
      buildTask({ id: "00000000-0000-4000-8000-000000000003", title: "Due Dec 30", due_on: "2026-12-30", created_at: "2026-12-28T09:00:00.000Z" }),
      buildTask({ id: "00000000-0000-4000-8000-000000000004", title: "Undated shopping item", due_on: null }),
      buildTask({ id: "00000000-0000-4000-8000-000000000005", title: "Completed task", due_on: "2026-12-29", completed_at: "2026-12-29T15:00:00.000Z" }),
      buildTask({ id: "00000000-0000-4000-8000-000000000006", title: "Archived task", due_on: "2026-12-28", archived_at: "2026-12-29T12:00:00.000Z" }),
    ];

    const beforeMidnight = localDateInTimeZone("America/New_York", new Date("2026-12-30T04:59:00.000Z"));
    expect(beforeMidnight).toBe("2026-12-29");
    expect(selectTodayTasks(tasks, beforeMidnight).map((task) => [task.title, taskDueState(task, beforeMidnight)])).toEqual([
      ["Already overdue Dec 28", "overdue"],
      ["Due Dec 29", "today"],
    ]);

    const afterMidnight = localDateInTimeZone("America/New_York", new Date("2026-12-30T05:01:00.000Z"));
    expect(afterMidnight).toBe("2026-12-30");
    expect(selectTodayTasks(tasks, afterMidnight).map((task) => [task.title, taskDueState(task, afterMidnight)])).toEqual([
      ["Already overdue Dec 28", "overdue"],
      ["Due Dec 29", "overdue"],
      ["Due Dec 30", "today"],
    ]);
  });

  it("keeps undated tasks at the end of open tasks and orders completed tasks newest first", () => {
    const open = sortOpenTasks([
      buildTask({ id: "00000000-0000-4000-8000-000000000003", title: "Undated", due_on: null }),
      buildTask({ id: "00000000-0000-4000-8000-000000000002", title: "Tomorrow", due_on: "2026-12-30" }),
      buildTask({ id: "00000000-0000-4000-8000-000000000001", title: "Overdue", due_on: "2026-12-28" }),
    ]);
    expect(open.map((task) => task.title)).toEqual(["Overdue", "Tomorrow", "Undated"]);

    const completed = sortCompletedTasks([
      buildTask({ id: "00000000-0000-4000-8000-000000000001", title: "Earlier", completed_at: "2026-12-29T10:00:00.000Z" }),
      buildTask({ id: "00000000-0000-4000-8000-000000000002", title: "Later", completed_at: "2026-12-29T12:00:00.000Z" }),
    ]);
    expect(completed.map((task) => task.title)).toEqual(["Later", "Earlier"]);
  });
});
