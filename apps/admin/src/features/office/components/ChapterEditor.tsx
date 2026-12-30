import { useLayoutEffect, useRef, useState } from "react";
import { ActionIcon, Group } from "@mantine/core";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Ellipsis,
  Plus,
  Redo2,
  Trash2,
  Undo2,
} from "lucide-react";
import type { EditorView } from "prosemirror-view";
import { undo, redo } from "prosemirror-history";
import "prosemirror-view/style/prosemirror.css";
import {
  createDocument,
  editParagraph,
  type ParagraphAction,
  type DocumentSection,
} from "../lib/knowledgeDocument";
import { Actions, Button, IconButton } from "./Controls";

export function ChapterEditor({
  section,
  role,
  value,
  onChange,
}: {
  section: DocumentSection;
  role: string;
  value: string;
  onChange: (text: string) => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const [firstText] = useState(value);
  const change = useRef(onChange);
  const [cursor, setCursor] = useState({ index: 0, top: 0 });
  const [history, setHistory] = useState({ back: false, forward: false });
  useLayoutEffect(() => {
    change.current = onChange;
  });
  useLayoutEffect(() => {
    const host = holder.current!;
    const view = createDocument(
      host,
      firstText,
      section,
      role,
      (text) => {
        change.current(text);
        setHistory({ back: undo(view.state), forward: redo(view.state) });
      },
      (index) => align(index),
    );
    editor.current = view;
    if (section === "request" || section === "followUp") view.focus();
    let active = 0;
    function align(index: number) {
      const block = view.dom.children[index] as HTMLElement | undefined;
      if (!block) return;
      active = index;
      const top = block.offsetTop;
      setCursor((old) =>
        old.index === index && old.top === top ? old : { index, top },
      );
    }
    function point(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      const block = event.target.closest("p");
      if (block) align(Array.prototype.indexOf.call(view.dom.children, block));
    }
    const observer = new ResizeObserver(() => align(active));
    observer.observe(view.dom);
    view.dom.addEventListener("mouseover", point);
    return () => {
      observer.disconnect();
      view.dom.removeEventListener("mouseover", point);
      view.destroy();
      editor.current = null;
    };
  }, [section, role, firstText]);

  function apply(
    action: ParagraphAction | "undo" | "redo",
    index = cursor.index,
  ) {
    const view = editor.current;
    if (!view) return;
    const command =
      action === "undo"
        ? undo
        : action === "redo"
          ? redo
          : editParagraph(action, index);
    command(view.state, view.dispatch);
    view.focus();
  }
  const last = value.split(/\r\n?|\n/).length - 1;
  return (
    <>
      <div className="guide-editor">
        <div className="guide-copy" ref={holder} />
        <div className="paragraph-menu" style={{ top: cursor.top }}>
          <Actions
            align="bottom-start"
            trigger={
              <ActionIcon
                className="iconbtn"
                aria-label="จัดการย่อหน้า"
                title="จัดการย่อหน้า"
              >
                <Ellipsis size={17} />
              </ActionIcon>
            }
            items={[
              { label: "เพิ่มย่อหน้าด้านล่าง", icon: Plus, run: () => apply("add") },
              {
                label: "ทำสำเนาย่อหน้า",
                icon: Copy,
                run: () => apply("duplicate"),
              },
              {
                label: "เลื่อนขึ้น",
                icon: ArrowUp,
                disabled: cursor.index === 0,
                run: () => apply("up"),
              },
              {
                label: "เลื่อนลง",
                icon: ArrowDown,
                disabled: cursor.index === last,
                run: () => apply("down"),
              },
              {
                label: "ลบย่อหน้า",
                icon: Trash2,
                danger: true,
                run: () => apply("delete"),
              },
            ]}
          />
        </div>
      </div>
      <Group justify="space-between" className="chapter-tools">
        <Button kind="quiet" icon={Plus} onClick={() => apply("add", last)}>
          เพิ่มย่อหน้า
        </Button>
        <Group gap={3}>
          <IconButton
            title="เลิกทำ"
            icon={Undo2}
            onClick={() => apply("undo")}
            disabled={!history.back}
          />
          <IconButton
            title="ทำซ้ำ"
            icon={Redo2}
            onClick={() => apply("redo")}
            disabled={!history.forward}
          />
        </Group>
      </Group>
    </>
  );
}
