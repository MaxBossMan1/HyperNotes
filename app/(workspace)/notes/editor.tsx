"use client";

import {
  startTransition,
  useActionState,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  applyInputMarkdownShortcut,
  blockLimit,
  blockTypeOption,
  documentCharacterCount,
  convertBlock,
  currentDocumentVersion,
  draftSignature,
  parseMarkdownTableRow,
  parsePastedBlocks,
  readDocument,
  sanitizePlainText,
  tableColumnLimit,
  tableRowLimit,
  textLimit,
  titleLimit,
  type BlockTypeOption,
  type NoteBlock,
  type Project,
  type TableBlock,
  type TextNoteBlock,
} from "../../../lib/notes";
import { saveNote } from "./actions";

type FocusTarget =
  | { kind: "text"; blockId: string; start?: number; end?: number }
  | { kind: "checkbox"; blockId: string }
  | { kind: "table-header"; blockId: string; col: number; start?: number; end?: number }
  | { kind: "table-cell"; blockId: string; row: number; col: number; start?: number; end?: number };

type HistorySnapshot = {
  blocks: NoteBlock[];
  focus: FocusTarget | null;
};

type EditorHistoryState = {
  blocks: NoteBlock[];
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  coalesceKey: string | null;
  pendingFocus: FocusTarget | null;
  focusSeq: number;
  notice: string | null;
};

const maxHistoryEntries = 150;

function focusKeyFor(target: FocusTarget): string {
  switch (target.kind) {
    case "text":
      return `text:${target.blockId}`;
    case "checkbox":
      return `checkbox:${target.blockId}`;
    case "table-header":
      return `table-header:${target.blockId}:${target.col}`;
    case "table-cell":
      return `table-cell:${target.blockId}:${target.row}:${target.col}`;
  }
}

function pushSnapshot(past: HistorySnapshot[], snapshot: HistorySnapshot): HistorySnapshot[] {
  const next = [...past, snapshot];
  return next.length > maxHistoryEntries ? next.slice(next.length - maxHistoryEntries) : next;
}

function blockHeadingLabel(block: NoteBlock, index: number, total: number): string {
  switch (block.type) {
    case "paragraph":
      return total === 1 ? "Note text" : `Paragraph ${index + 1}`;
    case "heading":
      return `Heading ${index + 1} (H${block.level})`;
    case "bullet_item":
      return `Bullet item ${index + 1}`;
    case "numbered_item":
      return `Numbered item ${index + 1}`;
    case "checkbox":
      return `Checkbox item ${index + 1}`;
    case "table":
      return `Table ${index + 1}`;
  }
}

function computeNumberedOrdinals(blocks: readonly NoteBlock[]): Map<string, number> {
  const ordinals = new Map<string, number>();
  let count = 0;
  for (const block of blocks) {
    if (block.type === "numbered_item") {
      count += 1;
      ordinals.set(block.id, count);
    } else {
      count = 0;
    }
  }
  return ordinals;
}

function NoteBlocksPreview({ blocks }: { blocks: readonly NoteBlock[] }) {
  const nodes: ReactNode[] = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    if (block.type === "bullet_item") {
      const items = [block];
      while (i + 1 < blocks.length && blocks[i + 1].type === "bullet_item") {
        i += 1;
        items.push(blocks[i] as typeof block);
      }
      nodes.push(
        <ul key={block.id} className="list-disc space-y-1 pl-5 text-zinc-200">
          {items.map((item) => (
            <li key={item.id} className="whitespace-pre-wrap break-words">{item.text}</li>
          ))}
        </ul>,
      );
      continue;
    }
    if (block.type === "numbered_item") {
      const items = [block];
      while (i + 1 < blocks.length && blocks[i + 1].type === "numbered_item") {
        i += 1;
        items.push(blocks[i] as typeof block);
      }
      nodes.push(
        <ol key={block.id} className="list-decimal space-y-1 pl-5 text-zinc-200">
          {items.map((item) => (
            <li key={item.id} className="whitespace-pre-wrap break-words">{item.text}</li>
          ))}
        </ol>,
      );
      continue;
    }
    switch (block.type) {
      case "paragraph":
        nodes.push(<p key={block.id} className="whitespace-pre-wrap break-words">{block.text}</p>);
        break;
      case "heading": {
        const size = block.level === 1
          ? "text-xl font-semibold text-zinc-100"
          : block.level === 2
            ? "text-lg font-semibold text-zinc-100"
            : "text-base font-semibold text-zinc-100";
        nodes.push(<p key={block.id} className={`${size} whitespace-pre-wrap break-words`}>{block.text}</p>);
        break;
      }
      case "checkbox":
        nodes.push(
          <div key={block.id} className="flex items-start gap-2.5">
            <input
              type="checkbox"
              checked={block.checked}
              disabled
              readOnly
              aria-label={`Saved checkbox: ${block.text || "empty"}`}
              className="mt-1 size-4 shrink-0 accent-teal-300"
            />
            <span className={`whitespace-pre-wrap break-words ${block.checked ? "text-zinc-400 line-through" : "text-zinc-200"}`}>
              {block.text}
            </span>
          </div>,
        );
        break;
      case "table":
        nodes.push(
          <div key={block.id} className="max-w-full overflow-x-auto rounded-lg border border-zinc-700">
            <table className="w-full min-w-[18rem] border-collapse text-left text-xs sm:text-sm">
              <thead className="bg-zinc-800/80 text-zinc-100">
                <tr>
                  {block.headers.map((header, colIdx) => (
                    <th key={colIdx} className="border-b border-r border-zinc-700 px-3 py-2 font-semibold last:border-r-0">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rowIdx) => (
                  <tr key={rowIdx} className="border-b border-zinc-700/70 last:border-b-0">
                    {row.map((cell, colIdx) => (
                      <td key={colIdx} className="border-r border-zinc-700/70 px-3 py-2 last:border-r-0">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        break;
    }
  }
  return <>{nodes}</>;
}

export function NoteEditor({
  id,
  copyId,
  initialTitle,
  initialBlocks,
  projectId,
  projects,
  revision,
  archived = false,
}: {
  id: string;
  copyId: string;
  initialTitle: string;
  initialBlocks: NoteBlock[];
  projectId: string;
  projects: Project[];
  revision?: number;
  archived?: boolean;
}) {
  const editorDomId = useId();
  const blocksRegionRef = useRef<HTMLDivElement>(null);
  const lastFocusedRef = useRef<FocusTarget | null>(null);

  const [save] = useState(() => saveNote.bind(null, id, copyId));
  const [state, action, pending] = useActionState(save, {});
  const [title, setTitle] = useState(initialTitle);
  const [project, setProject] = useState(projectId);
  const [editor, setEditor] = useState<EditorHistoryState>(() => ({
    blocks: initialBlocks,
    past: [],
    future: [],
    coalesceKey: null,
    pendingFocus: null,
    focusSeq: 0,
    notice: null,
  }));

  const blocks = editor.blocks;
  const [initialDraft] = useState(() => draftSignature(initialTitle, projectId, initialBlocks));
  const [base] = useState({ revision, archived });
  const currentRevision = state.revision ?? base.revision;
  const isArchived = state.archived ?? base.archived;
  const dirty = draftSignature(title, project, blocks) !== (state.saved ?? initialDraft);
  const serverNote = state.conflict;
  const serverDocument = readDocument(serverNote?.document);
  const selectableProjects = projects.filter((item) => !item.archived_at || item.id === project);
  const canAdd = blocks.length < blockLimit && !isArchived;
  const canUndo = editor.past.length > 0 && !isArchived;
  const canRedo = editor.future.length > 0 && !isArchived;
  const numberedOrdinals = computeNumberedOrdinals(blocks);
  const serializedDocument = JSON.stringify({ version: currentDocumentVersion, blocks });

  // Auto-fit block textareas so wrapped text on narrow viewports stays completely visible.
  useLayoutEffect(() => {
    const container = blocksRegionRef.current;
    if (!container) return;
    const textareas = container.querySelectorAll<HTMLTextAreaElement>("textarea[data-autosize='true']");
    for (const textarea of textareas) {
      const minHeight = Number(textarea.dataset.minHeight ?? "44");
      textarea.style.height = "0px";
      textarea.style.height = `${Math.max(minHeight, textarea.scrollHeight)}px`;
    }
  }, [blocks]);

  // Restore focus and text selection after shortcuts, block splits/reorders, paste, undo, and redo.
  useLayoutEffect(() => {
    const target = editor.pendingFocus;
    const container = blocksRegionRef.current;
    if (!target || !container || editor.focusSeq === 0) return;
    const key = focusKeyFor(target);
    const element = container.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(key)}"]`);
    if (!element) return;
    element.focus();
    if (
      (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement)
      && element.type !== "checkbox"
      && target.kind !== "checkbox"
      && target.start !== undefined
    ) {
      const clampedStart = Math.min(target.start, element.value.length);
      const clampedEnd = Math.min(target.end ?? target.start, element.value.length);
      element.setSelectionRange(clampedStart, clampedEnd);
    }
  }, [editor.focusSeq, editor.pendingFocus]);

  function applyEditorUpdate(
    prev: EditorHistoryState,
    rawNextBlocks: NoteBlock[],
    options: {
      pushHistory: boolean;
      extraSnapshot?: HistorySnapshot;
      snapshotFocus?: FocusTarget | null;
      nextFocus?: FocusTarget | null;
      coalesceKey?: string | null;
      customNotice?: string | null;
    },
  ): EditorHistoryState {
    if (rawNextBlocks.length > blockLimit || documentCharacterCount(rawNextBlocks) > textLimit) {
      return { ...prev, notice: "Edit could not fit. Notes allow up to 100 blocks and 20,000 characters." };
    }
    let past = prev.past;
    if (options.pushHistory) {
      past = pushSnapshot(past, {
        blocks: prev.blocks,
        focus: options.snapshotFocus ?? lastFocusedRef.current,
      });
    }
    if (options.extraSnapshot) {
      past = pushSnapshot(past, options.extraSnapshot);
    }

    const shouldFocus = options.nextFocus !== undefined && options.nextFocus !== null;
    return {
      blocks: rawNextBlocks,
      past,
      future: [],
      coalesceKey: options.coalesceKey ?? null,
      pendingFocus: options.nextFocus ?? null,
      focusSeq: shouldFocus ? prev.focusSeq + 1 : prev.focusSeq,
      notice: options.customNotice ?? null,
    };
  }

  function undo() {
    if (isArchived) return;
    setEditor((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      const nextPast = prev.past.slice(0, -1);
      const nextFuture = pushSnapshot(prev.future, {
        blocks: prev.blocks,
        focus: lastFocusedRef.current,
      });
      return {
        blocks: previous.blocks,
        past: nextPast,
        future: nextFuture,
        coalesceKey: null,
        pendingFocus: previous.focus,
        focusSeq: previous.focus ? prev.focusSeq + 1 : prev.focusSeq,
        notice: null,
      };
    });
  }

  function redo() {
    if (isArchived) return;
    setEditor((prev) => {
      if (prev.future.length === 0) return prev;
      const restored = prev.future[prev.future.length - 1];
      const nextFuture = prev.future.slice(0, -1);
      const nextPast = pushSnapshot(prev.past, {
        blocks: prev.blocks,
        focus: lastFocusedRef.current,
      });
      return {
        blocks: restored.blocks,
        past: nextPast,
        future: nextFuture,
        coalesceKey: null,
        pendingFocus: restored.focus,
        focusSeq: restored.focus ? prev.focusSeq + 1 : prev.focusSeq,
        notice: null,
      };
    });
  }

  function handleBlocksKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (isArchived) return;
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if ((key === "z" && event.shiftKey) || (key === "y" && !event.shiftKey)) {
        event.preventDefault();
        redo();
      }
    }
  }

  function handleTextBlockChange(block: TextNoteBlock, nextRawText: string, selectionStart: number | null) {
    const nextText = block.type === "heading" ? nextRawText.replace(/\n+/g, " ") : nextRawText;
    const targetKey = `text:${block.id}`;
    const priorFocus: FocusTarget = {
      kind: "text",
      blockId: block.id,
      start: block.text.length,
      end: block.text.length,
    };

    const shortcut = applyInputMarkdownShortcut(block, nextText, selectionStart);
    if (shortcut) {
      setEditor((prev) => {
        // Save pre-shortcut state if not already captured, plus the literal typed text (e.g. `# `)
        // so one Ctrl+Z restores literal `# ` and a second Ctrl+Z restores the text before `# `.
        const literalBlock: TextNoteBlock = { ...block, text: nextText };
        const literalBlocks = prev.blocks.map((item) => (item.id === block.id ? literalBlock : item));
        const nextBlocks = prev.blocks.map((item) => (item.id === block.id ? shortcut.block : item));
        const convertedFocus: FocusTarget = shortcut.block.type === "table"
          ? { kind: "table-header", blockId: shortcut.block.id, col: 0, start: 0, end: 0 }
          : {
              kind: "text",
              blockId: shortcut.block.id,
              start: shortcut.cursorOffset ?? 0,
              end: shortcut.cursorOffset ?? 0,
            };
        const shouldPushBase = prev.coalesceKey !== targetKey;
        return applyEditorUpdate(prev, nextBlocks, {
          pushHistory: shouldPushBase,
          snapshotFocus: priorFocus,
          extraSnapshot: {
            blocks: literalBlocks,
            focus: {
              kind: "text",
              blockId: block.id,
              start: selectionStart ?? nextText.length,
              end: selectionStart ?? nextText.length,
            },
          },
          nextFocus: convertedFocus,
        });
      });
      return;
    }

    setEditor((prev) => {
      const coalesce =
        prev.coalesceKey === targetKey
        && nextText.length === block.text.length + 1
        && !/\s$/.test(block.text);
      const nextBlocks = prev.blocks.map((item) =>
        item.id === block.id && item.type !== "table" ? { ...item, text: nextText } : item,
      );
      return applyEditorUpdate(prev, nextBlocks, {
        pushHistory: !coalesce,
        snapshotFocus: priorFocus,
        coalesceKey: targetKey,
      });
    });
  }

  function handleTextBlockKeyDown(event: KeyboardEvent<HTMLTextAreaElement>, block: TextNoteBlock, index: number) {
    if (isArchived) return;
    if ((event.ctrlKey || event.metaKey) && !event.altKey) return;

    const el = event.currentTarget;
    const selStart = el.selectionStart ?? 0;
    const selEnd = el.selectionEnd ?? 0;

    // Backspace at position 0 converts formatted blocks back to paragraph, or merges/removes an empty paragraph.
    if (event.key === "Backspace" && selStart === 0 && selEnd === 0) {
      if (block.type !== "paragraph") {
        event.preventDefault();
        setEditor((prev) => {
          const nextBlocks = prev.blocks.map((item) =>
            item.id === block.id ? ({ id: block.id, type: "paragraph", text: block.text } as const) : item,
          );
          return applyEditorUpdate(prev, nextBlocks, {
            pushHistory: true,
            snapshotFocus: { kind: "text", blockId: block.id, start: 0, end: 0 },
            nextFocus: { kind: "text", blockId: block.id, start: 0, end: 0 },
          });
        });
        return;
      }

      if (block.text === "" && blocks.length > 1 && index > 0) {
        event.preventDefault();
        const previousBlock = blocks[index - 1];
        const prevFocus: FocusTarget = previousBlock.type === "table"
          ? {
              kind: "table-cell",
              blockId: previousBlock.id,
              row: previousBlock.rows.length - 1,
              col: previousBlock.headers.length - 1,
            }
          : {
              kind: "text",
              blockId: previousBlock.id,
              start: previousBlock.text.length,
              end: previousBlock.text.length,
            };
        setEditor((prev) =>
          applyEditorUpdate(
            prev,
            prev.blocks.filter((item) => item.id !== block.id),
            {
              pushHistory: true,
              snapshotFocus: { kind: "text", blockId: block.id, start: 0, end: 0 },
              nextFocus: prevFocus,
            },
          ),
        );
        return;
      }
    }

    // Enter handling for Markdown pipe tables, headings, list items, and checkboxes.
    if (event.key === "Enter" && !event.shiftKey) {
      if (block.type === "paragraph") {
        const pipeCells = !block.text.includes("\n") ? parseMarkdownTableRow(block.text) : null;
        if (pipeCells && pipeCells.length >= 1) {
          event.preventDefault();
          if (pipeCells.length > tableColumnLimit) {
            setEditor((prev) => ({ ...prev, notice: "Tables allow up to eight columns. Your original text is preserved." }));
            return;
          }
          const headers = pipeCells;
          const tableBlock: TableBlock = {
            id: block.id,
            type: "table",
            headers,
            rows: [Array.from({ length: headers.length }, () => "")],
          };
          setEditor((prev) =>
            applyEditorUpdate(
              prev,
              prev.blocks.map((item) => (item.id === block.id ? tableBlock : item)),
              {
                pushHistory: true,
                snapshotFocus: { kind: "text", blockId: block.id, start: selStart, end: selEnd },
                nextFocus: { kind: "table-cell", blockId: block.id, row: 0, col: 0, start: 0, end: 0 },
              },
            ),
          );
        }
        return;
      }

      // Empty list/checkbox item + Enter exits back to a plain paragraph.
      if (
        (block.type === "bullet_item" || block.type === "numbered_item" || block.type === "checkbox")
        && block.text === ""
      ) {
        event.preventDefault();
        setEditor((prev) =>
          applyEditorUpdate(
            prev,
            prev.blocks.map((item) =>
              item.id === block.id ? ({ id: block.id, type: "paragraph", text: "" } as const) : item,
            ),
            {
              pushHistory: true,
              snapshotFocus: { kind: "text", blockId: block.id, start: 0, end: 0 },
              nextFocus: { kind: "text", blockId: block.id, start: 0, end: 0 },
            },
          ),
        );
        return;
      }

      // Heading / non-empty list / non-empty checkbox + Enter splits or creates the next block.
      if (blocks.length < blockLimit) {
        event.preventDefault();
        const before = block.text.slice(0, selStart);
        const after = block.text.slice(selEnd);
        const newId = crypto.randomUUID();
        const nextBlock: NoteBlock =
          block.type === "heading"
            ? { id: newId, type: "paragraph", text: after }
            : block.type === "bullet_item"
              ? { id: newId, type: "bullet_item", text: after }
              : block.type === "numbered_item"
                ? { id: newId, type: "numbered_item", text: after }
                : { id: newId, type: "checkbox", checked: false, text: after };
        setEditor((prev) => {
          const updatedCurrent: TextNoteBlock = { ...block, text: before };
          const nextBlocks = [...prev.blocks];
          const pos = nextBlocks.findIndex((item) => item.id === block.id);
          if (pos === -1) return prev;
          nextBlocks.splice(pos, 1, updatedCurrent, nextBlock);
          return applyEditorUpdate(prev, nextBlocks, {
            pushHistory: true,
            snapshotFocus: { kind: "text", blockId: block.id, start: selStart, end: selEnd },
            nextFocus: { kind: "text", blockId: newId, start: 0, end: 0 },
          });
        });
      }
    }
  }

  function handleTextBlockPaste(event: ClipboardEvent<HTMLTextAreaElement>, block: TextNoteBlock) {
    if (isArchived) return;
    event.preventDefault();
    const raw = event.clipboardData.getData("text/plain");
    const sanitized = sanitizePlainText(raw);
    if (!sanitized) return;

    const el = event.currentTarget;
    const selStart = el.selectionStart ?? block.text.length;
    const selEnd = el.selectionEnd ?? block.text.length;
    const before = block.text.slice(0, selStart);
    const after = block.text.slice(selEnd);

    if (block.type === "paragraph") {
      const parsed = parsePastedBlocks(sanitized, () => crypto.randomUUID());
      if (parsed.structured && parsed.blocks.length > 0) {
        setEditor((prev) => {
          const pos = prev.blocks.findIndex((item) => item.id === block.id);
          if (pos === -1) return prev;
          const replacement: NoteBlock[] = [];

          if (before === "" && after === "") {
            parsed.blocks.forEach((item, idx) => {
              replacement.push(idx === 0 ? { ...item, id: block.id } : item);
            });
          } else {
            let usedOriginalId = false;
            if (before !== "") {
              if (parsed.blocks[0].type === "paragraph") {
                parsed.blocks[0] = {
                  ...parsed.blocks[0],
                  id: block.id,
                  text: `${before}${parsed.blocks[0].text}`,
                };
                usedOriginalId = true;
              } else {
                replacement.push({ id: block.id, type: "paragraph", text: before });
                usedOriginalId = true;
              }
            }
            parsed.blocks.forEach((item, idx) => {
              if (idx === 0 && !usedOriginalId) {
                replacement.push({ ...item, id: block.id });
                usedOriginalId = true;
              } else {
                replacement.push(item);
              }
            });
            if (after !== "") {
              const last = replacement[replacement.length - 1];
              if (last && last.type === "paragraph") {
                replacement[replacement.length - 1] = { ...last, text: `${last.text}${after}` };
              } else {
                replacement.push({ id: crypto.randomUUID(), type: "paragraph", text: after });
              }
            }
          }

          const nextBlocks = [...prev.blocks];
          nextBlocks.splice(pos, 1, ...replacement);
          const lastInserted = replacement[replacement.length - 1];
          const nextFocus: FocusTarget = lastInserted.type === "table"
            ? {
                kind: "table-cell",
                blockId: lastInserted.id,
                row: lastInserted.rows.length - 1,
                col: lastInserted.headers.length - 1,
              }
            : {
                kind: "text",
                blockId: lastInserted.id,
                start: lastInserted.text.length,
                end: lastInserted.text.length,
              };
          return applyEditorUpdate(prev, nextBlocks, {
            pushHistory: true,
            snapshotFocus: { kind: "text", blockId: block.id, start: selStart, end: selEnd },
            nextFocus,
          });
        });
        return;
      }
    }

    const inlinePaste = block.type === "heading" ? sanitized.replace(/\n+/g, " ") : sanitized;
    const mergedText = `${before}${inlinePaste}${after}`;
    const cursor = before.length + inlinePaste.length;
    setEditor((prev) => {
      const nextBlocks = prev.blocks.map((item) =>
        item.id === block.id && item.type !== "table" ? { ...item, text: mergedText } : item,
      );
      return applyEditorUpdate(prev, nextBlocks, {
        pushHistory: true,
        snapshotFocus: { kind: "text", blockId: block.id, start: selStart, end: selEnd },
        nextFocus: { kind: "text", blockId: block.id, start: cursor, end: cursor },
      });
    });
  }

  function changeBlockType(block: NoteBlock, target: BlockTypeOption) {
    if (isArchived || blockTypeOption(block) === target) return;
    const converted = convertBlock(block, target);
    if (converted === block) {
      setEditor((prev) => ({ ...prev, notice: "Tables allow up to eight columns. Your original text is preserved." }));
      return;
    }
    const nextFocus: FocusTarget = converted.type === "table"
      ? { kind: "table-header", blockId: converted.id, col: 0, start: converted.headers[0].length, end: converted.headers[0].length }
      : { kind: "text", blockId: converted.id, start: converted.text.length, end: converted.text.length };
    setEditor((prev) =>
      applyEditorUpdate(
        prev,
        prev.blocks.map((item) => (item.id === block.id ? converted : item)),
        {
          pushHistory: true,
          nextFocus,
        },
      ),
    );
  }

  function moveBlock(index: number, delta: -1 | 1) {
    if (isArchived) return;
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= blocks.length) return;
    const movedBlock = blocks[index];
    const nextFocus: FocusTarget = movedBlock.type === "table"
      ? { kind: "table-header", blockId: movedBlock.id, col: 0 }
      : { kind: "text", blockId: movedBlock.id, start: movedBlock.text.length, end: movedBlock.text.length };
    setEditor((prev) => {
      if (targetIndex < 0 || targetIndex >= prev.blocks.length) return prev;
      const nextBlocks = [...prev.blocks];
      const [removed] = nextBlocks.splice(index, 1);
      nextBlocks.splice(targetIndex, 0, removed);
      return applyEditorUpdate(prev, nextBlocks, {
        pushHistory: true,
        nextFocus,
      });
    });
  }

  function removeBlock(index: number) {
    if (isArchived) return;
    setEditor((prev) => {
      if (prev.blocks.length <= 1) {
        const only = prev.blocks[0];
        const cleared: NoteBlock = { id: only.id, type: "paragraph", text: "" };
        return applyEditorUpdate(prev, [cleared], {
          pushHistory: true,
          nextFocus: { kind: "text", blockId: only.id, start: 0, end: 0 },
        });
      }
      const nextBlocks = prev.blocks.filter((_, idx) => idx !== index);
      const focusIdx = Math.min(index, nextBlocks.length - 1);
      const focusBlock = nextBlocks[focusIdx];
      const nextFocus: FocusTarget = focusBlock.type === "table"
        ? { kind: "table-header", blockId: focusBlock.id, col: 0 }
        : { kind: "text", blockId: focusBlock.id, start: focusBlock.text.length, end: focusBlock.text.length };
      return applyEditorUpdate(prev, nextBlocks, {
        pushHistory: true,
        nextFocus,
      });
    });
  }

  function appendBlock(kind: "paragraph" | "heading" | "bullet_item" | "numbered_item" | "checkbox" | "table") {
    if (!canAdd) return;
    const newId = crypto.randomUUID();
    const newBlock: NoteBlock =
      kind === "paragraph"
        ? { id: newId, type: "paragraph", text: "" }
        : kind === "heading"
          ? { id: newId, type: "heading", level: 2, text: "" }
          : kind === "bullet_item"
            ? { id: newId, type: "bullet_item", text: "" }
            : kind === "numbered_item"
              ? { id: newId, type: "numbered_item", text: "" }
              : kind === "checkbox"
                ? { id: newId, type: "checkbox", checked: false, text: "" }
                : { id: newId, type: "table", headers: ["", ""], rows: [["", ""]] };
    const nextFocus: FocusTarget = newBlock.type === "table"
      ? { kind: "table-header", blockId: newId, col: 0, start: 0, end: 0 }
      : { kind: "text", blockId: newId, start: 0, end: 0 };
    setEditor((prev) =>
      applyEditorUpdate(prev, [...prev.blocks, newBlock], {
        pushHistory: true,
        nextFocus,
      }),
    );
  }

  function toggleCheckbox(blockId: string) {
    if (isArchived) return;
    setEditor((prev) =>
      applyEditorUpdate(
        prev,
        prev.blocks.map((item) =>
          item.id === blockId && item.type === "checkbox" ? { ...item, checked: !item.checked } : item,
        ),
        {
          pushHistory: true,
          snapshotFocus: { kind: "checkbox", blockId },
          nextFocus: { kind: "checkbox", blockId },
        },
      ),
    );
  }

  function updateTableCell(
    table: TableBlock,
    location: { section: "header"; col: number } | { section: "body"; row: number; col: number },
    rawValue: string,
  ) {
    if (isArchived) return;
    const cleanValue = rawValue.replace(/\r?\n/g, " ");
    const targetKey = location.section === "header"
      ? `table-header:${table.id}:${location.col}`
      : `table-cell:${table.id}:${location.row}:${location.col}`;
    const oldValue = location.section === "header"
      ? table.headers[location.col] ?? ""
      : table.rows[location.row]?.[location.col] ?? "";
    const snapshotFocus: FocusTarget = location.section === "header"
      ? { kind: "table-header", blockId: table.id, col: location.col, start: oldValue.length, end: oldValue.length }
      : { kind: "table-cell", blockId: table.id, row: location.row, col: location.col, start: oldValue.length, end: oldValue.length };

    setEditor((prev) => {
      const coalesce =
        prev.coalesceKey === targetKey
        && cleanValue.length === oldValue.length + 1
        && !/\s$/.test(oldValue);
      const nextBlocks = prev.blocks.map((item) => {
        if (item.id !== table.id || item.type !== "table") return item;
        if (location.section === "header") {
          const headers = item.headers.map((cell, idx) => (idx === location.col ? cleanValue : cell));
          return { ...item, headers };
        }
        const rows = item.rows.map((row, rIdx) =>
          rIdx === location.row ? row.map((cell, cIdx) => (cIdx === location.col ? cleanValue : cell)) : row,
        );
        return { ...item, rows };
      });
      return applyEditorUpdate(prev, nextBlocks, {
        pushHistory: !coalesce,
        snapshotFocus,
        coalesceKey: targetKey,
      });
    });
  }

  function handleTableCellPaste(
    event: ClipboardEvent<HTMLTextAreaElement>,
    table: TableBlock,
    location: { section: "header"; col: number } | { section: "body"; row: number; col: number },
  ) {
    if (isArchived) return;
    event.preventDefault();
    const clean = sanitizePlainText(event.clipboardData.getData("text/plain"));
    if (!clean) return;

    const el = event.currentTarget;
    const currentVal = el.value;
    const selStart = el.selectionStart ?? currentVal.length;
    const selEnd = el.selectionEnd ?? currentVal.length;

    if (!clean.includes("\t") && !clean.includes("\n")) {
      const merged = `${currentVal.slice(0, selStart)}${clean}${currentVal.slice(selEnd)}`;
      const cursor = selStart + clean.length;
      const focusTarget: FocusTarget = location.section === "header"
        ? { kind: "table-header", blockId: table.id, col: location.col, start: cursor, end: cursor }
        : { kind: "table-cell", blockId: table.id, row: location.row, col: location.col, start: cursor, end: cursor };
      setEditor((prev) => {
        const nextBlocks = prev.blocks.map((item) => {
          if (item.id !== table.id || item.type !== "table") return item;
          if (location.section === "header") {
            return { ...item, headers: item.headers.map((c, idx) => (idx === location.col ? merged : c)) };
          }
          return {
            ...item,
            rows: item.rows.map((r, rIdx) =>
              rIdx === location.row ? r.map((c, cIdx) => (cIdx === location.col ? merged : c)) : r,
            ),
          };
        });
        return applyEditorUpdate(prev, nextBlocks, {
          pushHistory: true,
          nextFocus: focusTarget,
        });
      });
      return;
    }

    // Multi-cell TSV/newline paste fills grid safely within tableColumnLimit and tableRowLimit.
    const pastedRows = clean.replace(/\n$/, "").split("\n").map((line) => line.split("\t"));
    const maxPastedCols = Math.max(...pastedRows.map((r) => r.length));
    const startCol = location.col;
    const targetCols = Math.min(tableColumnLimit, Math.max(table.headers.length, startCol + maxPastedCols));

    setEditor((prev) => {
      const nextBlocks = prev.blocks.map((item) => {
        if (item.id !== table.id || item.type !== "table") return item;
        const headers = Array.from({ length: targetCols }, (_, c) => item.headers[c] ?? "");
        const rows = item.rows.map((r) => Array.from({ length: targetCols }, (_, c) => r[c] ?? ""));

        let rowCursor = location.section === "header" ? -1 : location.row;
        for (const pastedRow of pastedRows) {
          if (rowCursor >= tableRowLimit) break;
          if (rowCursor === -1) {
            for (let c = 0; c < pastedRow.length && startCol + c < targetCols; c += 1) {
              headers[startCol + c] = pastedRow[c];
            }
          } else {
            while (rows.length <= rowCursor && rows.length < tableRowLimit) {
              rows.push(Array.from({ length: targetCols }, () => ""));
            }
            if (rowCursor < rows.length) {
              for (let c = 0; c < pastedRow.length && startCol + c < targetCols; c += 1) {
                rows[rowCursor][startCol + c] = pastedRow[c];
              }
            }
          }
          rowCursor += 1;
        }
        return { ...item, headers, rows };
      });
      return applyEditorUpdate(prev, nextBlocks, { pushHistory: true });
    });
  }

  function addTableRow(table: TableBlock) {
    if (isArchived || table.rows.length >= tableRowLimit) return;
    const newRowIdx = table.rows.length;
    setEditor((prev) =>
      applyEditorUpdate(
        prev,
        prev.blocks.map((item) =>
          item.id === table.id && item.type === "table"
            ? { ...item, rows: [...item.rows, Array.from({ length: item.headers.length }, () => "")] }
            : item,
        ),
        {
          pushHistory: true,
          nextFocus: { kind: "table-cell", blockId: table.id, row: newRowIdx, col: 0, start: 0, end: 0 },
        },
      ),
    );
  }

  function removeTableRow(table: TableBlock) {
    if (isArchived || table.rows.length <= 1) return;
    const nextRowIdx = table.rows.length - 2;
    setEditor((prev) =>
      applyEditorUpdate(
        prev,
        prev.blocks.map((item) =>
          item.id === table.id && item.type === "table" ? { ...item, rows: item.rows.slice(0, -1) } : item,
        ),
        {
          pushHistory: true,
          nextFocus: { kind: "table-cell", blockId: table.id, row: nextRowIdx, col: 0 },
        },
      ),
    );
  }

  function addTableColumn(table: TableBlock) {
    if (isArchived || table.headers.length >= tableColumnLimit) return;
    const newColIdx = table.headers.length;
    setEditor((prev) =>
      applyEditorUpdate(
        prev,
        prev.blocks.map((item) =>
          item.id === table.id && item.type === "table"
            ? {
                ...item,
                headers: [...item.headers, ""],
                rows: item.rows.map((row) => [...row, ""]),
              }
            : item,
        ),
        {
          pushHistory: true,
          nextFocus: { kind: "table-header", blockId: table.id, col: newColIdx, start: 0, end: 0 },
        },
      ),
    );
  }

  function removeTableColumn(table: TableBlock) {
    if (isArchived || table.headers.length <= 1) return;
    const nextColIdx = table.headers.length - 2;
    setEditor((prev) =>
      applyEditorUpdate(
        prev,
        prev.blocks.map((item) =>
          item.id === table.id && item.type === "table"
            ? {
                ...item,
                headers: item.headers.slice(0, -1),
                rows: item.rows.map((row) => row.slice(0, -1)),
              }
            : item,
        ),
        {
          pushHistory: true,
          nextFocus: { kind: "table-header", blockId: table.id, col: nextColIdx },
        },
      ),
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const form = new FormData(event.currentTarget, submitter);
    startTransition(() => action(form));
  }

  return (
    <form action={action} onSubmit={submit} className="space-y-5">
      <input name="revision" type="hidden" value={currentRevision ?? ""} />
      <input name="document" type="hidden" value={serializedDocument} />
      <fieldset disabled={pending} className="min-w-0 space-y-5">
        <div className="note-panel space-y-5">
          <label className="note-label">
            Title
            <input
              className="note-input"
              name="title"
              required
              maxLength={titleLimit}
              placeholder="Give your note a title"
              value={title}
              readOnly={isArchived}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="note-label max-w-xs">
            Project
            <select
              className="note-input"
              name="project"
              value={project}
              disabled={isArchived}
              onChange={(event) => setProject(event.target.value)}
            >
              <option value="">No project</option>
              {selectableProjects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                  {item.archived_at ? " (archived)" : ""}
                </option>
              ))}
            </select>
            {isArchived && <input type="hidden" name="project" value={project} />}
          </label>

          <div
            ref={blocksRegionRef}
            onKeyDown={handleBlocksKeyDown}
            className="space-y-4 border-t border-zinc-700/80 pt-5"
          >
            {!isArchived && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs leading-relaxed text-zinc-400">
                  Markdown shortcuts:{" "}
                  <code className="whitespace-nowrap rounded bg-zinc-800 px-1 py-0.5 text-zinc-200">#</code>–
                  <code className="whitespace-nowrap rounded bg-zinc-800 px-1 py-0.5 text-zinc-200">###</code> heading,{" "}
                  <code className="whitespace-nowrap rounded bg-zinc-800 px-1 py-0.5 text-zinc-200">-</code> or{" "}
                  <code className="whitespace-nowrap rounded bg-zinc-800 px-1 py-0.5 text-zinc-200">1.</code> list,{" "}
                  <code className="whitespace-nowrap rounded bg-zinc-800 px-1 py-0.5 text-zinc-200">[ ]</code> checkbox,{" "}
                  <code className="whitespace-nowrap rounded bg-zinc-800 px-1 py-0.5 text-zinc-200">| A | B |</code> + Enter table
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="note-button px-3 text-xs"
                    onClick={undo}
                    disabled={!canUndo}
                    aria-label="Undo"
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    className="note-button px-3 text-xs"
                    onClick={redo}
                    disabled={!canRedo}
                    aria-label="Redo"
                  >
                    Redo
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {blocks.map((block, index) => {
                const label = blockHeadingLabel(block, index, blocks.length);
                const fieldId = `${editorDomId}-block-${block.id}`;
                const ordinal = numberedOrdinals.get(block.id) ?? 1;

                return (
                  <div
                    key={block.id}
                    data-block-id={block.id}
                    data-block-type={block.type}
                    className="min-w-0 space-y-2.5 rounded-xl border border-zinc-700/80 bg-[#1c1d20] p-3 sm:p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {block.type === "table" ? (
                        <span className="text-sm font-medium text-zinc-200">{label}</span>
                      ) : (
                        <label htmlFor={fieldId} className="text-sm font-medium text-zinc-200">
                          {label}
                        </label>
                      )}

                      {!isArchived && (
                        <div className="flex flex-wrap items-center gap-1">
                          <select
                            aria-label={`Block ${index + 1} type`}
                            value={blockTypeOption(block)}
                            onChange={(event) => changeBlockType(block, event.target.value as BlockTypeOption)}
                            className="min-h-11 rounded-lg border border-zinc-600 bg-[#191a1c] px-2 py-1.5 text-xs font-medium text-zinc-100"
                          >
                            <option value="paragraph">Paragraph</option>
                            <option value="heading:1">Heading 1</option>
                            <option value="heading:2">Heading 2</option>
                            <option value="heading:3">Heading 3</option>
                            <option value="bullet_item">Bullet list</option>
                            <option value="numbered_item">Numbered list</option>
                            <option value="checkbox">Checkbox</option>
                            <option value="table">Table</option>
                          </select>
                          <button
                            type="button"
                            className="note-button min-w-11 px-2 text-sm"
                            aria-label={`Move block ${index + 1} up`}
                            disabled={index === 0}
                            onClick={() => moveBlock(index, -1)}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="note-button min-w-11 px-2 text-sm"
                            aria-label={`Move block ${index + 1} down`}
                            disabled={index === blocks.length - 1}
                            onClick={() => moveBlock(index, 1)}
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            className="note-button min-w-11 px-2 text-xs text-zinc-300"
                            aria-label={`Remove block ${index + 1}`}
                            disabled={blocks.length === 1 && block.type === "paragraph" && block.text === ""}
                            onClick={() => removeBlock(index)}
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>

                    {block.type === "paragraph" && (
                      <textarea
                        id={fieldId}
                        data-focus-key={`text:${block.id}`}
                        data-autosize="true"
                        data-min-height={blocks.length === 1 ? "112" : "88"}
                        className="note-input min-h-22 resize-y leading-relaxed"
                        maxLength={textLimit}
                        placeholder="Write a thought, or type #, -, 1., [ ] or | A | B | for blocks…"
                        value={block.text}
                        readOnly={isArchived}
                        onFocus={(event) => {
                          lastFocusedRef.current = {
                            kind: "text",
                            blockId: block.id,
                            start: event.currentTarget.selectionStart,
                            end: event.currentTarget.selectionEnd,
                          };
                        }}
                        onSelect={(event) => {
                          lastFocusedRef.current = {
                            kind: "text",
                            blockId: block.id,
                            start: event.currentTarget.selectionStart,
                            end: event.currentTarget.selectionEnd,
                          };
                        }}
                        onKeyDown={(event) => handleTextBlockKeyDown(event, block, index)}
                        onPaste={(event) => handleTextBlockPaste(event, block)}
                        onChange={(event) =>
                          handleTextBlockChange(block, event.target.value, event.target.selectionStart)
                        }
                      />
                    )}

                    {block.type === "heading" && (
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className="mt-2.5 inline-flex shrink-0 rounded bg-teal-200/15 px-2 py-1 text-xs font-semibold text-teal-200">
                          H{block.level}
                        </span>
                        <textarea
                          id={fieldId}
                          rows={1}
                          data-focus-key={`text:${block.id}`}
                          data-autosize="true"
                          data-min-height="48"
                          maxLength={textLimit}
                          placeholder={`Heading ${block.level}`}
                          value={block.text}
                          readOnly={isArchived}
                          className={`note-input resize-none overflow-hidden leading-snug font-semibold ${
                            block.level === 1
                              ? "text-2xl sm:text-3xl"
                              : block.level === 2
                                ? "text-xl sm:text-2xl"
                                : "text-lg sm:text-xl"
                          }`}
                          onFocus={(event) => {
                            lastFocusedRef.current = {
                              kind: "text",
                              blockId: block.id,
                              start: event.currentTarget.selectionStart,
                              end: event.currentTarget.selectionEnd,
                            };
                          }}
                          onSelect={(event) => {
                            lastFocusedRef.current = {
                              kind: "text",
                              blockId: block.id,
                              start: event.currentTarget.selectionStart,
                              end: event.currentTarget.selectionEnd,
                            };
                          }}
                          onKeyDown={(event) => handleTextBlockKeyDown(event, block, index)}
                          onPaste={(event) => handleTextBlockPaste(event, block)}
                          onChange={(event) =>
                            handleTextBlockChange(block, event.target.value, event.target.selectionStart)
                          }
                        />
                      </div>
                    )}

                    {block.type === "bullet_item" && (
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="mt-2.5 flex h-6 w-6 shrink-0 items-center justify-center text-lg font-bold text-teal-200"
                        >
                          •
                        </span>
                        <textarea
                          id={fieldId}
                          rows={1}
                          data-focus-key={`text:${block.id}`}
                          data-autosize="true"
                          data-min-height="44"
                          className="note-input resize-none overflow-hidden leading-relaxed"
                          maxLength={textLimit}
                          placeholder="List item"
                          value={block.text}
                          readOnly={isArchived}
                          onFocus={(event) => {
                            lastFocusedRef.current = {
                              kind: "text",
                              blockId: block.id,
                              start: event.currentTarget.selectionStart,
                              end: event.currentTarget.selectionEnd,
                            };
                          }}
                          onSelect={(event) => {
                            lastFocusedRef.current = {
                              kind: "text",
                              blockId: block.id,
                              start: event.currentTarget.selectionStart,
                              end: event.currentTarget.selectionEnd,
                            };
                          }}
                          onKeyDown={(event) => handleTextBlockKeyDown(event, block, index)}
                          onPaste={(event) => handleTextBlockPaste(event, block)}
                          onChange={(event) =>
                            handleTextBlockChange(block, event.target.value, event.target.selectionStart)
                          }
                        />
                      </div>
                    )}

                    {block.type === "numbered_item" && (
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="mt-2.5 flex h-6 min-w-6 shrink-0 items-center justify-center text-sm font-semibold tabular-nums text-teal-200"
                        >
                          {ordinal}.
                        </span>
                        <textarea
                          id={fieldId}
                          rows={1}
                          data-focus-key={`text:${block.id}`}
                          data-autosize="true"
                          data-min-height="44"
                          className="note-input resize-none overflow-hidden leading-relaxed"
                          maxLength={textLimit}
                          placeholder="List item"
                          value={block.text}
                          readOnly={isArchived}
                          onFocus={(event) => {
                            lastFocusedRef.current = {
                              kind: "text",
                              blockId: block.id,
                              start: event.currentTarget.selectionStart,
                              end: event.currentTarget.selectionEnd,
                            };
                          }}
                          onSelect={(event) => {
                            lastFocusedRef.current = {
                              kind: "text",
                              blockId: block.id,
                              start: event.currentTarget.selectionStart,
                              end: event.currentTarget.selectionEnd,
                            };
                          }}
                          onKeyDown={(event) => handleTextBlockKeyDown(event, block, index)}
                          onPaste={(event) => handleTextBlockPaste(event, block)}
                          onChange={(event) =>
                            handleTextBlockChange(block, event.target.value, event.target.selectionStart)
                          }
                        />
                      </div>
                    )}

                    {block.type === "checkbox" && (
                      <div className="flex min-w-0 items-start gap-2.5">
                        <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-600 bg-[#191a1c] hover:border-teal-200/70">
                          <input
                            type="checkbox"
                            data-focus-key={`checkbox:${block.id}`}
                            checked={block.checked}
                            disabled={isArchived}
                            aria-label={`Checkbox ${index + 1} completed`}
                            className="size-5 accent-teal-300"
                            onFocus={() => {
                              lastFocusedRef.current = { kind: "checkbox", blockId: block.id };
                            }}
                            onChange={() => toggleCheckbox(block.id)}
                          />
                        </label>
                        <textarea
                          id={fieldId}
                          rows={1}
                          data-focus-key={`text:${block.id}`}
                          data-autosize="true"
                          data-min-height="44"
                          className={`note-input resize-none overflow-hidden leading-relaxed ${
                            block.checked ? "text-zinc-400 line-through decoration-zinc-500" : ""
                          }`}
                          maxLength={textLimit}
                          placeholder="To-do item"
                          value={block.text}
                          readOnly={isArchived}
                          onFocus={(event) => {
                            lastFocusedRef.current = {
                              kind: "text",
                              blockId: block.id,
                              start: event.currentTarget.selectionStart,
                              end: event.currentTarget.selectionEnd,
                            };
                          }}
                          onSelect={(event) => {
                            lastFocusedRef.current = {
                              kind: "text",
                              blockId: block.id,
                              start: event.currentTarget.selectionStart,
                              end: event.currentTarget.selectionEnd,
                            };
                          }}
                          onKeyDown={(event) => handleTextBlockKeyDown(event, block, index)}
                          onPaste={(event) => handleTextBlockPaste(event, block)}
                          onChange={(event) =>
                            handleTextBlockChange(block, event.target.value, event.target.selectionStart)
                          }
                        />
                      </div>
                    )}

                    {block.type === "table" && (
                      <div className="min-w-0 space-y-3">
                        <div className="max-w-full overflow-x-auto rounded-lg border border-zinc-700 bg-[#191a1c]">
                          <table className="w-full min-w-[26rem] border-collapse text-left text-sm">
                            <thead className="bg-zinc-800/80">
                              <tr>
                                {block.headers.map((header, colIdx) => (
                                  <th
                                    key={colIdx}
                                    className="border-b border-r border-zinc-700 p-1.5 align-top font-semibold last:border-r-0"
                                  >
                                    <textarea
                                      rows={1}
                                      data-autosize="true"
                                      data-min-height="44"
                                      data-focus-key={`table-header:${block.id}:${colIdx}`}
                                      aria-label={`Table ${index + 1} header ${colIdx + 1}`}
                                      placeholder={`Column ${colIdx + 1}`}
                                      value={header}
                                      readOnly={isArchived}
                                      maxLength={textLimit}
                                      className="min-h-11 w-full min-w-[8rem] resize-none overflow-hidden rounded-md border border-transparent bg-transparent px-2.5 py-2 text-sm leading-snug font-semibold text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:bg-[#141517]"
                                      onFocus={(event) => {
                                        lastFocusedRef.current = {
                                          kind: "table-header",
                                          blockId: block.id,
                                          col: colIdx,
                                          start: event.currentTarget.selectionStart ?? undefined,
                                          end: event.currentTarget.selectionEnd ?? undefined,
                                        };
                                      }}
                                      onKeyDown={(event) => {
                                        if (event.key === "Enter" && !event.shiftKey) event.preventDefault();
                                      }}
                                      onPaste={(event) =>
                                        handleTableCellPaste(event, block, { section: "header", col: colIdx })
                                      }
                                      onChange={(event) =>
                                        updateTableCell(block, { section: "header", col: colIdx }, event.target.value)
                                      }
                                    />
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {block.rows.map((row, rowIdx) => (
                                <tr key={rowIdx} className="border-b border-zinc-700/70 last:border-b-0">
                                  {row.map((cell, colIdx) => (
                                    <td
                                      key={colIdx}
                                      className="border-r border-zinc-700/70 p-1.5 align-top last:border-r-0"
                                    >
                                      <textarea
                                        rows={1}
                                        data-autosize="true"
                                        data-min-height="44"
                                        data-focus-key={`table-cell:${block.id}:${rowIdx}:${colIdx}`}
                                        aria-label={`Table ${index + 1} row ${rowIdx + 1} column ${colIdx + 1}`}
                                        placeholder="—"
                                        value={cell}
                                        readOnly={isArchived}
                                        maxLength={textLimit}
                                        className="min-h-11 w-full min-w-[8rem] resize-none overflow-hidden rounded-md border border-transparent bg-transparent px-2.5 py-2 text-sm leading-snug text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-600 focus:bg-[#141517]"
                                        onFocus={(event) => {
                                          lastFocusedRef.current = {
                                            kind: "table-cell",
                                            blockId: block.id,
                                            row: rowIdx,
                                            col: colIdx,
                                            start: event.currentTarget.selectionStart ?? undefined,
                                            end: event.currentTarget.selectionEnd ?? undefined,
                                          };
                                        }}
                                        onKeyDown={(event) => {
                                          if (event.key === "Enter" && !event.shiftKey) event.preventDefault();
                                        }}
                                        onPaste={(event) =>
                                          handleTableCellPaste(event, block, {
                                            section: "body",
                                            row: rowIdx,
                                            col: colIdx,
                                          })
                                        }
                                        onChange={(event) =>
                                          updateTableCell(
                                            block,
                                            { section: "body", row: rowIdx, col: colIdx },
                                            event.target.value,
                                          )
                                        }
                                      />
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {!isArchived && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              className="note-button px-3 text-xs"
                              aria-label={`Add row to table ${index + 1}`}
                              disabled={block.rows.length >= tableRowLimit}
                              onClick={() => addTableRow(block)}
                            >
                              + Row
                            </button>
                            <button
                              type="button"
                              className="note-button px-3 text-xs"
                              aria-label={`Remove row from table ${index + 1}`}
                              disabled={block.rows.length <= 1}
                              onClick={() => removeTableRow(block)}
                            >
                              − Row
                            </button>
                            <button
                              type="button"
                              className="note-button px-3 text-xs"
                              aria-label={`Add column to table ${index + 1}`}
                              disabled={block.headers.length >= tableColumnLimit}
                              onClick={() => addTableColumn(block)}
                            >
                              + Column
                            </button>
                            <button
                              type="button"
                              className="note-button px-3 text-xs"
                              aria-label={`Remove column from table ${index + 1}`}
                              disabled={block.headers.length <= 1}
                              onClick={() => removeTableColumn(block)}
                            >
                              − Column
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {editor.notice && (
              <p className="text-xs text-amber-200">
                {editor.notice}
              </p>
            )}

            {canAdd && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  className="note-button text-xs sm:text-sm"
                  onClick={() => appendBlock("paragraph")}
                >
                  Add paragraph
                </button>
                <button
                  type="button"
                  className="note-button text-xs sm:text-sm"
                  onClick={() => appendBlock("heading")}
                >
                  Add heading
                </button>
                <button
                  type="button"
                  className="note-button text-xs sm:text-sm"
                  onClick={() => appendBlock("bullet_item")}
                >
                  Add bullet list
                </button>
                <button
                  type="button"
                  className="note-button text-xs sm:text-sm"
                  onClick={() => appendBlock("numbered_item")}
                >
                  Add numbered list
                </button>
                <button
                  type="button"
                  className="note-button text-xs sm:text-sm"
                  onClick={() => appendBlock("checkbox")}
                >
                  Add checkbox
                </button>
                <button
                  type="button"
                  className="note-button text-xs sm:text-sm"
                  onClick={() => appendBlock("table")}
                >
                  Add table
                </button>
              </div>
            )}
          </div>
        </div>

        {serverNote && (
          <section role="alert" className="note-panel space-y-3 border-amber-400/40">
            <h2 className="font-semibold text-amber-200">A newer version was saved</h2>
            <p className="text-sm text-zinc-300">
              Your draft is still in the editor. Save it as a copy to keep both edits.
            </p>
            <details className="text-sm">
              <summary className="cursor-pointer text-amber-200">Inspect saved version</summary>
              <div className="mt-3 space-y-2 break-words">
                <p className="font-semibold">{serverNote.title}</p>
                {serverDocument ? (
                  <NoteBlocksPreview blocks={serverDocument.blocks} />
                ) : (
                  <p>This version uses an unsupported document format.</p>
                )}
              </div>
            </details>
          </section>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {serverNote ? (
            <button className="note-button note-primary" name="operation" value="copy">
              Save draft as copy
            </button>
          ) : isArchived ? (
            <button className="note-button note-primary" name="operation" value="restore" formNoValidate>
              Restore note
            </button>
          ) : (
            <button
              className="note-button note-primary"
              name="operation"
              value={currentRevision ? "save" : "create"}
            >
              {currentRevision ? "Save changes" : "Create note"}
            </button>
          )}
          {currentRevision && !isArchived && !serverNote && (
            <button className="note-button" name="operation" value="archive" formNoValidate disabled={dirty}>
              Archive note
            </button>
          )}
          {pending ? (
            <p role="status" className="text-sm text-zinc-400">
              Saving…
            </p>
          ) : state.status && !dirty ? (
            <p role="status" className="text-sm text-teal-200">
              {state.status}
            </p>
          ) : (
            dirty && <p className="text-sm text-zinc-400">Unsaved changes</p>
          )}
        </div>
        {state.error && (
          <p role="alert" className="text-sm text-rose-300">
            {state.error}
          </p>
        )}
      </fieldset>
    </form>
  );
}
