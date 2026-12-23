import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import "./guide.css";

type Language = "th" | "en" | "zh";
export type Lesson = {
  id: string;
  group: string;
  title: string;
  terms?: string;
  current?: boolean;
  steps: string[];
  outcome: string;
  // Exercise choices are local. Only the separate destination button can navigate.
  exercise: [
    question: string,
    correct: string,
    distractor: string,
    hint: string,
  ];
  action: string;
  open: () => void;
};
type Props = {
  language?: Language;
  scope: string;
  exit?: ReactNode;
  context: string;
  lessons: Lesson[];
};
const words = {
  th: {
    title: "คู่มือการใช้งาน",
    search: "ค้นหาวิธีใช้งาน",
    back: "ทุกบท",
    here: "แนะนำสำหรับหน้านี้",
    check: "ตรวจผล",
    practice: "ลองตอบ",
    right: "ถูกต้อง",
    retry: "ลองอีกครั้ง",
    next: "บทถัดไป",
    empty: "ไม่พบหัวข้อที่ค้นหา",
    clear: "ล้างการค้นหา",
    completed: "เรียนแล้ว",
    dismiss: "ปิดคู่มือ",
    safe: "ฝึกตอบได้โดยไม่มีผลต่อข้อมูลจริง",
    none: "ยังไม่มีบทเรียนสำหรับหน้านี้",
  },
  en: {
    title: "User guide",
    search: "Search the guide",
    back: "All lessons",
    here: "For this page",
    check: "What to check",
    practice: "Quick practice",
    right: "Correct",
    retry: "Try again",
    next: "Next lesson",
    empty: "No matching lessons",
    clear: "Clear search",
    completed: "Completed",
    dismiss: "Close guide",
    safe: "Practice answers do not affect your records.",
    none: "No lessons available on this page.",
  },
  zh: {
    title: "使用指南",
    search: "搜索使用方法",
    back: "全部课程",
    here: "当前页面推荐",
    check: "查看结果",
    practice: "练习一下",
    right: "回答正确",
    retry: "请再试一次",
    next: "下一课",
    empty: "没有找到相关内容",
    clear: "清除搜索",
    completed: "已完成",
    dismiss: "关闭指南",
    safe: "练习不会更改任何实际数据。",
    none: "此页面暂无相关课程。",
  },
};
function readProgress(key: string): string[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) || "[]");
    return Array.isArray(value)
      ? value.filter((x) => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}
export function Guide(props: Props) {
  return <Contents key={props.scope} {...props} />;
}
function Contents({ language = "th", context, lessons, scope, exit }: Props) {
  const {
    title,
    search,
    back,
    here,
    check,
    practice,
    right,
    retry,
    next,
    empty,
    clear,
    completed,
    safe,
    none,
  } = words[language];
  const key = "c2t.guide.v1." + scope;
  const [done, save] = useState(() => readProgress(key));
  const [query, change] = useState("");
  const [id, select] = useState("");
  const [answer, choose] = useState<number>();
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const previous = useRef("");
  const lesson = lessons.find((l) => l.id === id);
  const current = lesson?.id || "";
  const terms = query.toLowerCase().trim().split(/\s+/);
  const results = lessons
    .filter((l) => {
      const text = [l.title, l.group, l.terms, l.action, ...l.steps, l.outcome]
        .join(" ")
        .toLowerCase();
      return terms.every((word) => text.includes(word));
    })
    .sort((a, b) => Number(!!b.current) - Number(!!a.current));
  const groupName = (l: Lesson) =>
    l.current && !query.trim() ? here : l.group;
  const groups = Array.from(new Set(results.map(groupName))).map((name) => ({
    name,
    items: results.filter((l) => groupName(l) === name),
  }));
  const ordered = groups.flatMap((g) => g.items);
  const following =
    lesson && ordered.includes(lesson)
      ? ordered[ordered.indexOf(lesson) + 1]
      : undefined;
  const completedCount = lessons.filter((l) => done.includes(l.id)).length;
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (current) {
      heading.current?.focus({ preventScroll: true });
      panel.current?.scrollTo(0, 0);
    } else if (previous.current) {
      const items =
        panel.current?.querySelectorAll<HTMLButtonElement>("[data-lesson]");
      const button = Array.from(items ?? []).find(
        (b) => b.dataset.lesson === previous.current,
      );
      (button ?? field.current)?.focus();
    }
    previous.current = current;
  }, [current]);
  useLayoutEffect(() => {
    if (answer !== undefined && panel.current)
      panel.current.scrollTop = panel.current.scrollHeight;
  }, [answer]);
  function openTopic(topic: string) {
    choose(undefined);
    select(topic);
  }
  function respond(l: Lesson, index: number) {
    choose(index);
    if (index !== 0 || done.includes(l.id)) return;
    const updated = [...done, l.id];
    save(updated);
    try {
      sessionStorage.setItem(key, JSON.stringify(updated));
    } catch {
      /* Reading remains available without storage. */
    }
  }
  return (
    <div className="c2t-guide" lang={language}>
      <div className="cg-top">
        {!lesson && exit}
        {lesson ? (
          <button
            type="button"
            className="cg-return"
            onClick={() => openTopic("")}
          >
            <ArrowLeft size={18} />
            {back}
          </button>
        ) : (
          <h2>{title}</h2>
        )}
        <span className="cg-progress" aria-live="polite">
          {completed} {completedCount}/{lessons.length}
        </span>
      </div>
      {!lesson && (
        <div className="cg-find">
          <p>{context}</p>
          <label>
            <Search size={18} aria-hidden />
            <input
              ref={field}
              type="text"
              inputMode="search"
              value={query}
              aria-label={search}
              placeholder={search}
              onChange={(e) => change(e.target.value)}
            />
            {query && (
              <button
                type="button"
                aria-label={clear}
                onClick={() => {
                  change("");
                  field.current?.focus();
                }}
              >
                <X size={18} />
              </button>
            )}
          </label>
        </div>
      )}
      <div className="cg-body" ref={panel}>
        {!lesson ? (
          <>
            {!results.length && (
              <div className="cg-empty" role="status">
                {lessons.length ? empty : none}
                {!!query && (
                  <button
                    type="button"
                    onClick={() => {
                      change("");
                      field.current?.focus();
                    }}
                  >
                    {clear}
                  </button>
                )}
              </div>
            )}
            {groups.map(({ name, items }) => (
              <section key={name}>
                <h3>{name}</h3>
                {items.map((l) => (
                  <button
                    type="button"
                    key={l.id}
                    data-lesson={l.id}
                    className="cg-row"
                    onClick={() => openTopic(l.id)}
                  >
                    <span>{l.title}</span>
                    {done.includes(l.id) && (
                      <CircleCheck
                        className="cg-done"
                        size={17}
                        aria-label={completed}
                      />
                    )}
                    <ChevronRight size={17} aria-hidden />
                  </button>
                ))}
              </section>
            ))}
          </>
        ) : (
          <article key={lesson.id}>
            <h2 ref={heading} tabIndex={-1}>
              {lesson.title}
            </h2>
            <ol>
              {lesson.steps.map((step, i) => (
                <li key={i}>
                  <span aria-hidden>{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
            <div className="cg-result">
              <strong>{check}</strong> {lesson.outcome}
            </div>
            <section className="cg-practice">
              <h3>{practice}</h3>
              <p>{safe}</p>
              <strong>{lesson.exercise[0]}</strong>
              <div role="group" aria-label={lesson.exercise[0]}>
                {(lessons.indexOf(lesson) % 2 ? [1, 0] : [0, 1]).map((i) => (
                  <button
                    type="button"
                    key={i}
                    aria-pressed={i === answer}
                    className={
                      i === answer ? (i ? "cg-wrong" : "cg-right") : ""
                    }
                    onClick={() => respond(lesson, i)}
                  >
                    {lesson.exercise[1 + i]}
                    {i === answer &&
                      (i ? <X size={17} /> : <Check size={17} />)}
                  </button>
                ))}
              </div>
              <div role="status">
                {answer === 0 ? (
                  <span className="cg-done">{right}</span>
                ) : answer === 1 ? (
                  <span>
                    {retry} · {lesson.exercise[3]}
                  </span>
                ) : null}
              </div>
            </section>
            {answer === 0 && following && (
              <button
                type="button"
                className="cg-next"
                onClick={() => openTopic(following.id)}
              >
                {next} · {following.title}
                <ChevronRight size={17} />
              </button>
            )}
          </article>
        )}
      </div>
      {lesson && (
        <div className="cg-footer">
          <button type="button" className="cg-open" onClick={lesson.open}>
            {lesson.action}
            <ArrowRight size={17} />
          </button>
        </div>
      )}
    </div>
  );
}

export function GuideDialog({
  children,
  close,
  language = "th",
  member = false,
}: {
  children: ReactNode;
  close: () => void;
  language?: Language;
  member?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = ref.current!;
    if (location.hash === "#guide")
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={words[language].title}
      className={"cg-dialog" + (member ? " cg-member" : "")}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className="cg-close"
        onClick={close}
        aria-label={words[language].dismiss}
      >
        <X size={21} />
      </button>
      {children}
    </dialog>
  );
}
