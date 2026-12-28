import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  BookOpen,
  ChevronRight,
  CircleHelp,
  Check,
  LifeBuoy,
  MousePointerClick,
  RotateCcw,
  X,
  Play,
  FlaskConical,
} from "lucide-react";
import { Spotlight } from "./Spotlight";
import { visible } from "./visible";
import { useTourRecord, type Transport } from "./useTourRecord";
import "./tour.css";
export type { Transport, SummaryRow } from "./useTourRecord";
type Language = "th" | "en" | "zh";
export type Stop = {
  title: string;
  text: string;
  target: string;
  hit?: boolean;
  go?: () => void;
  fallback?: string;
};
export type Scene = {
  title: string;
  text: string;
  choices: [string, string];
  hint: string;
  field?: string;
  sample?: string;
};
export type Exercise = { name: string; steps: Scene[]; result: string };
type Run = {
  missed?: number;
  topic: string;
  steps: Stop[];
  step: number;
  name: string;
  practice?: Exercise;
};
type Props = {
  scope: string;
  auto?: boolean;
  transport?: Transport;
  lang?: Language;
  member?: boolean;
  disabled?: boolean;
  title: string;
  welcome: string;
  intro: Stop[];
  page: string;
  here: Stop[];
  practice?: Exercise;
  guide?: () => void;
  support?: () => void;
  contact?: string;
  extra?: ReactNode;
};
const dock = "[data-tour-dock]";
function useDock(selector: string) {
  const [element, set] = useState<HTMLElement>();
  useEffect(() => {
    const find = () => {
      const next = visible(selector);
      set((el) => (next === el ? el : next));
    };
    const observer = new MutationObserver(find);
    observer.observe(document.body, { subtree: true, childList: true });
    find();
    window.addEventListener("resize", find);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", find);
    };
  }, [selector]);
  return element;
}
export function Tour(props: Props) {
  return <Session key={props.scope} {...props} />;
}

function Session({
  scope,
  auto = true,
  transport,
  lang = "th",
  member,
  disabled,
  title,
  welcome,
  intro,
  page,
  here,
  practice,
  guide,
  support,
  contact,
  extra,
}: Props) {
  const tr = (th: string, en: string, zh: string) =>
    lang === "th" ? th : lang === "en" ? en : zh;
  const anchor = useDock(dock);
  const invitation = useDock("[data-tour-start]");
  const { records, ready, record, local } = useTourRecord(scope, transport);
  const [panel, show] = useState<"help" | "support" | "practice">();
  const [run, setRun] = useState<Run>();
  const [message, notify] = useState("");
  const [input, type] = useState("");
  const [quiet, hush] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const topic = "start-v1";
  const localId = "page-" + page;
  const opening = records[topic];
  const label = tr("วิธีใช้หน้านี้", "Help on this page", "本页帮助");
  const skip = tr("ข้าม", "Skip", "跳过");
  const close = tr("ปิด", "Close", "关闭");
  const start = tr("เริ่มทัวร์", "Start tour", "开始导览");
  const contactLabel = tr("ติดต่อทีมช่วยเหลือ", "Get help", "联系支持团队");
  const [asked] = useState(() => location.hash === "#tour");
  useEffect(() => {
    if (asked && location.hash === "#tour")
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
  }, [asked]);
  const invite =
    !!invitation &&
    ready &&
    !quiet &&
    (asked || (auto && !opening)) &&
    !run &&
    !panel &&
    !disabled &&
    !!anchor;
  function leave() {
    if (invite && !opening) record({ topic, state: "skipped", step: 0 });
    hush(true);
    show(undefined);
    setRun(undefined);
    notify("");
    type("");
  }
  function end() {
    leave();
    requestAnimationFrame(() =>
      trigger.current?.focus({ preventScroll: true }),
    );
  }
  function log(r: Run, state: "active" | "skipped" | "done" | "stuck") {
    record({ topic: r.topic, step: r.step, state });
  }
  function begin(
    id: string,
    name: string,
    list: Stop[],
    exercise?: Exercise,
    step = 0,
  ) {
    if (!list.length && !exercise) return;
    const next = { topic: id, name, step, steps: list, practice: exercise };
    if (id !== topic && !opening) record({ topic, step: 0, state: "skipped" });
    hush(true);
    setRun(next);
    show(exercise ? "practice" : undefined);
    notify("");
    type("");
    log(next, "active");
  }
  function advance(step: number, skipMissing = false) {
    if (!run) return;
    notify("");
    type("");
    const next = {
      ...run,
      step,
      missed:
        step <= (run.missed ?? -1)
          ? undefined
          : (run.missed ?? (skipMissing ? run.step : undefined)),
    };
    const finished = step >= (run.practice?.steps.length ?? run.steps.length);
    if (finished && next.missed !== undefined)
      log({ ...next, step: next.missed }, "skipped");
    else log(next, finished ? "done" : "active");
    setRun(next);
    if (finished) show("practice");
  }
  function pause() {
    if (run) log(run, "skipped");
    end();
  }
  const styles = "tutor-trigger" + (member ? " tutor-user" : "");
  const next = tr("ถัดไป", "Next", "下一步");
  const back = tr("ย้อนกลับ", "Back", "上一步");
  const finish = tr("เสร็จแล้ว", "Finish", "完成");
  const button = (text: string, act: () => void, icon?: ReactNode) => (
    <button type="button" className="tutor-option" onClick={act}>
      {icon}
      <span>{text}</span>
      <ChevronRight size={15} />
    </button>
  );
  const progress = run && (run.practice?.steps.length ?? run.steps.length);
  const step = run?.steps[run.step];
  const scene = run?.practice?.steps[run.step];
  const prev =
    run &&
    run.step > 0 &&
    !run.steps.slice(0, run.step).some((s) => s.hit || s.go);
  const messageClose = (
    <button
      type="button"
      className="tutor-icon"
      aria-label={close}
      onClick={run ? pause : end}
    >
      <X size={17} />
    </button>
  );
  const resumeIndex = opening
    ? intro.reduce(
        (last, s, i) =>
          i <= opening.step &&
          !!visible(s.target) &&
          (!s.hit ||
            i === opening.step ||
            s.target.includes("data-tour-nav") ||
            s.target.includes("เปิดเมนู"))
            ? i
            : last,
        -1,
      )
    : -1;
  const resumed =
    opening &&
    !opening.completed &&
    opening.step > 0 &&
    opening.step < intro.length &&
    resumeIndex >= 0;
  const localLabel = tr(
    "บันทึกบนเครื่องนี้เท่านั้น",
    "Saved on this device only",
    "仅保存在此设备",
  );
  const mode = tr("โหมดฝึก", "Practice", "模拟练习");
  const actualPage = here.length ? here : intro;
  const isNew = ready && !records[localId] && !!here.length;
  return (
    <>
      {anchor &&
        !disabled &&
        createPortal(
          <button
            type="button"
            className={styles}
            title={label}
            aria-label={label}
            aria-expanded={!!panel || invite}
            ref={trigger}
            onClick={() => {
              if (panel) {
                leave();
                return;
              }
              hush(true);
              show("help");
            }}
          >
            <CircleHelp size={19} />
            {isNew && <i />}
          </button>,
          anchor,
        )}
      {invite &&
        invitation &&
        createPortal(
          <div
            className={"tutor-welcome" + (member ? " tutor-member" : "")}
            role="region"
            aria-label={label}
          >
            <div>
              <strong>{title}</strong>
              <span>{welcome}</span>
            </div>
            <button
              type="button"
              className="tutor-start"
              onClick={() => begin(topic, title, intro)}
            >
              <Play size={14} />
              {start}
            </button>
            <button
              type="button"
              aria-label={skip}
              title={skip}
              onClick={leave}
            >
              <X size={16} />
            </button>
          </div>,
          invitation,
        )}
      {panel && !run && anchor && !disabled && (
        <Spotlight
          key="help"
          target=".tutor-trigger"
          label={label}
          member={member}
          onExit={end}
        >
          {() => (
            <>
              <div className="tutor-title">
                <strong>{panel === "support" ? contactLabel : title}</strong>
                {messageClose}
              </div>
              {panel === "support" ? (
                <>
                  <p>{contact}</p>
                  {button(back, () => show("help"))}
                </>
              ) : (
                <>
                  <p>{welcome}</p>
                  {button(
                    tr("สอนใช้หน้านี้", "Guide me here", "本页操作指引"),
                    () => begin(localId, label, actualPage),
                    <MousePointerClick size={17} />,
                  )}
                  {resumed &&
                    button(
                      tr("เรียนต่อขั้นที่ ", "Resume at step ", "继续第 ") +
                        (resumeIndex + 1),
                      () => begin(topic, title, intro, undefined, resumeIndex),
                      <Play size={17} />,
                    )}
                  {button(
                    opening
                      ? tr("เริ่มทัวร์ใหม่", "Restart tour", "重新导览")
                      : start,
                    () => begin(topic, title, intro),
                    <RotateCcw size={17} />,
                  )}
                  {practice &&
                    button(
                      mode + " · " + practice.name,
                      () =>
                        begin("practice-" + page, practice.name, [], practice),
                      <FlaskConical size={17} />,
                    )}
                  {guide &&
                    button(
                      tr("ค้นหาคู่มือ", "Search the guide", "搜索指南"),
                      () => {
                        leave();
                        guide();
                      },
                      <BookOpen size={17} />,
                    )}
                  {(contact || support) &&
                    button(
                      contactLabel,
                      () => {
                        if (support) {
                          leave();
                          support();
                        } else show("support");
                      },
                      <LifeBuoy size={17} />,
                    )}
                  {extra}
                  {local && <small>{localLabel}</small>}
                </>
              )}
            </>
          )}
        </Spotlight>
      )}
      {run && (
        <Spotlight
          key={run.topic + ":" + run.step}
          target={step?.target ?? ".tutor-trigger"}
          member={member}
          label={run.name}
          hit={step?.hit}
          onHit={() => advance(run.step + 1)}
          onExit={step || scene ? pause : end}
          onMiss={() => {
            if (step) log(run, "stuck");
          }}
        >
          {(missing) => (
            <>
              {step || scene ? (
                <>
                  <div className="tutor-title">
                    <span>
                      {scene ? mode : run.name} · {run.step + 1}/{progress}
                    </span>
                    {messageClose}
                  </div>
                  <strong className="tutor-heading">
                    {(step || scene)?.title}
                  </strong>
                </>
              ) : (
                <div className="tutor-title">
                  <strong>
                    {run.missed === undefined ? (
                      <>
                        <Check size={17} />{" "}
                        {tr("จบบทสอนแล้ว", "Tour complete", "导览完成")}
                      </>
                    ) : (
                      tr(
                        "มีขั้นที่ยังไม่ได้ลอง",
                        "Some steps were skipped",
                        "有步骤尚未练习",
                      )
                    )}
                  </strong>
                </div>
              )}
              {scene && (
                <>
                  <p>{scene.text}</p>
                  {scene.field && (
                    <label>
                      {scene.field}
                      <input
                        placeholder={scene.sample}
                        value={input}
                        onChange={(e) => type(e.target.value)}
                        maxLength={80}
                      />
                    </label>
                  )}
                  {scene.choices
                    .map((_, n) => {
                      const correct = (run.step + 1) % 2 === n;
                      return button(scene.choices[correct ? 0 : 1], () => {
                        if (!correct || (scene.field && !input.trim())) {
                          notify(
                            scene.field && !input.trim()
                              ? tr(
                                  "กรอกข้อมูลตัวอย่างก่อน",
                                  "Enter a sample value",
                                  "请先填写模拟数据",
                                )
                              : scene.hint,
                          );
                          log(run, "stuck");
                          return;
                        }
                        advance(run.step + 1);
                      });
                    })
                    .map((item, i) => (
                      <div key={i}>{item}</div>
                    ))}
                  <small role="status">
                    {message ||
                      tr(
                        "ข้อมูลฝึกเท่านั้น ไม่มีการส่งหรือบันทึกงานจริง",
                        "Practice data only. Nothing will be sent or saved to live records.",
                        "仅供练习，不发送或修改真实记录。",
                      )}
                  </small>
                </>
              )}
              {step && (
                <>
                  <p>{step.text}</p>
                  {missing && (
                    <small role="status">
                      {step.fallback ||
                        tr(
                          "จุดนี้ยังไม่พร้อมบนหน้าปัจจุบัน ข้ามขั้นนี้ได้",
                          "This control is unavailable here. You can skip this step.",
                          "此处暂不可用，可跳过本步。",
                        )}
                    </small>
                  )}
                  {step.hit && !missing && (
                    <small>
                      <MousePointerClick size={14} />
                      {tr(
                        "กดจุดที่ไฮไลต์เพื่อไปต่อ",
                        "Select the highlighted control to continue",
                        "点击高亮区域继续",
                      )}
                    </small>
                  )}
                </>
              )}
              {!scene && !step && (
                <>
                  <p>
                    {run.practice?.result ||
                      tr(
                        "เปิดปุ่ม ? ได้ทุกเมื่อเพื่อฝึกซ้ำหรือดูวิธีใช้หน้านี้",
                        "Open ? any time to practise or review this page.",
                        "随时点按 ? 重新练习或查看本页说明。",
                      )}
                  </p>
                  {local && <small>{localLabel}</small>}
                </>
              )}
              <div className="tutor-actions">
                {step || scene ? (
                  <>
                    <button type="button" onClick={pause}>
                      {skip}
                    </button>
                    {prev && (
                      <button
                        type="button"
                        onClick={() => advance(run.step - 1)}
                      >
                        {back}
                      </button>
                    )}
                    {step && (!step.hit || missing) && (
                      <button
                        type="button"
                        className="tutor-main"
                        onClick={() => {
                          if (!missing) step.go?.();
                          advance(run.step + 1, missing);
                        }}
                      >
                        {missing
                          ? tr("ข้ามขั้นนี้", "Skip step", "跳过本步")
                          : run.step + 1 === progress
                            ? finish
                            : next}
                        <ChevronRight size={15} />
                      </button>
                    )}
                  </>
                ) : (
                  <button type="button" className="tutor-main" onClick={end}>
                    {tr("เข้าใจแล้ว", "Got it", "知道了")}
                  </button>
                )}
              </div>
            </>
          )}
        </Spotlight>
      )}
    </>
  );
}
