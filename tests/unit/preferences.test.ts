import { describe, expect, it } from "vitest";
import {
  defaultAccentColor,
  defaultWidgetOrder,
  isAccentColor,
  moveWidgetInOrder,
  resolveAccentColor,
  resolveHiddenWidgets,
  resolveWidgetOrder,
  validHiddenWidgets,
  validWidgetOrder,
  visibleWidgetsInOrder,
} from "../../lib/preferences";

describe("dashboard preference validation and defaults", () => {
  it("validates allowed accent colors and falls back to teal for missing or invalid values", () => {
    expect(isAccentColor("teal")).toBe(true);
    expect(isAccentColor("violet")).toBe(true);
    expect(isAccentColor("neon-pink")).toBe(false);
    expect(resolveAccentColor("  AMBER ")).toBe("amber");
    expect(resolveAccentColor(undefined)).toBe(defaultAccentColor);
    expect(resolveAccentColor("invalid")).toBe("teal");
  });

  it("validates exact widget permutations and repairs missing or unknown widgets gracefully", () => {
    expect(validWidgetOrder(["projects", "today", "recent_notes"])).toEqual([
      "projects",
      "today",
      "recent_notes",
    ]);
    expect(validWidgetOrder(["today", "today", "projects"])).toBeNull();
    expect(validWidgetOrder(["today", "projects"])).toBeNull();
    expect(validWidgetOrder(["today", "recent_notes", "weather"])).toBeNull();

    expect(resolveWidgetOrder(null)).toEqual(defaultWidgetOrder);
    expect(resolveWidgetOrder(["projects", "unknown", "projects"])).toEqual([
      "projects",
      "today",
      "recent_notes",
    ]);
  });

  it("validates and normalizes hidden widget subsets including hiding every widget", () => {
    expect(validHiddenWidgets([])).toEqual([]);
    expect(validHiddenWidgets(["today", "recent_notes", "projects"])).toEqual([
      "today",
      "recent_notes",
      "projects",
    ]);
    expect(validHiddenWidgets(["today", "today"])).toBeNull();
    expect(validHiddenWidgets(["unknown"])).toBeNull();

    expect(resolveHiddenWidgets(undefined)).toEqual([]);
    expect(resolveHiddenWidgets(["projects", "bad", "projects", "today"])).toEqual([
      "projects",
      "today",
    ]);
  });

  it("reorders widgets deterministically and filters hidden items while preserving order", () => {
    const first = moveWidgetInOrder(defaultWidgetOrder, "projects", -1);
    expect(first).toEqual(["today", "projects", "recent_notes"]);

    const second = moveWidgetInOrder(first, "projects", -1);
    expect(second).toEqual(["projects", "today", "recent_notes"]);

    // Boundary moves stay clamped without mutating order.
    expect(moveWidgetInOrder(second, "projects", -1)).toEqual([
      "projects",
      "today",
      "recent_notes",
    ]);
    expect(moveWidgetInOrder(second, "recent_notes", 1)).toEqual([
      "projects",
      "today",
      "recent_notes",
    ]);

    expect(visibleWidgetsInOrder(second, ["today"])).toEqual([
      "projects",
      "recent_notes",
    ]);
    expect(visibleWidgetsInOrder(second, ["today", "recent_notes", "projects"])).toEqual([]);
  });
});
