import { requestsReview } from "@c2t/types/office-language";
import {
  canPlan,
  draftOptions,
  workForms,
  type SavedWork,
} from "@c2t/types/office-plans";
import { revisePlan } from "../lib/planFields";
import { WorkEditor, WorkList, type ActivePlan } from "./AssistantWork";
import { Preparations, type Candidate } from "./AssistantPreparations";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { lazy, Suspense, useState, useEffect, useRef } from "react";
import {
  Group,
  Popover,
  Text,
  Button as MantineButton,
  ActionIcon as MantineActionIcon,
  Textarea,
} from "@mantine/core";

import { ArrowUp, Info } from "lucide-react";
import { DraftList, ProposalEditor, type Proposal } from "./AssistantDrafts";
import { HistoryPanel, Transcript, Question } from "./AssistantHistory";
import type {
  AssistantResult,
  AssistantPreparation,
  AssistantStep,
  AssistantTurn,
} from "@c2t/types/office";
import { useOffice } from "../lib/context";
import { links } from "../lib/navigation";
import { api } from "../services/http";

// The SDK's development inspector would overlay staff controls in local review.
if (import.meta.env.DEV)
  Reflect.set(globalThis, Symbol.for("openui.devtools.autoMount"), true);
const AssistantResponse = lazy(() => import("./AssistantResult"));
const kindOf = (r: Candidate) =>
  r.content.plan?.kind ?? r.content.proposal!.kind;
function addCandidates(
  previous: Candidate[],
  next: AssistantPreparation[],
  seq: number,
  prompt: string,
) {
  const batch = next.map((content, i) => ({ key: seq + "-" + i, content }));
  if (!previous.length) return batch;
  const update = /(ปรับ|แก้|เปลี่ยน|แทน|เมื่อกี้|จากเดิม|revise|change|replace)/i.test(
    prompt,
  );
  if (!update) return [...batch, ...previous];
  // Replace only unambiguous, untouched proposals. Reviewed or edited data
  // must not silently change when the model suggests another version.
  const keep = previous.filter(
    (r) =>
      r.done ||
      r.edited ||
      previous.filter((x) => kindOf(x) === kindOf(r) && !x.done).length !== 1 ||
      !batch.some((x) => kindOf(x) === kindOf(r)),
  );
  return [...batch, ...keep];
}

const modelLabels: Record<string, string> = {
  "anthropic/claude-haiku-5.5": "Claude Haiku 5.5",
  "openai/gpt-6-luna": "GPT-6 Luna",
  "google/gemini-helium": "Gemini Helium",
};

export default function Workspace({
  close,
  history,
  closeHistory,
}: {
  close: () => void;
  history: boolean;
  closeHistory: () => void;
}) {
  const [turns, transcribe] = useState<AssistantTurn[]>([]);
  const last = turns.at(-1);
  const thread = last?.thread;
  const [actions, mountActions] = useState<HTMLDivElement | null>(null);
  const editEvent = useRef<
    ((prompt: string) => (() => void) | undefined) | null
  >(null);
  const latest = useRef<HTMLDivElement>(null);
  const composerInput = useRef<HTMLTextAreaElement>(null);
  const [plan, setPlan] = useState<ActivePlan>();
  const [batch, setBatch] = useState<Candidate[]>([]);
  const [candidate, setCandidate] = useState<string>();
  const finishCandidate = (message?: string) => {
    if (candidate && message)
      setBatch((rows) =>
        rows.map((r) => (r.key === candidate ? { ...r, done: message } : r)),
      );
    setCandidate(undefined);
  };
  const [filter, filterDrafts] = useState<string[]>();
  const [publishing, publishReview] = useState(false);
  const [proposal, prepare] = useState<Proposal>();
  const [list, review] = useState(false);
  const [source, showSource] = useState("");
  const [focus, highlight] = useState<string>();
  const { d, q, busy } = useOffice();
  const [tools, setTools] = useState<
    Awaited<ReturnType<typeof api.assistantTools>>
  >([]);
  // Keep even an ambiguous prompt on the network page inside Workspace.
  const networkPage = q.view === "network";
  const models = networkPage
    ? undefined
    : tools.find((t) => t.name === "ask_workspace")?.models;
  const preference = "c2t.ask.model." + d.context.id + "." + d.context.grant;
  const [selected, select] = useState(() => sessionStorage.getItem(preference));
  const model =
    selected === ""
      ? ""
      : selected && models?.includes(selected)
        ? selected
        : (models?.[0] ?? "");
  const [question, ask] = useState("");
  const [sending, sendPrompt] = useState("");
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
    if (!tools.length || history) return;
    const frame = requestAnimationFrame(() =>
      composerInput.current?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [tools.length, history]);
  const planKind = plan?.kind;
  useEffect(() => {
    const box = scroll.current,
      target = latest.current;
    if (!box || !target || history) return;
    const position = () => {
      box.scrollTop = target.offsetTop - 14;
    };
    position();
    if (planKind || proposal) return;
    const observer = new ResizeObserver(position);
    observer.observe(target);
    return () => observer.disconnect();
  }, [
    answer,
    error,
    list,
    proposal,
    planKind,
    plan?.review,
    publishing,
    filter,
    last,
    history,
  ]);
  function freshChat(next: AssistantTurn[] = []) {
    transcribe(next);
    setCandidate(undefined);
    setBatch([]);
    update(undefined);
    fail("");
    ask("");
    review(false);
    highlight(undefined);
    filterDrafts(undefined);
    closeHistory();
    requestAnimationFrame(() => composerInput.current?.focus());
  }
  async function follow(
    step: AssistantStep,
    prompt: string,
    apply?: () => void,
    values = plan?.values,
    kind = plan?.kind || proposal?.kind,
  ) {
    if (!kind) return;
    wait("กำลังตรวจร่าง…");
    fail("");
    try {
      const turn = await api.assistantFollow(d.context, {
        thread,
        kind,
        step,
        prompt,
        ...((kind === "course.update" || kind === "course.create") &&
          values &&
          (step === "review" || step === "revise") && {
            course: {
              ...values,
              number: values.number || String(d.cohort.number),
            },
          }),
      });
      transcribe((prev) => [...prev, turn]);
      ask("");
      if (apply) {
        apply();
      } else {
        fail(turn.answer.summary);
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : "ยังไม่ได้บันทึกประวัติ ลองอีกครั้ง");
    } finally {
      wait("");
    }
  }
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
  function openCandidate(row: Candidate, reviewing = false) {
    const { proposal: p, plan: w } = row.content;
    const granted = draftOptions(d.context, d.cohort.state);
    if (row.done || (w ? !granted.plans.includes(w.kind) : !granted.event))
      return fail("โปรดตรวจสิทธิ์ก่อนเปิดร่างนี้");
    setCandidate(row.key);
    fail("");
    ask("");
    review(false);
    if (w)
      setPlan({
        ...(row.edited ?? w),
        review: reviewing,
        version: row.edited?.version ?? d.version,
      });
    else {
      prepare(p);
      publishReview(reviewing);
      showSource("");
    }
  }
  async function run(name: string, title: string, prompt = question.trim()) {
    if (pending || !tools.some((t) => t.name === name)) return;
    if (busy) return;
    if (
      !plan &&
      !proposal &&
      !list &&
      batch.length &&
      /^(?:ช่วย|ขอ|ตรวจร่าง|กด|กรุณา|\s)*(?:เผยแพร่|ยืนยัน|อนุมัติ|ตรวจร่าง|publish|approve)(?:เลย|ร่าง|แบบสำรวจ|ประกาศ|กิจกรรม|แบบสอบถาม|หน่อย|ครับ|ค่ะ|ใน Portal|\s)*$/i.test(
        prompt,
      )
    ) {
      const kind = /แบบสำรวจ|แบบสอบถาม/.test(prompt)
        ? "poll.save"
        : /กิจกรรม/.test(prompt)
          ? "event"
          : /ประกาศ/.test(prompt)
            ? "notice.send"
            : undefined;
      const possible = batch.filter(
        (r) => !r.done && (!kind || kindOf(r) === kind),
      );
      if (possible.length === 1) {
        const match = possible[0]!;
        return follow(
          "review",
          prompt,
          () => openCandidate(match, true),
          undefined,
          kindOf(match),
        );
      }
      if (possible.length > 1)
        return follow(
          "review",
          prompt,
          () => {
            update({
              title: "ตรวจร่างก่อนยืนยัน",
              summary: "เลือกตรวจทีละรายการได้เลยครับ",
              items: [],
            });
          },
          undefined,
          kindOf(possible[0]!),
        );
    }
    if (plan || proposal) {
      if (/ทำอะไรได้|ทำได้บ้าง|ทำยังไงต่อ|ช่วยอะไรได้|what can you do/i.test(prompt))
        return follow("help", prompt);
      const chat = /แช็?[ตท]|chat|ตอบแทน|พิมพ์|ส่งข้อความ|reply|ทักหา/i.test(prompt);
      if (chat) return follow("chat", prompt);
      if (requestsReview(prompt)) {
        const cohortNo = prompt.match(/รุ่น\s*(?:ที่)?\s*(\d+)/)?.[1];
        if (
          cohortNo &&
          Number(cohortNo) !== Number(plan?.values.number || d.cohort.number)
        ) {
          return follow("wrongCohort", prompt);
        }
        return follow("review", prompt, () => {
          if (plan) setPlan({ ...plan, review: true });
          else publishReview(true);
        });
      }
      if (
        proposal &&
        publishing &&
        /^(?:กลับไป)?(?:แก้ไข|แก้|ปรับ)(?:ร่าง)?$/.test(prompt)
      )
        return follow("edit", prompt, () => publishReview(false));
      if (proposal) {
        const apply = editEvent.current?.(prompt);
        if (apply)
          return follow("revise", prompt, () => {
            apply();
            publishReview(false);
          });
        return follow("proposal", prompt);
      }
    }
    if (plan) {
      if (
        /^(?:ช่วย)?(?:แก้ไข|แก้ร่าง|แก้|ปรับร่าง|edit)(?:ให้หน่อย|ได้ไหม)?$/i.test(prompt)
      ) {
        return follow("edit", prompt, () =>
          setPlan({ ...plan, review: false }),
        );
      }
      const values = revisePlan(plan, prompt, d);
      if (values) {
        return follow(
          "revise",
          prompt,
          () => setPlan({ ...plan, review: false, values }),
          values,
        );
      }
      if (!plan.saved || plan.values !== plan.saved.values) {
        return follow("unsaved", prompt);
      }
      setPlan(undefined);
    }
    const selectedChat =
      name === "ask_workspace" &&
      !!room &&
      !!chatTool &&
      /^(?:ช่วย|ขอ|ลอง|กรุณา|รบกวน|\s)*สรุป(?:ข้อความ|บทสนทนา|แช็?[ทต]|ห้อง)(?:ใน)?(?:ห้อง|นี้|ที่เปิดอยู่|ที่เลือก|ให้หน่อย|หน่อย|ครับ|ค่ะ|ที|\s)*[?？]?$/i.test(
        prompt,
      );
    const chat = name === "chat_summary" || selectedChat;
    const previousEvent =
      last?.answer.topic === "next_events" && last.answer.items.length === 1
        ? (last.answer.items[0]?.event ?? last.answer.items[0]?.id)
        : undefined;
    const screen =
      q.id && ["deals", "members", "tasks", "schedule"].includes(q.view)
        ? { view: q.view, id: q.id }
        : previousEvent && /ตอบรับ|ยังไม่ตอบ|ส่งไม่ถึง/.test(prompt)
          ? { view: "schedule", id: previousEvent }
          : undefined;
    sendPrompt(name === "ask_workspace" ? prompt : title);
    wait(name === "ask_workspace" ? title : "กำลังตรวจข้อมูล…");
    fail("");
    update(undefined);
    try {
      const turn = await api.assist(
        d.context,
        selectedChat ? "chat_summary" : name,
        chat
          ? { room: room?.id, ...(selectedChat && { question: prompt }) }
          : name === "ask_workspace"
            ? { question: prompt, model: model || undefined, screen }
            : {},
        thread,
      );
      transcribe((prev) => [...prev, turn]);
      const result = turn.answer;
      if (result.preparations?.length) {
        const ready = result.preparations;
        setBatch((rows) => addCandidates(rows, ready, turn.seq, prompt));
      }
      review(false);
      filterDrafts(undefined);
      highlight(undefined);
      if (result.notice && (result.plan || result.proposal)) {
        update({
          ...result,
          title: "ยังไม่ได้เตรียมร่าง",
          summary: "แก้ข้อความแล้วลองอีกครั้ง หรือเลือกค้นในระบบเท่านั้นเพื่อกรอกข้อมูลเอง",
        });
      } else if (result.plan && canPlan(d.context, result.plan.kind)) {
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
              : "",
        );
        prepare(result.proposal);
      } else update(result);
      if (
        name === "ask_workspace" &&
        !result.notice &&
        prompt === question.trim()
      )
        ask((current) => (current === question ? "" : current));
    } catch (e) {
      fail(e instanceof Error ? e.message : "กรุณาลองอีกครั้ง");
    } finally {
      wait("");
      sendPrompt("");
    }
  }
  const chatTool = room && tools.find((t) => t.name === "chat_summary");
  const currentRecord =
    q.view === "deals"
      ? d.deals.find((t) => t.id === q.id)?.topic
      : q.view === "members"
        ? d.people.find((t) => t.id === q.id)?.name
        : q.view === "schedule"
          ? d.meetings.find((t) => t.id === q.id)?.title
          : q.view === "tasks"
            ? d.tasks.find((t) => t.id === q.id)?.subject
            : undefined;
  const newThread =
    !turns.length &&
    !error &&
    !pending &&
    !plan &&
    !proposal &&
    !list &&
    !answer &&
    !!tools.length;
  const { plans: permitted } = draftOptions(d.context, d.cohort.state);
  const personal = d.workDrafts.filter((r) => !filter || filter.includes(r.id));
  const total = d.assistantDrafts.length + d.workDrafts.length;
  const startDraft = (prompt: string) =>
    void run("ask_workspace", "กำลังเตรียมร่าง…", prompt);
  const shortcuts = (
    <Group gap="xs" justify="center" className="ask-tools">
      {chatTool && (
        <MantineButton
          variant="default"
          onClick={() => void run(chatTool.name, chatTool.title)}
        >
          {chatTool.title}
        </MantineButton>
      )}
      {!!total && (
        <MantineButton
          variant="default"
          onClick={() => {
            filterDrafts(undefined);
            review(true);
          }}
        >
          ร่างรอตรวจ ({total})
        </MantineButton>
      )}
      <MantineButton
        variant="subtle"
        className="helper-option"
        onClick={() => void run("my_scope", "ทำอะไรได้บ้าง")}
      >
        ทำอะไรได้บ้าง
      </MantineButton>
    </Group>
  );
  const guide = answer?.topic === "my_scope";
  const suggested = answer?.suggestDraft;
  const suggestedTitle =
    suggested && permitted.includes(suggested)
      ? workForms[suggested].title
      : undefined;
  const composer = (
    <form
      className="helper-ask"
      onSubmit={(e) => {
        e.preventDefault();
        if (question.trim())
          void run(
            "ask_workspace",
            /ร่าง|เตรียม|สร้าง/.test(question)
              ? "กำลังเตรียมร่าง…"
              : model
                ? "กำลังคิด…"
                : "กำลังตรวจข้อมูล…",
          );
      }}
    >
      <div className="ask-input">
        <Textarea
          ref={composerInput}
          variant="unstyled"
          className="helper-prompt"
          data-autofocus
          autosize
          minRows={1}
          maxRows={4}
          readOnly={!tools.length || busy || !!pending}
          value={question}
          maxLength={2000}
          onChange={(e) => ask(e.target.value)}
          aria-label="ถามผู้ช่วย"
          placeholder={
            !tools.length
              ? pending || error || "ยังไม่มีคำสั่งที่ใช้ได้"
              : plan
                ? plan.review
                  ? "อยากแก้ข้อมูลส่วนไหน…"
                  : "แก้ข้อมูล หรือพิมพ์ “บันทึกเลย”…"
                : proposal
                  ? publishing
                    ? "ขอแก้ชื่อ เวลา หรือสถานที่…"
                    : "ขอแก้รายละเอียด หรือพิมพ์ “ตรวจร่าง”…"
                  : list
                    ? "ระบุชื่อร่างที่ต้องการตรวจ…"
                    : newThread
                      ? networkPage
                        ? "ค้นชื่อ บริษัท หรือเรื่องที่ช่วยได้…"
                        : "ถามเรื่องงานหรือให้ช่วยร่าง…"
                      : "ถามต่อได้เลย…"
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
          <Group wrap="nowrap" gap={2} className="helper-model">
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
            {model && (
              <Popover width={248} position="top" zIndex={1200} withArrow>
                <Popover.Target>
                  <MantineActionIcon
                    variant="subtle"
                    type="button"
                    size={32}
                    aria-label="ข้อมูลที่อาจส่งให้ OpenRouter"
                  >
                    <Info size={17} />
                  </MantineActionIcon>
                </Popover.Target>
                <Popover.Dropdown>
                  <Text size="sm">
                    OpenRouter อาจได้รับคำถาม ประวัติที่ผ่านการกรอง และยอดรวม เลือก
                    “ค้นในระบบเท่านั้น” เมื่อต้องใช้ข้อมูลติดต่อหรือบันทึกภายใน
                  </Text>
                </Popover.Dropdown>
              </Popover>
            )}
          </Group>
        ) : null}
        <MantineActionIcon
          variant="filled"
          size={36}
          type="submit"
          aria-label="ถาม"
          disabled={busy || !question.trim() || !!pending || !tools.length}
        >
          <ArrowUp size={17} />
        </MantineActionIcon>
      </div>
    </form>
  );
  const editing = !!(proposal || plan || list);
  const active = editing || !!answer;
  const current = active && last;
  return (
    <>
      {history && (
        <HistoryPanel
          key={d.version}
          resume={
            editing || pending || busy || question ? undefined : freshChat
          }
          close={closeHistory}
        />
      )}
      <div
        className="helper-layout"
        data-welcome={newThread || undefined}
        hidden={history}
      >
        <div className="helper-scope">
          <strong>
            {d.context.title} · รุ่น {d.cohort.number}
          </strong>
          {!editing && turns.length > 0 ? (
            <MantineButton
              size="compact-sm"
              variant="subtle"
              disabled={!!pending || busy}
              onClick={() => freshChat()}
            >
              แชตใหม่
            </MantineButton>
          ) : (
            <div>
              {links[q.view][0]}
              {room && " · " + room.name}
            </div>
          )}
        </div>
        {newThread && (
          <div className="ask-intro">
            <h3>ให้ช่วยเรื่องไหนครับ</h3>
            {currentRecord && (
              <Text size="sm" c="dimmed">
                กำลังดู {currentRecord}
              </Text>
            )}
            {shortcuts}
            {chatTool && (
              <Text size="sm" c="dimmed">
                สรุปห้องนี้ได้โดยไม่ตอบแทนคุณ
                {d.context.role === "X" ? " · บันทึกการเปิดอ่าน" : ""}
              </Text>
            )}
          </div>
        )}
        <div className="helper-scroll" ref={scroll} hidden={newThread}>
          <div className="helper-content">
            <Transcript turns={current ? turns.slice(0, -1) : turns} />
            <div ref={latest} className="ask-current">
              {sending ? (
                <Question prompt={sending} />
              ) : (
                current && <Question prompt={current.prompt} />
              )}
              {pending && (
                <p role="status" className="ask-pending">
                  {pending}
                </p>
              )}
              {error && (
                <div
                  className={
                    last?.answer.title && error === last.answer.summary
                      ? "ask-message"
                      : "ask-error"
                  }
                  role="alert"
                >
                  {error}{" "}
                  {!tools.length && (
                    <MantineButton
                      size="xs"
                      variant="light"
                      onClick={() => {
                        fail("");
                        wait("กำลังตรวจสิทธิ์…");
                        retry((n) => n + 1);
                      }}
                    >
                      ลองใหม่
                    </MantineButton>
                  )}
                </div>
              )}
              {editing ? (
                <div inert={!!pending} className="ask-work">
                  {plan ? (
                    <WorkEditor
                      actions={actions}
                      key={plan.kind}
                      thread={thread}
                      plan={plan}
                      change={(next) => {
                        setPlan(next);
                        if (candidate)
                          setBatch((rows) =>
                            rows.map((r) =>
                              r.key === candidate ? { ...r, edited: next } : r,
                            ),
                          );
                      }}
                      back={() => {
                        finishCandidate();
                        setPlan(undefined);
                        ask("");
                        fail("");
                      }}
                      done={(message, turn) => {
                        finishCandidate("ยืนยันแล้ว");
                        if (turn) transcribe((prev) => [...prev, turn]);
                        setPlan(undefined);
                        review(false);
                        fail("");
                        ask("");
                        const view = workForms[plan.kind].view;
                        const deal = d.deals.find(
                          (r) => r.id === plan.values.deal,
                        );
                        update({
                          title: "ยืนยันรายการแล้ว",
                          summary: message,
                          items: [
                            {
                              view,
                              id: deal?.id,
                              label: deal?.topic ?? "เปิด" + links[view][0],
                              detail: deal?.name ?? workForms[plan.kind].title,
                            },
                          ],
                        });
                      }}
                    />
                  ) : proposal ? (
                    <ProposalEditor
                      key={candidate ?? proposal.id ?? proposal.kind}
                      actions={actions}
                      editEvent={editEvent}
                      preparationKey={candidate}
                      publishing={publishing}
                      edit={() => publishReview(false)}
                      source={source}
                      proposal={proposal}
                      back={() => {
                        finishCandidate();
                        prepare(undefined);
                        ask("");
                        fail("");
                        publishReview(false);
                        showSource("");
                      }}
                      done={(id) => {
                        finishCandidate("บันทึกร่างแล้ว รอตรวจผู้รับ");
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
              ) : answer ? (
                <section className="ask-answer" aria-live="polite">
                  <Suspense fallback={<p role="status">กำลังเปิดผลลัพธ์…</p>}>
                    <AssistantResponse
                      answer={answer}
                      model={
                        answer.model ? modelLabels[answer.model] : undefined
                      }
                      close={close}
                    />
                  </Suspense>
                  {guide && suggestedTitle && (
                    <Group mt="md" gap="xs" className="ask-guide">
                      <MantineButton
                        onClick={() => startDraft("ร่าง " + suggestedTitle)}
                      >
                        {suggested === "deal.work"
                          ? "ร่างผลดีล"
                          : suggested === "member.note"
                            ? "ร่างบันทึก CRM"
                            : suggested === "member.review"
                              ? "เตรียมรายชื่อรอตรวจ"
                              : suggestedTitle}
                      </MantineButton>
                    </Group>
                  )}
                </section>
              ) : null}
              {!editing && !pending && batch.length > 0 && (
                <Preparations rows={batch} open={openCandidate} />
              )}
            </div>
          </div>
        </div>
        <div ref={mountActions} className="ask-buttons" inert={!!pending} />
        {composer}
      </div>
    </>
  );
}
