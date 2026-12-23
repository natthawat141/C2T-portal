import { useState, useEffect, useRef } from "react";
import { Drawer } from "@mantine/core";
import {
  ArrowRight,
  Copy,
  Sparkles,
  ArrowUp,
  Maximize2,
  Minimize2,
  ListChecks,
  UsersRound,
  Headset,
  CalendarDays,
  ChartNoAxesCombined,
  BriefcaseBusiness,
  GraduationCap,
  ShieldCheck,
  MessagesSquare,
  PenLine,
  UserCog,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import type { AssistantResult } from "@c2t/types/office";
import { useOffice } from "../lib/context";
import { links } from "../lib/navigation";
import { api } from "../services/http";
import "./assistant.css";

export type InsertDraft = (text: string, basedOn?: string) => boolean;
const commandIcons: Record<string, LucideIcon> = {
  my_tasks: ListChecks,
  team_workload: UsersRound,
  open_cases: Headset,
  next_events: CalendarDays,
  attendance: ChartNoAxesCombined,
  active_deals: BriefcaseBusiness,
  grades: GraduationCap,
  staff: UserCog,
  chat_summary: MessagesSquare,
  reply_draft: PenLine,
  my_scope: ShieldCheck,
};

export function Assistant({ insert }: { insert?: InsertDraft }) {
  const { d, q } = useOffice();
  const [opened, show] = useState(false);
  const [expanded, expand] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const member = d.context.role === "M";
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform)
    ? "⌘ I"
    : "Ctrl I";
  useEffect(() => {
    if (member) return;
    function toggle(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.isComposing ||
        e.shiftKey ||
        e.altKey ||
        !(e.ctrlKey || e.metaKey) ||
        e.key.toLowerCase() !== "i"
      )
        return;
      if (
        !opened &&
        (document.querySelector('[role="dialog"],[role="menu"]') ||
          (e.target instanceof HTMLElement &&
            e.target.closest('input,textarea,[contenteditable="true"]')))
      )
        return;
      e.preventDefault();
      if (opened) show(false);
      else button.current?.click();
    }
    document.addEventListener("keydown", toggle);
    return () => document.removeEventListener("keydown", toggle);
  }, [member, opened]);
  if (member) return null;
  const resize = expanded ? "กลับไปแถบด้านข้าง" : "ขยายเต็มจอ";
  return (
    <>
      <button
        type="button"
        ref={button}
        className="office-helper"
        aria-haspopup="dialog"
        aria-expanded={opened}
        aria-keyshortcuts="Control+I Meta+I"
        aria-label="Ask AI"
        title={"Ask AI · " + shortcut}
        onClick={() => show(true)}
      >
        <Sparkles size={16} aria-hidden />
        <span>Ask AI</span>
        <kbd aria-hidden>{shortcut}</kbd>
      </button>
      <Drawer.Root
        classNames={{ content: "helper-panel" + (expanded ? " is-wide" : "") }}
        position="right"
        size={expanded ? "100%" : "min(100%, clamp(520px, 46vw, 760px))"}
        opened={opened}
        onClose={() => show(false)}
      >
        <Drawer.Overlay backgroundOpacity={0.12} />
        <Drawer.Content>
          <Drawer.Header className="helper-heading">
            <Drawer.Title className="helper-name">
              <Sparkles size={18} aria-hidden /> Ask AI
            </Drawer.Title>
            <button
              type="button"
              className="helper-resize"
              aria-label={resize}
              title={resize}
              onClick={() => expand((v) => !v)}
            >
              {expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
            <Drawer.CloseButton className="helper-close" aria-label="ปิดผู้ช่วย" />
          </Drawer.Header>
          <Drawer.Body className="helper-drawer">
            {opened && (
              <Workspace
                key={[
                  d.context.id,
                  d.context.grant,
                  d.context.cohort,
                  q.view,
                  q.id,
                ].join("/")}
                insert={insert}
                close={() => show(false)}
              />
            )}
          </Drawer.Body>
        </Drawer.Content>
      </Drawer.Root>
    </>
  );
}
function Workspace({
  close,
  insert,
}: {
  close: () => void;
  insert?: InsertDraft;
}) {
  const { d, q, go } = useOffice();
  const [tools, setTools] = useState<{ name: string; title: string }[]>([]);
  const [question, ask] = useState("");
  const [pending, wait] = useState("กำลังตรวจสิทธิ์…");
  const [answer, update] = useState<AssistantResult>();
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  const scope = useRef(d.context);
  const scroll = useRef<HTMLDivElement>(null);
  const room =
    q.view === "chats"
      ? d.chat?.threads.find((t) => t.kind === "direct" && t.id === q.id)
      : undefined;
  useEffect(() => {
    let live = true;
    api
      .assistantTools(scope.current)
      .then((t) => {
        if (live) setTools(t);
      })
      .catch(() => {
        if (live) fail("โหลดคำสั่งไม่ได้ กรุณาลองอีกครั้ง");
      })
      .finally(() => {
        if (live) wait("");
      });
    return () => {
      live = false;
    };
  }, [attempt]);
  useEffect(() => {
    if (answer || error) scroll.current?.scrollTo({ top: 0 });
  }, [answer, error]);
  async function run(name: string, title: string) {
    if (pending || !tools.some((t) => t.name === name)) return;
    const chat = name === "chat_summary" || name === "reply_draft";
    wait(title);
    fail("");
    update(undefined);
    try {
      const result = await api.assist(
        d.context,
        name,
        chat
          ? { room: room?.id }
          : name === "ask_workspace"
            ? { question: question.trim() }
            : {},
      );
      update(result);
      if (name === "ask_workspace") ask("");
    } catch (e) {
      fail(e instanceof Error ? e.message : "กรุณาลองอีกครั้ง");
    } finally {
      wait("");
    }
  }
  const choices = tools.filter(
    (t) =>
      t.name !== "ask_workspace" &&
      (t.name !== "chat_summary" || room) &&
      (t.name !== "reply_draft" ||
        (room && !room.restricted && !room.readOnly)),
  );
  const related = ({ name }: { name: string }) =>
    name === "chat_summary" ||
    name === "reply_draft" ||
    name ===
      (
        {
          schedule: "next_events",
          deals: "active_deals",
          cases: "open_cases",
          report: "attendance",
          tasks: "my_tasks",
          scores: "grades",
        } as Record<string, string>
      )[q.view];
  return (
    <div className="helper-layout">
      <div className="helper-scope">
        <strong>
          {d.context.title} · รุ่น {d.cohort.number}
        </strong>
        <div>
          {links[q.view][0]}
          {room && " · " + room.name}
        </div>
      </div>
      <div className="helper-scroll" ref={scroll}>
        <div className="helper-content">
          <div aria-live="polite">
            {pending && <p role="status">{pending}</p>}
            {error && (
              <p role="alert">
                {error}{" "}
                {!tools.length && (
                  <button
                    className="btn"
                    onClick={() => {
                      fail("");
                      wait("กำลังตรวจสิทธิ์…");
                      retry((n) => n + 1);
                    }}
                  >
                    ลองใหม่
                  </button>
                )}
              </p>
            )}
            {answer && (
              <section>
                <h3>{answer.title}</h3>
                <p>{answer.summary}</p>
                {answer.items.map((row, i) => {
                  const view = row.view;
                  const text = (
                    <span>
                      <strong>{row.label}</strong>
                      <small>{row.detail}</small>
                    </span>
                  );
                  return view && d.context.pages.includes(view) ? (
                    <button
                      className="helper-row"
                      key={i}
                      onClick={() => {
                        close();
                        go({ view, id: row.id, tab: row.tab });
                      }}
                    >
                      {text}
                      <ArrowRight size={16} />
                    </button>
                  ) : (
                    <div className="helper-row" key={i}>
                      {text}
                    </div>
                  );
                })}
                {answer.draft && (
                  <>
                    <p className="helper-draft">{answer.draft}</p>
                    {insert && (
                      <button
                        className="btn primary"
                        onClick={() => {
                          if (insert(answer.draft!, answer.basedOn)) close();
                        }}
                      >
                        วางในช่องแชต
                      </button>
                    )}{" "}
                    <button
                      className="btn"
                      onClick={() =>
                        void navigator.clipboard.writeText(answer.draft!).then(
                          () => toast.success("คัดลอกร่างแล้ว กรุณาตรวจก่อนส่ง"),
                          () => toast.error("คัดลอกไม่ได้ โปรดเลือกข้อความเอง"),
                        )
                      }
                    >
                      <Copy size={14} />
                      คัดลอกร่าง
                    </button>
                  </>
                )}
                {answer.method && (
                  <small>
                    {answer.method === "local-model"
                      ? "ร่างโดยโมเดลในเครื่อง โปรดตรวจสอบ"
                      : "อ้างอิงข้อความล่าสุดในห้อง" +
                        (answer.draft ? " · ร่างจากแบบข้อความ ยังไม่ได้ส่ง" : "")}
                  </small>
                )}
              </section>
            )}
          </div>
          {tools.length > 0 && (
            <>
              <h3>{answer ? "คำสั่งอื่น" : "ให้ช่วยเรื่องไหน"}</h3>
              {room && choices.some((t) => t.name === "chat_summary") && (
                <p className="helper-hint">
                  กดสรุปเพื่ออ่านเฉพาะแชตของ {room.name}{" "}
                  {d.context.role === "X" && "· บันทึกผู้ตรวจอ่านโดยไม่รับช่วง"}
                </p>
              )}
              <div className="helper-options">
                {choices
                  .sort((a, b) => Number(related(b)) - Number(related(a)))
                  .map((t) => {
                    const Icon = commandIcons[t.name] ?? Sparkles;
                    return (
                      <button
                        className="helper-option"
                        disabled={!!pending}
                        key={t.name}
                        onClick={() => void run(t.name, t.title)}
                      >
                        <Icon size={17} aria-hidden />
                        <span>{t.title}</span>
                        <ArrowRight size={15} aria-hidden />
                      </button>
                    );
                  })}
              </div>
            </>
          )}
        </div>
      </div>
      <form
        className="helper-ask"
        onSubmit={(e) => {
          e.preventDefault();
          if (question.trim()) void run("ask_workspace", "กำลังตรวจข้อมูล…");
        }}
      >
        <div>
          <textarea
            data-autofocus
            rows={2}
            value={question}
            maxLength={400}
            onChange={(e) => ask(e.target.value)}
            aria-label="ถามผู้ช่วย"
            placeholder={
              room ? "ถามเรื่องงานในรุ่นนี้ หรือเลือกคำสั่งแชตด้านบน…" : "ถามเรื่องงานในรุ่นนี้…"
            }
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button
            type="submit"
            aria-label="ถาม"
            disabled={!question.trim() || !!pending || !tools.length}
          >
            <ArrowUp size={17} />
          </button>
        </div>
        <small>ค้นตามหัวข้อในเครื่อง · ดูข้อมูลและช่วยร่างได้เท่านั้น</small>
      </form>
    </div>
  );
}
