import { lazy, Suspense, useState, type ReactNode } from "react";
import { Alert, Group, Modal, Stack, Text } from "@mantine/core";
import {
  PencilLine,
  Check,
  Info,
  ArrowLeft,
  History,
  BookOpenText,
  LockKeyhole,
  ArrowUpRight,
} from "lucide-react";
import type { KnowledgeSection, OfficeKnowledge } from "@c2t/types/office";
import {
  chapterKeys,
  chapters,
  courseProgress,
  roleLine,
} from "@c2t/types/office-knowledge";
import { Button, Empty, Header, Tabs } from "../components/Controls";
import { dateTime, useOffice } from "../lib/context";
import { Disclosure } from "@/components/ui/Disclosure";
import { useDraft } from "../lib/drafts";
import "./knowledge.css";

const ChapterEditor = lazy(() =>
  import("../components/ChapterEditor").then(({ ChapterEditor }) => ({
    default: ChapterEditor,
  })),
);

function focusHeading(node: HTMLHeadingElement | null) {
  node?.focus({ preventScroll: true });
}

const tabs = chapterKeys.map((id) => ({ id, label: chapters[id] }));
function Chapter({
  section,
  body,
}: {
  section: KnowledgeSection;
  body: string;
}) {
  const { d } = useOffice();
  const lines = body.split(/\r?\n/).filter((s) => s.trim());
  return (
    <div className={"guide-copy chapter-" + section}>
      {lines.map((line, i) => {
        const split = line.indexOf(" — ");
        if ((section === "process" || section === "roles") && split > 0) {
          const label = line.slice(0, split);
          return (
            <div
              key={i}
              className="chapter-row"
              data-current={
                (section === "roles" &&
                  line === roleLine(body, d.context.title)) ||
                undefined
              }
            >
              <strong>{label}</strong>
              <span>{line.slice(split + 3)}</span>
            </div>
          );
        }
        return <p key={i}>{line}</p>;
      })}
    </div>
  );
}

function Reference() {
  const { d, can } = useOffice();
  const stats = courseProgress(d);
  const owner = can("knowledge.publish");
  return (
    <Disclosure
      className="knowledge-info"
      summary={
        <Group gap={8}>
          <Info size={16} />
          ข้อมูลรุ่นและสิทธิ์ของฉัน
        </Group>
      }
    >
      <aside className="knowledge-aside">
        <section>
          <h3>สถานะในรุ่นที่คุณดูได้</h3>
          <div className="knowledge-stats">
            {[
              [stats.active.length, "กำลังเปิด"],
              [stats.finished.length, "จบแล้ว"],
              [stats.planned.length, "เตรียมเปิด"],
            ].map(([n, t]) => (
              <div key={t}>
                <strong>{n}</strong>
                {t}
              </div>
            ))}
          </div>
          <p>{stats.scope}</p>
          {d.overall && (
            <>
              <div className="guide-count">
                <span>อนุมัติในรุ่นนี้</span>
                <strong>{d.cohort.count.toLocaleString("th-TH")} คน</strong>
              </div>
              <div className="guide-count">
                <span>สมาชิกไม่ซ้ำทุกรุ่นที่เห็น</span>
                <strong>{d.overall.people.toLocaleString("th-TH")} คน</strong>
              </div>
            </>
          )}
          <Text c="dimmed" size="xs" mt={8}>
            อัปเดต {dateTime(d.now)} น. เวลาไทย
          </Text>
        </section>
        <section>
          <h3>{d.context.title}</h3>
          <p>{d.context.description}</p>
          <Group wrap="nowrap" gap={6}>
            <LockKeyhole size={14} />
            <span>
              {owner
                ? "คุณเผยแพร่แนวทางให้ทุกรุ่นได้"
                : "คุณอ่านแนวทางได้ · Root Admin แก้ไขได้"}
            </span>
          </Group>
        </section>
      </aside>
    </Disclosure>
  );
}
type PageProps = { book: OfficeKnowledge; section: KnowledgeSection };

function Article({
  book,
  section,
  children,
  status,
}: PageProps & { children: ReactNode; status?: ReactNode }) {
  const { d, go, patch } = useOffice();
  return (
    <>
      <Tabs tabs={tabs} active={section} onChange={(tab) => patch({ tab })} />
      <div className="scroll-page">
        <article className="knowledge-article">
          <h2>{chapters[section]}</h2>
          <Group gap={8} className="knowledge-version">
            {book.revision ? (
              <>
                <History size={15} />
                ฉบับที่ {book.revision} · {book.updatedBy} ·{" "}
                {book.updatedAt && dateTime(book.updatedAt)} น.
              </>
            ) : (
              <>
                <BookOpenText size={15} />
                ฉบับตัวอย่าง
              </>
            )}
            {status}
          </Group>
          {children}
          <Reference />
          {section === "about" && (
            <Button
              kind="quiet"
              icon={ArrowUpRight}
              onClick={() => patch({ tab: "direction" })}
            >
              อ่านทิศทางและเป้าหมาย
            </Button>
          )}
          {section === "process" && d.context.pages.includes("work") && (
            <Button
              kind="quiet"
              icon={ArrowUpRight}
              onClick={() => go({ view: "work" })}
            >
              ดูงานวันนี้
            </Button>
          )}
        </article>
      </div>
    </>
  );
}

type Draft = { base?: OfficeKnowledge; sections?: OfficeKnowledge["sections"] };

function validation(body: string) {
  if (!body.trim()) return "ใส่เนื้อหาอย่างน้อยหนึ่งย่อหน้า";
  if (body.trim().length > 6000) return "ลดเนื้อหาให้เหลือไม่เกิน 6,000 ตัวอักษร";
  if (
    /<\/?[a-z][^>]*>/i.test(body) ||
    /\p{Cc}/u.test(body.replace(/[\t\r\n]/g, ""))
  )
    return "ใช้ข้อความธรรมดา กรุณาเอาแท็ก HTML หรืออักขระควบคุมออก";
}

function Author({ book, section }: PageProps) {
  const { d, run, busy, patch } = useOffice();
  const draft = useDraft<Draft>("knowledge", "current", {});
  const [review, setReview] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [reset, setReset] = useState(0);
  const base = draft.value.base ?? book;
  const sections = draft.value.sections ?? book.sections;
  const changed = chapterKeys.filter(
    (k) => sections[k].trim() !== base.sections[k],
  );
  const stale = base.revision !== book.revision;
  const invalid = chapterKeys.find((k) => validation(sections[k]));
  const disabled =
    busy || stale || !!invalid || (!changed.length && book.revision > 0);

  function update(text: string) {
    const next = { ...sections, [section]: text };
    if (chapterKeys.every((k) => next[k] === base.sections[k])) draft.reset();
    else draft.update({ base, sections: next });
  }
  function clear() {
    draft.reset();
    setReview(false);
    setDiscard(false);
    setReset((n) => n + 1);
  }
  async function publish() {
    if (!review || disabled) return;
    const result = await run("knowledge.publish", {
      revision: base.revision,
      sections,
    });
    if (result) clear();
  }
  const conflict = stale && (
    <Alert color="orange" role="alert" mb="md">
      มีฉบับใหม่กว่าแล้ว ร่างนี้ยังอยู่ในแท็บของคุณ คัดลอกส่วนที่ต้องการเก็บก่อนทิ้งร่างเพื่อเปิดฉบับล่าสุด
    </Alert>
  );
  if (review)
    return (
      <>
        <Header global>
          <Button
            icon={ArrowLeft}
            disabled={busy}
            onClick={() => setReview(false)}
          >
            กลับไปแก้
          </Button>
          <Button kind="primary" disabled={disabled} onClick={publish}>
            {busy ? "กำลังเผยแพร่…" : "เผยแพร่ให้ทุกทีม"}
          </Button>
        </Header>
        <div className="scroll-page" key="review">
          <article className="knowledge-article knowledge-review">
            <h2 tabIndex={-1} ref={focusHeading}>
              ตรวจแนวทางก่อนเผยแพร่
            </h2>
            <p className="review-audience">
              เจ้าหน้าที่ทุกรุ่นรวมถึง BD จะอ่านทั้ง 5 หัวข้อและถาม Ask AI ได้
              ตรวจว่าไม่มีข้อมูลส่วนตัวหรือความลับก่อนเผยแพร่
            </p>
            {conflict}
            {chapterKeys.map((k) => (
              <section key={k}>
                <Group gap="sm">
                  <h3>{chapters[k]}</h3>
                  {changed.includes(k) && (
                    <Text size="sm" c="teal">
                      แก้ไขแล้ว
                    </Text>
                  )}
                </Group>
                <Chapter section={k} body={sections[k].trim()} />
              </section>
            ))}
          </article>
        </div>
      </>
    );
  return (
    <>
      <Header global>
        {draft.value.base && (
          <Button kind="quiet" disabled={busy} onClick={() => setDiscard(true)}>
            ทิ้งร่าง
          </Button>
        )}
        <Button
          kind="primary"
          disabled={disabled}
          onClick={() => setReview(true)}
        >
          ตรวจฉบับก่อนเผยแพร่
        </Button>
      </Header>
      <Article
        section={section}
        book={base}
        status={
          draft.value.base ? (
            <Group
              component="span"
              gap={5}
              className="draft-state"
              role="status"
            >
              {draft.saved && <Check size={15} />}
              {draft.saved ? "เก็บร่างในแท็บนี้แล้ว" : "ร่างยังไม่ได้เก็บในเบราว์เซอร์"}
              {changed.length > 1 && " · " + changed.length + " หัวข้อ"}
            </Group>
          ) : (
            <Group component="span" gap={6}>
              <PencilLine size={14} />
              คลิกที่ข้อความเพื่อแก้ไข
            </Group>
          )
        }
      >
        {conflict}
        {invalid && (
          <Alert color="orange" role="alert" mb="md">
            {chapters[invalid]} · {validation(sections[invalid])}
            {invalid !== section && (
              <Button onClick={() => patch({ tab: invalid })}>ไปยังหัวข้อนี้</Button>
            )}
          </Alert>
        )}
        <div className={"chapter-" + section}>
          <Suspense
            fallback={<Chapter section={section} body={sections[section]} />}
          >
            <ChapterEditor
              key={[section, base.revision, reset].join(":")}
              section={section}
              role={d.context.title}
              value={sections[section]}
              onChange={update}
            />
          </Suspense>
        </div>
        {sections[section].length > 5500 && (
          <Text size="sm" c="dimmed" ta="right">
            {sections[section].length.toLocaleString("th-TH")} / 6,000
          </Text>
        )}
      </Article>
      <Modal
        opened={discard}
        onClose={() => setDiscard(false)}
        centered
        title="ทิ้งร่างแนวทางทีม"
      >
        <Stack>
          <Text>การแก้ไขทุกหัวข้อในร่างนี้จะหายไป ฉบับที่ทีมอ่านอยู่จะคงเดิม</Text>
          <Group justify="end">
            <Button data-autofocus onClick={() => setDiscard(false)}>
              แก้ไขต่อ
            </Button>
            <Button kind="danger" onClick={clear}>
              ทิ้งการแก้ไข
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}

export default function Knowledge() {
  const { d, q, can } = useOffice();
  const book = d.knowledge;
  if (!book)
    return (
      <>
        <Header />
        <Empty title="ยังเปิดแนวทางทีมไม่ได้" hint="ตรวจบทบาทที่เลือกแล้วลองใหม่" />
      </>
    );
  const section = chapterKeys.find((k) => k === q.tab) ?? "about";
  if (can("knowledge.publish"))
    return (
      <Author
        key={[d.context.id, d.context.grant, d.context.cohort].join(":")}
        book={book}
        section={section}
      />
    );
  return (
    <>
      <Header global />
      <Article
        book={book}
        section={section}
        status={!book.revision && "· รอ Root Admin เผยแพร่"}
      >
        <Chapter section={section} body={book.sections[section]} />
      </Article>
    </>
  );
}
