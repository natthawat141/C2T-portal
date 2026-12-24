import {
  canPlan,
  draftOptions,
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
  Textarea,
} from "@mantine/core";

import { ChevronDown, ArrowUp } from "lucide-react";
import { DraftList, ProposalEditor, type Proposal } from "./AssistantDrafts";
import { HistoryPanel, Transcript, Question } from "./AssistantHistory";
import type {
  AssistantResult,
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
  const latest = useRef<HTMLDivElement>(null);
  const composerInput = useRef<HTMLTextAreaElement>(null);
  const [plan, setPlan] = useState<ActivePlan>();
  const [search, filterMenu] = useState("");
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
    const box = scroll.current,
      target = latest.current;
    if (!box || !target || history) return;
    const position = () => {
      box.scrollTop = target.offsetTop - 14;
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(target);
    return () => observer.disconnect();
  }, [
    answer,
    error,
    list,
    proposal,
    plan?.kind,
    plan?.review,
    filter,
    last,
    history,
  ]);
  function freshChat(next: AssistantTurn[] = []) {
    transcribe(next);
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
  ) {
    const kind = plan?.kind || proposal?.kind;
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
      if (apply) {
        ask("");
        apply();
      } else {
        fail(turn.answer.summary);
        if (step === "chat" || step === "help") ask("");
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
  async function run(name: string, title: string, prompt = question.trim()) {
    if (pending || !tools.some((t) => t.name === name)) return;
    if (busy) return;
    if (plan || proposal) {
      if (/ทำอะไรได้|ทำได้บ้าง|ทำยังไงต่อ|ช่วยอะไรได้|what can you do/i.test(prompt))
        return follow("help", prompt);
      const chat = /แช็?[ตท]|chat|ตอบแทน|พิมพ์|ส่งข้อความ|reply|ทักหา/i.test(prompt);
      if (chat) return follow("chat", prompt);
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
          return follow("wrongCohort", prompt);
        }
        return follow("review", prompt, () => {
          if (plan) setPlan({ ...plan, review: true });
          else publishReview(true);
        });
      }
      if (proposal) return follow("proposal", prompt);
    }
    if (plan) {
      if (
        /^(?:ช่วย)?(?:แก้ไข|แก้ร่าง|แก้|ปรับร่าง|edit)(?:ให้หน่อย|ได้ไหม)?$/i.test(prompt)
      ) {
        return follow("edit", prompt, () =>
          setPlan({ ...plan, review: false }),
        );
      }
      const values = revisePlan(plan, prompt);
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
            ? { question: prompt, model: model || undefined }
            : {},
        thread,
      );
      transcribe((prev) => [...prev, turn]);
      const result = turn.answer;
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
  const reads = sorted.filter((t) => t.name !== "my_scope");
  const pageTool = reads.find((t) => t.name === contextTool);
  const chatTool = pageTool?.name === "chat_summary" ? pageTool : undefined;
  const newThread =
    !turns.length &&
    !error &&
    !pending &&
    !plan &&
    !proposal &&
    !list &&
    !answer &&
    !!tools.length;
  const {
    event: canEvent,
    attendance: canRoll,
    plans,
  } = draftOptions(d.context, d.cohort.state);
  const permitted = plans.sort(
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
  const showEvent = canEvent && matches("ร่างกิจกรรม ตารางเรียน นัดหมาย event");
  const canPrepare = canEvent || canRoll || permitted.length > 0;
  const personal = d.workDrafts.filter((r) => !filter || filter.includes(r.id));
  const total = d.assistantDrafts.length + d.workDrafts.length;
  const startDraft = (prompt: string) =>
    void run("ask_workspace", "กำลังเตรียมร่าง…", prompt);
  const draftMenu = canPrepare && (
    <Menu
      onClose={() => filterMenu("")}
      position="bottom-start"
      shadow="sm"
      width={252}
    >
      <Menu.Target>
        <MantineButton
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
  const shortcuts = (
    <Group gap="xs" justify="center" className="ask-tools">
      {pageTool && (
        <MantineButton
          variant="default"
          onClick={() => void run(pageTool.name, pageTool.title)}
        >
          {pageTool.title}
        </MantineButton>
      )}
      {draftMenu}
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
  const guide = answer?.topic === "my_scope" || answer?.clarify;
  const suggested = answer?.suggestDraft;
  const suggestedTitle =
    suggested && permitted.includes(suggested)
      ? workForms[suggested].title
      : undefined;
  const onlyRead = reads.length === 1 ? reads[0] : undefined;
  const otherDrafts =
    canEvent || canRoll || permitted.some((kind) => kind !== suggested);
  const composer = (
    <form
      className="helper-ask"
      onSubmit={(e) => {
        e.preventDefault();
        if (question.trim()) void run("ask_workspace", "กำลังตรวจข้อมูล…");
      }}
    >
      <div className="ask-input">
        <Textarea
          ref={composerInput}
          variant="unstyled"
          className="helper-prompt"
          data-autofocus
          autosize
          minRows={newThread ? 2 : 1}
          maxRows={4}
          readOnly={!tools.length || busy || !!pending}
          value={question}
          maxLength={400}
          onChange={(e) => ask(e.target.value)}
          aria-label="ถามผู้ช่วย"
          placeholder={
            !tools.length
              ? pending || error || "ยังไม่มีคำสั่งที่ใช้ได้"
              : plan
                ? "ระบุสิ่งที่อยากแก้ในร่าง…"
                : proposal
                  ? "พิมพ์ “เผยแพร่” เพื่อตรวจร่าง…"
                  : list
                    ? "ระบุชื่อร่างที่ต้องการตรวจ…"
                    : newThread
                      ? "ถามเรื่องงานหรือให้ช่วยร่าง…"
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
          type="submit"
          aria-label="ถาม"
          disabled={busy || !question.trim() || !!pending || !tools.length}
        >
          <ArrowUp size={17} />
        </MantineActionIcon>
      </div>
      {newThread && shortcuts}
      <small>
        {!proposal && !plan && model
          ? "ส่งคำถามและยอดรวมผ่าน OpenRouter กรุณาเว้นข้อมูลส่วนบุคคล"
          : "บันทึกประวัติอัตโนมัติและลบไม่ได้"}
      </small>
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
                      key={plan.kind}
                      thread={thread}
                      plan={plan}
                      change={setPlan}
                      back={() => {
                        setPlan(undefined);
                        ask("");
                        fail("");
                      }}
                      done={(message, turn) => {
                        if (turn) transcribe((prev) => [...prev, turn]);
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
              ) : answer ? (
                <section className="ask-answer" aria-live="polite">
                  <Suspense fallback={<p role="status">กำลังเปิดผลลัพธ์…</p>}>
                    <AssistantResponse
                      answer={answer}
                      model={
                        answer.model ? modelLabels[answer.model] : undefined
                      }
                      close={close}
                      draft={startDraft}
                    />
                  </Suspense>
                  {guide && (
                    <Group mt="md" gap="xs" className="ask-guide">
                      {suggestedTitle && (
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
                      )}
                      {onlyRead ? (
                        <MantineButton
                          variant="default"
                          onClick={() =>
                            void run(onlyRead.name, onlyRead.title)
                          }
                        >
                          {onlyRead.name === "active_deals"
                            ? "ดูข้อมูลดีล"
                            : onlyRead.title}
                        </MantineButton>
                      ) : (
                        reads.length > 0 && (
                          <Menu position="bottom-start" width={230}>
                            <Menu.Target>
                              <MantineButton
                                variant="default"
                                rightSection={<ChevronDown size={14} />}
                              >
                                ดูข้อมูล
                              </MantineButton>
                            </Menu.Target>
                            <Menu.Dropdown
                              mah="45dvh"
                              style={{ overflowY: "auto" }}
                            >
                              {reads.map((t) => (
                                <Menu.Item
                                  key={t.name}
                                  onClick={() => void run(t.name, t.title)}
                                >
                                  {t.title}
                                </Menu.Item>
                              ))}
                            </Menu.Dropdown>
                          </Menu>
                        )
                      )}
                      {otherDrafts && draftMenu}
                    </Group>
                  )}
                </section>
              ) : null}
            </div>
          </div>
        </div>
        {composer}
      </div>
    </>
  );
}
