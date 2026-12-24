import {
  canPlan,
  workKinds,
  workForms,
  type SavedWork,
} from "@c2t/types/office-plans";
import { revisePlan } from "../lib/planFields";
import { WorkEditor, WorkList, type ActivePlan } from "./AssistantWork";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { lazy, Suspense, useState, useEffect, useRef } from "react";
import {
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

// The SDK's development inspector would overlay staff controls in local review.
if (import.meta.env.DEV)
  Reflect.set(globalThis, Symbol.for("openui.devtools.autoMount"), true);
const AssistantResponse = lazy(() => import("./AssistantResult"));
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
  official_topics: MessagesSquare,
  crm_summary: ListChecks,
  chat_waiting: MessagesSquare,
  survey_responses: ChartNoAxesCombined,
  my_scope: ShieldCheck,
};

export default function Workspace({ close }: { close: () => void }) {
  const [plan, setPlan] = useState<ActivePlan>();
  const [search, filterMenu] = useState("");
  const [filter, filterDrafts] = useState<string[]>();
  const [publishing, publishReview] = useState(false);
  const [proposal, prepare] = useState<Proposal>();
  const [list, review] = useState(false);
  const [source, showSource] = useState("");
  const [focus, highlight] = useState<string>();
  const { d, q, can, busy } = useOffice();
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
  }, [answer, error, list, proposal, plan?.kind, plan?.review, filter]);
  function openSaved(r: SavedWork) {
    setPlan({
      kind: r.kind,
      values: r.values,
      saved: r,
      review: true,
      version: d.version,
    });
    review(false);
    update(undefined);
    fail("");
    ask("");
  }
  async function run(name: string, title: string, prompt = question.trim()) {
    if (pending || !tools.some((t) => t.name === name)) return;
    if (busy) return;
    if (plan || proposal) {
      const chat = /แช็?[ตท]|chat|ตอบแทน|พิมพ์|ส่งข้อความ|reply|ทักหา/i.test(prompt);
      if (chat) {
        fail("ผู้ช่วยไม่พิมพ์หรือตอบแชตแทนเจ้าหน้าที่");
        ask("");
        return;
      }
      if (
        /^(?:ช่วย|ขอ|กรุณา|กด|ตกลง|โอเค|\s)*(?:เผยแพร่|เผยแผร่|เปิดรุ่น|เปิดรอบ|ยืนยัน|อนุมัติ|publish|approve|ตรวจร่าง|ประกาศเลย|ส่งเลย)/i.test(
          prompt,
        )
      ) {
        const cohortNo = prompt.match(/รุ่น\s*(?:ที่)?\s*(\d+)/)?.[1];
        if (
          cohortNo &&
          Number(cohortNo) !== Number(plan?.values.number || d.cohort.number)
        ) {
          fail("เลขรุ่นไม่ตรงกับร่างที่เปิดอยู่ กรุณาตรวจรุ่นอีกครั้ง");
          return;
        }
        fail("");
        ask("");
        if (plan) setPlan({ ...plan, review: true });
        else publishReview(true);
        return;
      }
      if (proposal) {
        fail("แก้รายละเอียดในร่าง หรือพิมพ์ “เผยแพร่” เพื่อเตรียมตรวจผู้รับ");
        return;
      }
    }
    if (plan) {
      if (
        /^(?:ช่วย)?(?:แก้ไข|แก้ร่าง|แก้|ปรับร่าง|edit)(?:ให้หน่อย|ได้ไหม)?$/i.test(prompt)
      ) {
        ask("");
        fail("");
        setPlan({ ...plan, review: false });
        return;
      }
      const values = revisePlan(plan, prompt);
      if (values) {
        fail("");
        ask("");
        setPlan({ ...plan, review: false, values });
        return;
      }
      if (!plan.saved || plan.values !== plan.saved.values) {
        fail("แก้ข้อมูลในแบบร่าง หรือบันทึกร่างก่อนถามเรื่องใหม่");
        return;
      }
      setPlan(undefined);
    }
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
            ? { question: prompt, model: model || undefined }
            : {},
      );
      review(false);
      filterDrafts(undefined);
      highlight(undefined);
      if (result.plan && canPlan(d.context, result.plan.kind)) {
        setPlan({ ...result.plan, review: false, version: d.version });
      } else if (result.reviewDrafts?.length) {
        const ids = result.reviewDrafts;
        const row =
          ids.length === 1
            ? d.workDrafts.find((r) => r.id === ids[0])
            : undefined;
        if (row) openSaved(row);
        else {
          filterDrafts(ids);
          review(true);
        }
      } else if (result.proposal) {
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
          chats: "chat_waiting",
          surveys: "survey_responses",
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
  const permitted = workKinds
    .filter((k) => canPlan(d.context, k))
    .sort(
      (a, b) =>
        Number(workForms[b].view === q.view) -
        Number(workForms[a].view === q.view),
    );
  const matches = (s: string) =>
    s.toLowerCase().includes(search.trim().toLowerCase());
  const shown = permitted.filter((k) =>
    matches(workForms[k].title + " " + links[workForms[k].view][0] + " " + k),
  );
  const showRoll = canRoll && matches("ร่างรอบเช็กชื่อ เช็คชื่อ attendance");
  const showEvent = canDraft && matches("ร่างกิจกรรม ตารางเรียน นัดหมาย event");
  const canPrepare = canDraft || permitted.length > 0;
  const personal = d.workDrafts.filter((r) => !filter || filter.includes(r.id));
  const total = d.assistantDrafts.length + d.workDrafts.length;
  const draftMenu = canPrepare && (
    <Menu
      onClose={() => filterMenu("")}
      position="bottom-start"
      shadow="sm"
      width={252}
    >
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
        {permitted.length > 5 && (
          <Menu.Search
            placeholder="ค้นหางานที่ให้ร่าง"
            aria-label="ค้นหางานที่ให้ร่าง"
            value={search}
            onChange={(e) => filterMenu(e.currentTarget.value)}
          />
        )}
        <div
          style={{
            maxHeight: "min(38dvh, 288px)",
            overflowY: "auto",
          }}
        >
          {!showEvent && !showRoll && !shown.length && (
            <Menu.Label>ไม่พบงานนี้ในสิทธิ์ของคุณ</Menu.Label>
          )}
          {showEvent && (
            <Menu.Item onClick={() => prepare({ kind: "event" })}>
              ร่างกิจกรรม
            </Menu.Item>
          )}
          {showRoll && (
            <Menu.Item onClick={() => prepare({ kind: "attendance" })}>
              ร่างรอบเช็กชื่อ
            </Menu.Item>
          )}
          {shown.map((k) => (
            <Menu.Item
              key={k}
              onClick={() =>
                void run(
                  "ask_workspace",
                  "กำลังเตรียมร่าง…",
                  "ร่าง " + workForms[k].title,
                )
              }
            >
              {workForms[k].title}
            </Menu.Item>
          ))}
        </div>
      </Menu.Dropdown>
    </Menu>
  );
  const composer = (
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
          rows={proposal || plan || list ? 1 : 2}
          readOnly={!tools.length || busy}
          value={question}
          maxLength={400}
          onChange={(e) => ask(e.target.value)}
          aria-label="ถามผู้ช่วย"
          placeholder={
            !tools.length
              ? pending || error || "ยังไม่มีคำสั่งที่ใช้ได้"
              : proposal || plan || list
                ? "พิมพ์ “เผยแพร่” เพื่อตรวจร่าง…"
                : room
                  ? "ถามเรื่องงาน หรือเลือกสรุปแชตด้านบน…"
                  : canPrepare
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
        {!proposal && !plan && models?.length ? (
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
          disabled={busy || !question.trim() || !!pending || !tools.length}
        >
          <ArrowUp size={17} />
        </MantineActionIcon>
      </div>
      <small>
        {!proposal && !plan && model
          ? "ส่งคำถามและยอดรวมผ่าน OpenRouter กรุณาเว้นข้อมูลส่วนบุคคล"
          : "ทำร่างตามสิทธิ์ของคุณ · ต้องกดปุ่มยืนยันก่อนมีผลจริง"}
      </small>
    </form>
  );
  if (proposal || list || plan)
    return (
      <div className="helper-layout">
        <div className="helper-scroll" ref={scroll}>
          <div className="helper-content">
            {error && (
              <Text c="red" size="sm" role="alert">
                {error}
              </Text>
            )}
            {pending && (
              <Text role="status" size="sm">
                {pending}
              </Text>
            )}
            {plan ? (
              <WorkEditor
                key={plan.kind}
                plan={plan}
                change={setPlan}
                back={() => {
                  setPlan(undefined);
                  ask("");
                  fail("");
                }}
                done={(message) => {
                  setPlan(undefined);
                  review(false);
                  fail("");
                  ask("");
                  const view = workForms[plan.kind].view;
                  update({
                    title: "ยืนยันรายการแล้ว",
                    summary: message,
                    items: [
                      {
                        view,
                        label: "เปิด" + links[view][0],
                        detail: workForms[plan.kind].title,
                      },
                    ],
                  });
                }}
              />
            ) : proposal ? (
              <ProposalEditor
                key={proposal.id ?? proposal.kind}
                publishing={publishing}
                source={source}
                proposal={proposal}
                back={() => {
                  prepare(undefined);
                  ask("");
                  fail("");
                  publishReview(false);
                  showSource("");
                }}
                done={(id) => {
                  showSource("");
                  fail("");
                  publishReview(false);
                  highlight(id);
                  prepare(undefined);
                  review(true);
                  ask("");
                }}
              />
            ) : (
              <DraftList
                focus={focus}
                selected={filter}
                count={personal.length}
                work={<WorkList rows={personal} open={openSaved} />}
                back={() => {
                  review(false);
                  filterDrafts(undefined);
                  highlight(undefined);
                }}
                open={prepare}
                close={close}
              />
            )}
          </div>
        </div>
        {composer}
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
                <Suspense fallback={<p role="status">กำลังเปิดผลลัพธ์…</p>}>
                  <AssistantResponse
                    answer={answer}
                    model={answer.model ? modelLabels[answer.model] : undefined}
                    close={close}
                  />
                </Suspense>
                <Group mt="md" gap="xs">
                  {draftMenu}
                  <MantineButton
                    size="xs"
                    variant="default"
                    onClick={() => {
                      update(undefined);
                      fail("");
                    }}
                  >
                    ถามเรื่องอื่น
                  </MantineButton>
                </Group>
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
                {draftMenu}
                {!!total && (
                  <MantineButton
                    size="xs"
                    variant="light"
                    onClick={() => {
                      filterDrafts(undefined);
                      review(true);
                    }}
                  >
                    ร่างรอตรวจ ({total})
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
              {canPrepare && !room && (
                <Text mt="lg" size="sm" c="dimmed">
                  ลองพิมพ์ “
                  {canPlan(d.context, "course.update") &&
                  d.cohort.state === "planning"
                    ? "สร้างหลักสูตร C2T รุ่นที่ " + d.cohort.number
                    : canDraft
                      ? "สร้างกิจกรรม Executive Dinner พรุ่งนี้ 18:00–20:00 ที่ห้องบอลรูม"
                      : "ร่าง " + workForms[permitted[0]!].title}
                  ” แล้วพิมพ์ “เผยแพร่” เพื่อดูปุ่มยืนยัน
                </Text>
              )}
            </>
          )}
        </div>
      </div>
      {composer}
    </div>
  );
}
