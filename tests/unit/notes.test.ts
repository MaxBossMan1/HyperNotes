import { describe, expect, it } from "vitest";
import {
  applyInputMarkdownShortcut,
  clampBlocksToLimits,
  convertBlock,
  documentCharacterCount,
  draftSignature,
  parsePastedBlocks,
  readDocument,
  sanitizePlainText,
  searchableText,
  type NoteBlock,
} from "../../lib/notes";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("versioned note document validation", () => {
  it("opens legacy version-1 paragraph notes and rejects non-paragraph blocks in version 1", () => {
    const legacy = readDocument({
      version: 1,
      blocks: [
        { id: id(1), type: "paragraph", text: "First legacy paragraph" },
        { id: id(2), type: "paragraph", text: "Second legacy paragraph" },
      ],
    });
    expect(legacy).toEqual({
      version: 1,
      blocks: [
        { id: id(1), type: "paragraph", text: "First legacy paragraph" },
        { id: id(2), type: "paragraph", text: "Second legacy paragraph" },
      ],
    });

    expect(
      readDocument({
        version: 1,
        blocks: [{ id: id(1), type: "heading", level: 1, text: "Not valid in v1" }],
      }),
    ).toBeNull();
  });

  it("validates version-2 mixed blocks and preserves block order and checkbox state", () => {
    const blocks: NoteBlock[] = [
      { id: id(1), type: "heading", level: 1, text: "Boat pond trial" },
      { id: id(2), type: "paragraph", text: "Calm water, 8 km/h breeze." },
      { id: id(3), type: "bullet_item", text: "Inspect silicone hatch gasket" },
      { id: id(4), type: "numbered_item", text: "Connect telemetry battery" },
      { id: id(5), type: "checkbox", checked: true, text: "Range test radio" },
      { id: id(6), type: "checkbox", checked: false, text: "Record top-speed pass" },
      {
        id: id(7),
        type: "table",
        headers: ["Part", "Measurement"],
        rows: [
          ["Hatch lip", "42 mm"],
          ["Motor can", "38 °C"],
        ],
      },
    ];

    const parsed = readDocument({ version: 2, blocks });
    expect(parsed).toEqual({ version: 2, blocks });
    expect(searchableText(parsed!)).toContain("Boat pond trial");
    expect(searchableText(parsed!)).toContain("Record top-speed pass");
    expect(searchableText(parsed!)).toContain("Hatch lip | 42 mm");
    expect(documentCharacterCount(parsed!.blocks)).toBeGreaterThan(100);
  });

  it("rejects unsupported document versions, unknown block types, duplicate IDs and ragged tables", () => {
    expect(readDocument({ version: 3, blocks: [] })).toBeNull();
    expect(readDocument({ version: 0, blocks: [] })).toBeNull();
    expect(
      readDocument({
        version: 2,
        blocks: [{ id: id(1), type: "audio_clip", url: "https://example.test/a.webm" }],
      }),
    ).toBeNull();
    expect(
      readDocument({
        version: 2,
        blocks: [
          { id: id(1), type: "paragraph", text: "One" },
          { id: id(1).toUpperCase(), type: "paragraph", text: "Duplicate UUID" },
        ],
      }),
    ).toBeNull();
    expect(
      readDocument({
        version: 2,
        blocks: [{ id: id(1), type: "heading", level: 4, text: "Unsupported level" }],
      }),
    ).toBeNull();
    expect(
      readDocument({
        version: 2,
        blocks: [
          {
            id: id(1),
            type: "table",
            headers: ["Col A", "Col B"],
            rows: [["Only one cell"]],
          },
        ],
      }),
    ).toBeNull();
  });

  it("tracks block order, heading level, checkbox state and table cells in draftSignature", () => {
    const a: NoteBlock = { id: id(1), type: "checkbox", checked: false, text: "Seal hatch" };
    const b: NoteBlock = { id: id(2), type: "heading", level: 2, text: "Checklist" };
    const base = draftSignature("Trial", "", [b, a]);

    expect(draftSignature("Trial", "", [a, b])).not.toBe(base);
    expect(draftSignature("Trial", "", [b, { ...a, checked: true }])).not.toBe(base);
    expect(draftSignature("Trial", "", [{ ...b, level: 3 }, a])).not.toBe(base);
  });
});

describe("Markdown shortcuts and block conversions", () => {
  it("converts heading, list, checkbox and table prefixes while preserving block IDs", () => {
    const paragraph = { id: id(10), type: "paragraph" as const, text: "" };

    expect(applyInputMarkdownShortcut(paragraph, "# ", 2)?.block).toEqual({
      id: id(10),
      type: "heading",
      level: 1,
      text: "",
    });
    expect(applyInputMarkdownShortcut(paragraph, "### Subheading", 4)?.block).toEqual({
      id: id(10),
      type: "heading",
      level: 3,
      text: "Subheading",
    });
    expect(applyInputMarkdownShortcut(paragraph, "- Spare prop", 2)?.block).toEqual({
      id: id(10),
      type: "bullet_item",
      text: "Spare prop",
    });
    expect(applyInputMarkdownShortcut(paragraph, "1. First step", 3)?.block).toEqual({
      id: id(10),
      type: "numbered_item",
      text: "First step",
    });
    expect(applyInputMarkdownShortcut(paragraph, "[ ] Check bilge", 4)?.block).toEqual({
      id: id(10),
      type: "checkbox",
      checked: false,
      text: "Check bilge",
    });
    expect(applyInputMarkdownShortcut(paragraph, "[x] Charged LiPo", 4)?.block).toEqual({
      id: id(10),
      type: "checkbox",
      checked: true,
      text: "Charged LiPo",
    });
    expect(applyInputMarkdownShortcut(paragraph, "| | ", 4)?.block).toEqual({
      id: id(10),
      type: "table",
      headers: ["", ""],
      rows: [["", ""]],
    });

    // Character-by-character `- [ ] ` upgrades the intermediate bullet item into a checkbox.
    const bullet = { id: id(10), type: "bullet_item" as const, text: "" };
    expect(applyInputMarkdownShortcut(bullet, "[ ] Tape canopy", 4)?.block).toEqual({
      id: id(10),
      type: "checkbox",
      checked: false,
      text: "Tape canopy",
    });
    expect(applyInputMarkdownShortcut(bullet, "[X] Pack towel", 4)?.block).toEqual({
      id: id(10),
      type: "checkbox",
      checked: true,
      text: "Pack towel",
    });
  });

  it("converts blocks across types without changing their stable UUID", () => {
    const start: NoteBlock = { id: id(20), type: "paragraph", text: "Battery check" };
    const h2 = convertBlock(start, "heading:2");
    expect(h2).toEqual({ id: id(20), type: "heading", level: 2, text: "Battery check" });
    const check = convertBlock(h2, "checkbox");
    expect(check).toEqual({ id: id(20), type: "checkbox", checked: false, text: "Battery check" });
    const table = convertBlock(check, "table");
    expect(table.id).toBe(id(20));
    expect(table.type).toBe("table");
  });
});

describe("paste sanitization, structured Markdown paste and bounds", () => {
  it("strips NUL and unsafe control bytes while keeping HTML/script strings inert", () => {
    const dirty = "Safe\u0000text\r\n<img src=x onerror=alert(1)>\u0007\tEnd";
    expect(sanitizePlainText(dirty)).toBe("Safetext\n<img src=x onerror=alert(1)>\tEnd");
  });

  it("parses pasted Markdown into ordered headings, lists, checkboxes, tables and paragraphs", () => {
    let seq = 1;
    const raw = [
      "## Pre-launch checklist",
      "Check wind direction before launch.",
      "",
      "- Silicone grease",
      "* Microfiber cloth",
      "1. Arm ESC",
      "2. Test rudder throw",
      "- [x] Charge transmitter",
      "- [ ] Log pond temperature <script>alert('xss')</script>",
      "| Pack | Voltage |",
      "| --- | --- |",
      "| A | 16.8 V |",
      "| B | 16.7 V |",
    ].join("\n");

    const parsed = parsePastedBlocks(raw, () => id(seq++));
    expect(parsed.structured).toBe(true);
    expect(parsed.blocks.map((b) => b.type)).toEqual([
      "heading",
      "paragraph",
      "bullet_item",
      "bullet_item",
      "numbered_item",
      "numbered_item",
      "checkbox",
      "checkbox",
      "table",
    ]);
    expect(parsed.blocks[6]).toMatchObject({ type: "checkbox", checked: true, text: "Charge transmitter" });
    expect(parsed.blocks[7]).toMatchObject({
      type: "checkbox",
      checked: false,
      text: "Log pond temperature <script>alert('xss')</script>",
    });
    expect(parsed.blocks[8]).toMatchObject({
      type: "table",
      headers: ["Pack", "Voltage"],
      rows: [
        ["A", "16.8 V"],
        ["B", "16.7 V"],
      ],
    });
  });

  it("clamps overflowing block counts and character counts safely", () => {
    const manyBlocks: NoteBlock[] = Array.from({ length: 6 }, (_, idx) => ({
      id: id(idx + 1),
      type: "paragraph",
      text: `Block ${idx + 1} content`,
    }));
    const clamped = clampBlocksToLimits(manyBlocks, 3, 25);
    expect(clamped.truncatedBlocks).toBe(true);
    expect(clamped.truncatedChars).toBe(true);
    expect(clamped.blocks).toHaveLength(3);
    expect(documentCharacterCount(clamped.blocks)).toBe(25);
  });
});
