import { Fragment, Schema, Slice, type Node } from "prosemirror-model";
import { EditorState, TextSelection, type Command } from "prosemirror-state";
import { Decoration, DecorationSet, EditorView } from "prosemirror-view";
import { baseKeymap, splitBlock } from "prosemirror-commands";
import { history, redo, undo } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import type { KnowledgeSection } from "@c2t/types/office";
import { chapters } from "@c2t/types/office-knowledge";

export type DocumentSection = KnowledgeSection | "request" | "followUp";

// A paragraph is one line in the shared plain-text contract. Formatting the
// label with decorations keeps the role separator intact for Ask AI.
const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: {
      content: "text*",
      toDOM: () => ["p", 0],
      parseDOM: [{ tag: "p" }],
    },
    text: {},
  },
});
function paragraphs(text: string) {
  return text
    .split(/\r\n?|\n/)
    .map((line) =>
      schema.node("paragraph", null, line ? schema.text(line) : undefined),
    );
}
function serialize(doc: Node) {
  return doc.textBetween(0, doc.content.size, "\n");
}

function labels(doc: Node, section: DocumentSection, role: string) {
  const marks: Decoration[] = [];
  doc.forEach((node, pos) => {
    const line = node.textContent;
    const end = line.indexOf(" — ");
    if ((section === "roles" || section === "process") && end > 0) {
      const current =
        section === "roles" &&
        line.slice(0, end).trim().toLowerCase() === role.toLowerCase();
      marks.push(
        Decoration.inline(pos + 1, pos + 1 + end, {
          class: current ? "guide-label current" : "guide-label",
        }),
      );
    }
    if (!line)
      marks.push(
        Decoration.node(pos, pos + node.nodeSize, {
          "data-empty": "พิมพ์ข้อความ…",
        }),
      );
  });
  return DecorationSet.create(doc, marks);
}

export type ParagraphAction = "add" | "up" | "down" | "duplicate" | "delete";

export function editParagraph(action: ParagraphAction, at?: number): Command {
  return ({ doc, selection, tr }, dispatch) => {
    const index = at ?? selection.$from.index(0);
    if (index < 0 || index >= doc.childCount) return false;
    const blocks = [...doc.content.content];
    let target = index;
    switch (action) {
      case "up":
      case "down":
        target += action === "up" ? -1 : 1;
        if (target < 0 || target >= blocks.length) return false;
        blocks.splice(target, 0, ...blocks.splice(index, 1));
        break;
      case "delete":
        blocks.splice(index, 1);
        if (!blocks.length) blocks.push(schema.node("paragraph"));
        target = Math.min(index, blocks.length - 1);
        break;
      case "duplicate":
      case "add":
        target++;
        blocks.splice(
          target,
          0,
          action === "add" ? schema.node("paragraph") : blocks[index],
        );
        break;
    }
    tr.replaceWith(0, doc.content.size, blocks);
    const pos = blocks
      .slice(0, target)
      .reduce((n, block) => n + block.nodeSize, 1);
    dispatch?.(
      tr.setSelection(TextSelection.create(tr.doc, pos)).scrollIntoView(),
    );
    return true;
  };
}

export function createDocument(
  container: HTMLElement,
  text: string,
  section: DocumentSection,
  role: string,
  onChange: (text: string) => void,
  onSelection: (index: number) => void,
) {
  return new EditorView(container, {
    state: EditorState.create({
      doc: schema.node("doc", null, paragraphs(text)),
      plugins: [
        history(),
        keymap({
          "Mod-z": undo,
          "Shift-Mod-z": redo,
          "Mod-y": redo,
          "Alt-ArrowUp": editParagraph("up"),
          "Alt-ArrowDown": editParagraph("down"),
          "Shift-Enter": splitBlock,
          Escape: (_state, _dispatch, view) => {
            view?.dom.blur();
            return true;
          },
        }),
        keymap(baseKeymap),
      ],
    }),
    attributes: {
      role: "textbox",
      "aria-label":
        section === "request"
          ? "สรุปถึงหัวหน้า"
          : section === "followUp"
            ? "สิ่งที่ต้องตามต่อ"
            : chapters[section],
      "aria-multiline": "true",
      spellcheck: "true",
    },
    decorations: (state) => labels(state.doc, section, role),
    handlePaste(view, event) {
      // Accept the clipboard text only, never imported HTML or embedded files.
      const plain = event.clipboardData?.getData("text/plain");
      if (plain)
        view.dispatch(
          view.state.tr
            .replaceSelection(
              new Slice(Fragment.fromArray(paragraphs(plain)), 1, 1),
            )
            .scrollIntoView(),
        );
      return true;
    },
    dispatchTransaction(this: EditorView, tr) {
      const next = this.state.apply(tr);
      this.updateState(next);
      if (tr.docChanged) onChange(serialize(next.doc));
      if (tr.selectionSet || tr.docChanged)
        onSelection(next.selection.$from.index(0));
    },
  });
}
