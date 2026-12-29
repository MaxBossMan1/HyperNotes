export type ParagraphBlock = { id: string; type: "paragraph"; text: string };
export type Paragraph = ParagraphBlock;
export type HeadingLevel = 1 | 2 | 3;
export type HeadingBlock = { id: string; type: "heading"; level: HeadingLevel; text: string };
export type BulletItemBlock = { id: string; type: "bullet_item"; text: string };
export type NumberedItemBlock = { id: string; type: "numbered_item"; text: string };
export type CheckboxBlock = { id: string; type: "checkbox"; checked: boolean; text: string };
export type TableBlock = { id: string; type: "table"; headers: string[]; rows: string[][] };

export type TextNoteBlock =
  | ParagraphBlock
  | HeadingBlock
  | BulletItemBlock
  | NumberedItemBlock
  | CheckboxBlock;

export type NoteBlock = TextNoteBlock | TableBlock;

export type NoteDocument =
  | { version: 1; blocks: ParagraphBlock[] }
  | { version: 2; blocks: NoteBlock[] };

export type NoteSummary = {
  id: string;
  title: string;
  search_text: string;
  project_id: string | null;
  archived_at: string | null;
  updated_at: string;
};
export type Note = NoteSummary & { document: unknown; revision: number };
export type Project = { id: string; title: string; archived_at: string | null };

export const currentDocumentVersion = 2;
export const titleLimit = 160;
export const textLimit = 20_000;
export const blockLimit = 100;
export const paragraphLimit = blockLimit;
export const tableColumnLimit = 8;
export const tableRowLimit = 50;

export function isId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
}

function isHeadingLevel(value: unknown): value is HeadingLevel {
  return value === 1 || value === 2 || value === 3;
}

function readStringRow(value: unknown, expectedLength?: number): string[] | null {
  if (!Array.isArray(value)) return null;
  if (expectedLength !== undefined ? value.length !== expectedLength : value.length < 1 || value.length > tableColumnLimit) {
    return null;
  }
  const cells: string[] = [];
  for (const cell of value) {
    if (typeof cell !== "string") return null;
    cells.push(cell);
  }
  return cells;
}

function readBlock(raw: unknown, version: 1 | 2): NoteBlock | null {
  if (typeof raw !== "object" || raw === null) return null;
  const candidate = raw as Record<string, unknown>;
  if (!isId(candidate.id) || typeof candidate.type !== "string") return null;

  if (candidate.type === "paragraph") {
    if (typeof candidate.text !== "string") return null;
    return { id: candidate.id, type: "paragraph", text: candidate.text };
  }

  if (version === 1) return null;

  switch (candidate.type) {
    case "heading":
      if (!isHeadingLevel(candidate.level) || typeof candidate.text !== "string") return null;
      return { id: candidate.id, type: "heading", level: candidate.level, text: candidate.text };
    case "bullet_item":
      if (typeof candidate.text !== "string") return null;
      return { id: candidate.id, type: "bullet_item", text: candidate.text };
    case "numbered_item":
      if (typeof candidate.text !== "string") return null;
      return { id: candidate.id, type: "numbered_item", text: candidate.text };
    case "checkbox":
      if (typeof candidate.checked !== "boolean" || typeof candidate.text !== "string") return null;
      return { id: candidate.id, type: "checkbox", checked: candidate.checked, text: candidate.text };
    case "table": {
      const headers = readStringRow(candidate.headers);
      if (!headers || !Array.isArray(candidate.rows)) return null;
      if (candidate.rows.length < 1 || candidate.rows.length > tableRowLimit) return null;
      const rows: string[][] = [];
      for (const rawRow of candidate.rows) {
        const row = readStringRow(rawRow, headers.length);
        if (!row) return null;
        rows.push(row);
      }
      return { id: candidate.id, type: "table", headers, rows };
    }
    default:
      return null;
  }
}

export function readDocument(value: unknown): NoteDocument | null {
  if (typeof value !== "object" || value === null || !("version" in value) || !("blocks" in value) || !Array.isArray(value.blocks)) {
    return null;
  }
  const version = value.version;
  if (version !== 1 && version !== 2) return null;

  const ids = new Set<string>();
  const blocks: NoteBlock[] = [];
  for (const rawBlock of value.blocks) {
    const parsed = readBlock(rawBlock, version);
    if (!parsed) return null;
    const normalizedId = parsed.id.toLowerCase();
    if (ids.has(normalizedId)) return null;
    ids.add(normalizedId);
    blocks.push(parsed);
  }

  if (version === 1) {
    return { version: 1, blocks: blocks as ParagraphBlock[] };
  }
  return { version: 2, blocks };
}

export function blockCharacterCount(block: NoteBlock): number {
  if (block.type === "table") {
    let total = 0;
    for (const header of block.headers) total += header.length;
    for (const row of block.rows) {
      for (const cell of row) total += cell.length;
    }
    return total;
  }
  return block.text.length;
}

export function documentCharacterCount(blocks: readonly NoteBlock[]): number {
  let total = 0;
  for (const block of blocks) total += blockCharacterCount(block);
  return total;
}

export function blockSearchText(block: NoteBlock): string {
  if (block.type === "table") {
    return [block.headers, ...block.rows]
      .map((row) => row.join(" | "))
      .join("\n");
  }
  return block.text;
}

export function searchableText(document: { blocks: readonly NoteBlock[] }): string {
  return document.blocks.map(blockSearchText).join("\n\n");
}

function blockSignatureEntry(block: NoteBlock): unknown {
  switch (block.type) {
    case "paragraph":
      return [block.id, "paragraph", block.text];
    case "heading":
      return [block.id, "heading", block.level, block.text];
    case "bullet_item":
      return [block.id, "bullet_item", block.text];
    case "numbered_item":
      return [block.id, "numbered_item", block.text];
    case "checkbox":
      return [block.id, "checkbox", block.checked, block.text];
    case "table":
      return [block.id, "table", block.headers, block.rows];
  }
}

export function draftSignature(title: string, project: string, blocks: readonly NoteBlock[]): string {
  return JSON.stringify([title, project, blocks.map(blockSignatureEntry)]);
}

export type BlockTypeOption =
  | "paragraph"
  | "heading:1"
  | "heading:2"
  | "heading:3"
  | "bullet_item"
  | "numbered_item"
  | "checkbox"
  | "table";

export function blockTypeOption(block: NoteBlock): BlockTypeOption {
  if (block.type === "heading") return `heading:${block.level}`;
  return block.type;
}

export function convertBlock(block: NoteBlock, target: BlockTypeOption): NoteBlock {
  if (blockTypeOption(block) === target) return block;
  const plainText = block.type === "table"
    ? [block.headers, ...block.rows]
        .map((row) => row.map((cell) => cell.trim()).filter(Boolean).join(" — "))
        .filter(Boolean)
        .join("\n")
    : block.text;

  switch (target) {
    case "paragraph":
      return { id: block.id, type: "paragraph", text: plainText };
    case "heading:1":
      return { id: block.id, type: "heading", level: 1, text: plainText.replace(/\n+/g, " ") };
    case "heading:2":
      return { id: block.id, type: "heading", level: 2, text: plainText.replace(/\n+/g, " ") };
    case "heading:3":
      return { id: block.id, type: "heading", level: 3, text: plainText.replace(/\n+/g, " ") };
    case "bullet_item":
      return { id: block.id, type: "bullet_item", text: plainText };
    case "numbered_item":
      return { id: block.id, type: "numbered_item", text: plainText };
    case "checkbox":
      return {
        id: block.id,
        type: "checkbox",
        checked: block.type === "checkbox" ? block.checked : false,
        text: plainText,
      };
    case "table": {
      if (block.type === "table") return block;
      const pipeRow = parseMarkdownTableRow(plainText);
      if (pipeRow && pipeRow.length >= 1) {
        const cols = pipeRow.slice(0, tableColumnLimit);
        return {
          id: block.id,
          type: "table",
          headers: cols,
          rows: [Array.from({ length: cols.length }, () => "")],
        };
      }
      return {
        id: block.id,
        type: "table",
        headers: [plainText.trim() || "", ""],
        rows: [["", ""]],
      };
    }
  }
}

export function parseMarkdownTableRow(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|") || !trimmed.endsWith("|") || trimmed.length < 3) return null;
  const inner = trimmed.slice(1, -1);
  const cells = inner.split("|").map((cell) => cell.trim());
  if (cells.length < 1) return null;
  return cells;
}

function isMarkdownTableDivider(line: string, expectedColumns: number): boolean {
  const cells = parseMarkdownTableRow(line);
  if (!cells || cells.length !== expectedColumns) return false;
  return cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

export type MarkdownShortcutResult = {
  block: NoteBlock;
  cursorOffset?: number;
};

/**
 * Evaluates live Markdown prefix shortcuts when the user types Space at the start of a block.
 * Returns null when no shortcut applies.
 */
export function applyInputMarkdownShortcut(
  block: TextNoteBlock,
  nextText: string,
  selectionStart: number | null,
): MarkdownShortcutResult | null {
  if (selectionStart === null) return null;

  // Upgrade bullet_item into checkbox when user types `- [ ] ` or `- [x] ` character by character.
  if (block.type === "bullet_item") {
    const bulletCheckbox = /^\[( |x|X)?\] $/.exec(nextText.slice(0, selectionStart));
    if (bulletCheckbox) {
      const checked = bulletCheckbox[1]?.toLowerCase() === "x";
      return {
        block: {
          id: block.id,
          type: "checkbox",
          checked,
          text: nextText.slice(selectionStart),
        },
        cursorOffset: 0,
      };
    }
    return null;
  }

  if (block.type !== "paragraph") return null;

  const prefix = nextText.slice(0, selectionStart);
  const rest = nextText.slice(selectionStart);

  // Heading shortcuts: `# `, `## `, `### `
  const headingMatch = /^(#{1,3}) $/.exec(prefix);
  if (headingMatch) {
    const level = headingMatch[1].length as HeadingLevel;
    return {
      block: { id: block.id, type: "heading", level, text: rest },
      cursorOffset: 0,
    };
  }

  // Checkbox shortcuts: `[] `, `[ ] `, `[x] `, `- [ ] `, `- [x] `, `* [ ] `, `* [x] `
  const checkboxMatch = /^(?:[-*] )?\[( |x|X)?\] $/.exec(prefix);
  if (checkboxMatch) {
    const checked = checkboxMatch[1]?.toLowerCase() === "x";
    return {
      block: { id: block.id, type: "checkbox", checked, text: rest },
      cursorOffset: 0,
    };
  }

  // Bullet list shortcuts: `- `, `* `
  if (prefix === "- " || prefix === "* ") {
    return {
      block: { id: block.id, type: "bullet_item", text: rest },
      cursorOffset: 0,
    };
  }

  // Numbered list shortcut: `1. ` (or `<digits>. `)
  if (/^\d+\. $/.test(prefix)) {
    return {
      block: { id: block.id, type: "numbered_item", text: rest },
      cursorOffset: 0,
    };
  }

  // Quick empty table shortcuts: `| | ` or `/table `
  if ((prefix === "| | " || prefix === "/table ") && rest.trim() === "") {
    return {
      block: {
        id: block.id,
        type: "table",
        headers: ["", ""],
        rows: [["", ""]],
      },
    };
  }

  return null;
}

/**
 * Strips NUL bytes and unsafe C0/DEL control characters while normalizing line endings to LF.
 */
export function sanitizePlainText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

function clampBlockTextToBudget(block: NoteBlock, budget: number): { block: NoteBlock; used: number; truncated: boolean } {
  if (block.type !== "table") {
    if (block.text.length <= budget) {
      return { block, used: block.text.length, truncated: false };
    }
    const clamped = block.text.slice(0, Math.max(0, budget));
    return { block: { ...block, text: clamped }, used: clamped.length, truncated: true };
  }

  let remaining = Math.max(0, budget);
  let truncated = false;
  const clampCell = (cell: string) => {
    if (cell.length <= remaining) {
      remaining -= cell.length;
      return cell;
    }
    truncated = true;
    const slice = cell.slice(0, remaining);
    remaining = 0;
    return slice;
  };
  const headers = block.headers.map(clampCell);
  const rows = block.rows.map((row) => row.map(clampCell));
  return {
    block: { ...block, headers, rows },
    used: Math.max(0, budget) - remaining,
    truncated,
  };
}

export function clampBlocksToLimits(
  blocks: NoteBlock[],
  maxBlocks = blockLimit,
  maxChars = textLimit,
): { blocks: NoteBlock[]; truncatedChars: boolean; truncatedBlocks: boolean } {
  let truncatedBlocks = false;
  let working = blocks;
  if (working.length > maxBlocks) {
    truncatedBlocks = true;
    const kept = working.slice(0, maxBlocks - 1);
    const overflowText = working
      .slice(maxBlocks - 1)
      .map(blockSearchText)
      .join("\n");
    const tail = working[maxBlocks - 1];
    kept.push({ id: tail.id, type: "paragraph", text: overflowText });
    working = kept;
  }

  let remaining = maxChars;
  let truncatedChars = false;
  const clamped: NoteBlock[] = [];
  for (const block of working) {
    const result = clampBlockTextToBudget(block, remaining);
    remaining -= result.used;
    if (result.truncated) truncatedChars = true;
    clamped.push(result.block);
  }
  return { blocks: clamped, truncatedChars, truncatedBlocks };
}

/**
 * Parses sanitized multi-line plain text into structured blocks when Markdown block syntax
 * or multi-paragraph breaks are present. Treats all HTML/script text strictly as literal data.
 */
export function parsePastedBlocks(
  rawText: string,
  createId: () => string,
): { blocks: NoteBlock[]; structured: boolean } {
  const sanitized = sanitizePlainText(rawText);
  const lines = sanitized.split("\n");

  const hasMarkdownSyntax = lines.some((line, idx) => {
    if (/^#{1,6} \S/.test(line) || /^#{1,3} $/.test(line)) return true;
    if (/^(?:[-*] )?\[(?: |x|X)?\] /.test(line)) return true;
    if (/^[-*] /.test(line)) return true;
    if (/^\d+\. /.test(line)) return true;
    const headerCells = parseMarkdownTableRow(line);
    if (headerCells && idx + 1 < lines.length && isMarkdownTableDivider(lines[idx + 1], headerCells.length)) {
      return true;
    }
    return false;
  });

  const hasParagraphBreak = /\n\s*\n/.test(sanitized);
  if (!hasMarkdownSyntax && !hasParagraphBreak) {
    return {
      blocks: [{ id: createId(), type: "paragraph", text: sanitized }],
      structured: false,
    };
  }

  const blocks: NoteBlock[] = [];
  let paragraphLines: string[] = [];
  const flushParagraph = () => {
    if (!paragraphLines.length) return;
    blocks.push({
      id: createId(),
      type: "paragraph",
      text: paragraphLines.join("\n"),
    });
    paragraphLines = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    if (line.trim() === "") {
      flushParagraph();
      continue;
    }

    // Markdown pipe table: header row followed by divider row
    const headerCells = parseMarkdownTableRow(line);
    if (headerCells && i + 1 < lines.length && isMarkdownTableDivider(lines[i + 1], headerCells.length)) {
      flushParagraph();
      const colCount = Math.min(headerCells.length, tableColumnLimit);
      const headers = headerCells.slice(0, colCount);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && rows.length < tableRowLimit) {
        const rowCells = parseMarkdownTableRow(lines[i]);
        if (!rowCells) {
          i -= 1;
          break;
        }
        const normalizedRow = Array.from({ length: colCount }, (_, col) => rowCells[col] ?? "");
        rows.push(normalizedRow);
        i += 1;
      }
      if (rows.length === 0) {
        rows.push(Array.from({ length: colCount }, () => ""));
      }
      blocks.push({ id: createId(), type: "table", headers, rows });
      continue;
    }

    // Heading (# .. ######, clamped to level 1..3)
    const headingMatch = /^(#{1,6}) (.*)$/.exec(line);
    if (headingMatch) {
      flushParagraph();
      const level = Math.min(3, headingMatch[1].length) as HeadingLevel;
      blocks.push({ id: createId(), type: "heading", level, text: headingMatch[2] });
      continue;
    }

    // Checkbox (- [ ] / - [x] / [ ] / [x])
    const checkboxMatch = /^(?:[-*] )?\[( |x|X)?\] (.*)$/.exec(line);
    if (checkboxMatch) {
      flushParagraph();
      const checked = checkboxMatch[1]?.toLowerCase() === "x";
      blocks.push({ id: createId(), type: "checkbox", checked, text: checkboxMatch[2] });
      continue;
    }

    // Bullet item (- / *)
    const bulletMatch = /^[-*] (.*)$/.exec(line);
    if (bulletMatch) {
      flushParagraph();
      blocks.push({ id: createId(), type: "bullet_item", text: bulletMatch[1] });
      continue;
    }

    // Numbered item (1. )
    const numberedMatch = /^\d+\. (.*)$/.exec(line);
    if (numberedMatch) {
      flushParagraph();
      blocks.push({ id: createId(), type: "numbered_item", text: numberedMatch[1] });
      continue;
    }

    paragraphLines.push(line);
  }

  flushParagraph();

  if (blocks.length === 0) {
    return {
      blocks: [{ id: createId(), type: "paragraph", text: "" }],
      structured: false,
    };
  }
  return { blocks, structured: true };
}
