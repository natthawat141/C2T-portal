import { AdminSelect } from "@/components/ui/AdminSelect";
import { useState, useEffect, useRef } from "react";
import {
  Drawer,
  Group,
  Menu,
  Text,
  Button as MantineButton,
  ActionIcon as MantineActionIcon,
  UnstyledButton,
  Textarea,
} from "@mantine/core";

import {
  ArrowRight,
  ChevronDown,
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
  UserCog,
  type LucideIcon,
} from "lucide-react";
import { DraftList, ProposalEditor, type Proposal } from "./AssistantDrafts";
import type { AssistantResult } from "@c2t/types/office";
import { useOffice } from "../lib/context";
import { links } from "../lib/navigation";
import { api } from "../services/http";
import "./assistant.css";

const modelLabels: Record<string, string> = {
  "anthropic/claude-haiku-5.5": "Claude Haiku 5.5",
  "openai/gpt-6-luna": "GPT-6 Luna",
  "google/gemini-helium": "Gemini Helium",
};

const commandIcons: Partial<Record<string, LucideIcon>> = {
  my_tasks: ListChecks,
  team_workload: UsersRound,
  open_cases: Headset,
  next_events: CalendarDays,
  attendance: ChartNoAxesCombined,
  active_deals: BriefcaseBusiness,
  grades: GraduationCap,
  staff: UserCog,
  chat_summary: MessagesSquare,
  my_scope: ShieldCheck,
};

export function Assistant() {
  const { d, q } = useOffice();
  const [opened, show] = useState(false);
  const [expanded, expand] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const member = d.context.role === "M";
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform)
    ? "Command + I"
    : "Ctrl + I";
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
      <MantineButton
        type="button"
        ref={button}
        className="btn primary office-helper"
        aria-haspopup="dialog"
        aria-expanded={opened}
        aria-keyshortcuts="Control+I Meta+I"
        aria-label="Ask AI"
        title={"Ask AI · " + shortcut}
        onClick={() => show(true)}
      >
        Ask AI
      </MantineButton>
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
            <Drawer.Title className="helper-name">Ask AI</Drawer.Title>
            <MantineActionIcon
              type="button"
              className="helper-resize"
              aria-label={resize}
              title={resize}
              onClick={() => expand((v) => !v)}
            >
              {expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </MantineActionIcon>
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
                close={() => show(false)}
              />
            )}
          </Drawer.Body>
        </Drawer.Content>
      </Drawer.Root>
    </>
  );
}
function Workspace({ close }: { close: () => void }) {
  const [proposal, prepare] = useState<Proposal>();
  const [list, review] = useState(false);
  const [source, showSource] = useState("");
  const [focus, highlight] = useState<string>();
  const { d, q, go, can } = useOffice();
  const [tools, setTools] = useState<
    Awaited<ReturnType<typeof api.assistantTools>>
  >([]);
  const models = tools.find((t) => t.name === "ask_workspace")?.models;
  const preference = "c2t.ask.model." + d.context.id + "." + d.context.grant;
  const [selected, select] = useState(() => sessionStorage.getItem(preference));
  const model =
    selected === ""
      ? ""
      : selected && models?.includes(selected)
        ? selected
        : (models?.[0] ?? "");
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
    scroll.current?.scrollTo({ top: 0 });
  }, [answer, error, list, proposal]);
  async function run(name: string, title: string) {
    if (pending || !tools.some((t) => t.name === name)) return;
    const chat = name === "chat_summary";
    wait(
      name === "ask_workspace" && model
        ? "กำลังถาม " + modelLabels[model] + "…"
        : title,
    );
    fail("");
    update(undefined);
    try {
      const result = await api.assist(
        d.context,
        name,
        chat
          ? { room: room?.id }
          : name === "ask_workspace"
            ? { question: question.trim(), model: model || undefined }
            : {},
      );
      if (result.proposal) {
        showSource(
          result.notice
            ? result.notice + " · ใช้ข้อมูลที่แยกได้ในเครื่อง"
            : result.model
              ? "ร่างโดย " + modelLabels[result.model] + " · กรุณาตรวจความถูกต้อง"
              : "เตรียมข้อมูลในระบบ",
        );
        prepare(result.proposal);
      } else update(result);
      if (name === "ask_workspace" && !result.notice)
        ask((current) => (current === question ? "" : current));
    } catch (e) {
      fail(e instanceof Error ? e.message : "กรุณาลองอีกครั้ง");
    } finally {
      wait("");
    }
  }
  const choices = tools.filter(
    (t) => t.name !== "ask_workspace" && (t.name !== "chat_summary" || room),
  );
  const contextTool = room
    ? "chat_summary"
    : (
        {
          schedule: "next_events",
          deals: "active_deals",
          cases: "open_cases",
          report: "attendance",
          tasks: "my_tasks",
          scores: "grades",
          team: "team_workload",
          staff: "staff",
        } as Record<string, string>
      )[q.view];
  const sorted = choices.sort(
    (a, b) => Number(b.name === contextTool) - Number(a.name === contextTool),
  );
  const main = sorted.slice(0, 2);
  const more = sorted.slice(main.length);
  const canDraft = can("draft.save") && d.cohort.state !== "alumni";
  const canRoll = canDraft && can("attendance.open");
  if (proposal || list)
    return (
      <div className="helper-layout">
        <div className="helper-scroll" ref={scroll}>
          <div className="helper-content">
            {proposal ? (
              <ProposalEditor
                key={proposal.id ?? proposal.kind}
                source={source}
                proposal={proposal}
                back={() => {
                  prepare(undefined);
                  showSource("");
                }}
                done={(id) => {
                  showSource("");
                  highlight(id);
                  prepare(undefined);
                  review(true);
                  ask("");
                }}
              />
            ) : (
              <DraftList
                focus={focus}
                back={() => {
                  review(false);
                  highlight(undefined);
                }}
                open={prepare}
                close={close}
              />
            )}
          </div>
        </div>
      </div>
    );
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
                  <MantineButton
                    className="btn"
                    onClick={() => {
                      fail("");
                      wait("กำลังตรวจสิทธิ์…");
                      retry((n) => n + 1);
                    }}
                  >
                    ลองใหม่
                  </MantineButton>
                )}
              </p>
            )}
            {answer && (
              <section>
                {answer.notice && (
                  <p className="helper-notice" role="status">
                    {answer.notice} · แสดงผลจากระบบในเครื่อง
                  </p>
                )}
                <h3>{answer.title}</h3>
                <p>{answer.summary}</p>
                {answer.model && (
                  <small>
                    {modelLabels[answer.model]} · ตรวจสอบข้อมูลก่อนนำไปใช้
                  </small>
                )}
                {answer.model && answer.items.length > 0 && (
                  <h4>รายการที่เกี่ยวข้องในระบบ</h4>
                )}
                {answer.items.map((row, i) => {
                  const view = row.view;
                  const text = (
                    <span>
                      <strong>{row.label}</strong>
                      <small>{row.detail}</small>
                    </span>
                  );
                  return view && d.context.pages.includes(view) ? (
                    <UnstyledButton
                      className="helper-row"
                      key={i}
                      onClick={() => {
                        close();
                        go({
                          view,
                          id: row.id,
                          tab: row.tab,
                          event: row.event,
                        });
                      }}
                    >
                      {text}
                      <ArrowRight size={16} />
                    </UnstyledButton>
                  ) : (
                    <div className="helper-row" key={i}>
                      {text}
                    </div>
                  );
                })}
                {answer.method && (
                  <small>
                    {answer.method === "local-model"
                      ? "สรุปโดยโมเดลในเครื่อง"
                      : "อ้างอิงข้อความล่าสุดในห้อง"}{" "}
                    · อ่านอย่างเดียว
                  </small>
                )}
                <MantineButton
                  mt="md"
                  size="xs"
                  variant="default"
                  onClick={() => {
                    update(undefined);
                    fail("");
                  }}
                >
                  ถามเรื่องอื่น
                </MantineButton>
              </section>
            )}
          </div>
          {tools.length > 0 && !answer && !pending && (
            <>
              <h3>ให้ช่วยเรื่องไหน</h3>
              {room && choices.some((t) => t.name === "chat_summary") && (
                <Text className="helper-hint" size="sm" c="dimmed">
                  สรุปเฉพาะห้องนี้โดยไม่ตอบแทนคุณ
                  {d.context.role === "X" ? " · บันทึกผู้ตรวจอ่านโดยไม่รับช่วง" : ""}
                </Text>
              )}
              <div className="helper-options">
                {main.map((t) => {
                  const Icon = commandIcons[t.name];
                  return (
                    <UnstyledButton
                      className="helper-option"
                      key={t.name}
                      onClick={() => void run(t.name, t.title)}
                    >
                      {Icon && <Icon size={17} aria-hidden />}
                      <span>{t.title}</span>
                      <ArrowRight size={15} aria-hidden />
                    </UnstyledButton>
                  );
                })}
              </div>
              <Group mt="md" gap="xs">
                {canDraft && (
                  <Menu position="bottom-start" shadow="sm" width={202}>
                    <Menu.Target>
                      <MantineButton
                        size="xs"
                        variant="default"
                        rightSection={<ChevronDown size={14} />}
                      >
                        สร้างร่าง
                      </MantineButton>
                    </Menu.Target>
                    <Menu.Dropdown>
                      <Menu.Item onClick={() => prepare({ kind: "event" })}>
                        ร่างกิจกรรม
                      </Menu.Item>
                      {canRoll && (
                        <Menu.Item
                          onClick={() => prepare({ kind: "attendance" })}
                        >
                          ร่างรอบเช็กชื่อ
                        </Menu.Item>
                      )}
                    </Menu.Dropdown>
                  </Menu>
                )}
                {!!d.assistantDrafts.length && (
                  <MantineButton
                    size="xs"
                    variant="light"
                    onClick={() => review(true)}
                  >
                    ร่างรอตรวจ ({d.assistantDrafts.length})
                  </MantineButton>
                )}
                {!!more.length && (
                  <Menu position="bottom-start" width={220}>
                    <Menu.Target>
                      <MantineButton
                        size="xs"
                        variant="subtle"
                        rightSection={<ChevronDown size={14} />}
                      >
                        คำสั่งอื่น
                      </MantineButton>
                    </Menu.Target>
                    <Menu.Dropdown>
                      {more.map((t) => (
                        <Menu.Item
                          key={t.name}
                          onClick={() => void run(t.name, t.title)}
                        >
                          {t.title}
                        </Menu.Item>
                      ))}
                    </Menu.Dropdown>
                  </Menu>
                )}
              </Group>
              {canDraft && !room && (
                <Text mt="lg" size="sm" c="dimmed">
                  ลองพิมพ์ “สร้างกิจกรรม Executive Dinner พรุ่งนี้ 18:00–20:00
                  ที่ห้องบอลรูม” แล้วตรวจร่างก่อนเผยแพร่
                </Text>
              )}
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
          <Textarea
            variant="unstyled"
            className="helper-prompt"
            data-autofocus
            rows={2}
            value={question}
            maxLength={400}
            onChange={(e) => ask(e.target.value)}
            aria-label="ถามผู้ช่วย"
            placeholder={
              room
                ? "ถามเรื่องงาน หรือเลือกสรุปแชตด้านบน…"
                : canDraft
                  ? "ถามเรื่องงาน หรือบอกสิ่งที่ต้องการให้ร่าง…"
                  : "ถามเรื่องงานในรุ่นนี้…"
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
          {models?.length ? (
            <AdminSelect
              aria-label="โมเดลสำหรับคำถาม"
              value={model}
              disabled={!!pending}
              onChange={(nextValue) => {
                select(nextValue);
                sessionStorage.setItem(preference, nextValue);
              }}
              data={[
                ...models.map((id) => ({
                  value: id,
                  label: modelLabels[id] ?? id,
                })),
                { value: "", label: "ค้นในระบบเท่านั้น" },
              ]}
              className="compact-select helper-picker"
              comboboxProps={{
                position: "top-start",
                width: 210,
                offset: 6,
                zIndex: 1200,
              }}
            />
          ) : null}
          <MantineActionIcon
            variant="filled"
            size={36}
            radius="lg"
            type="submit"
            aria-label="ถาม"
            disabled={!question.trim() || !!pending || !tools.length}
          >
            <ArrowUp size={17} />
          </MantineActionIcon>
        </div>
        <small>
          {model
            ? "ส่งคำถามและยอดรวมผ่าน OpenRouter กรุณาเว้นข้อมูลส่วนบุคคล"
            : "ค้นตามหัวข้อในเครื่อง · ดูข้อมูลและช่วยร่างได้เท่านั้น"}
        </small>
      </form>
    </div>
  );
}
