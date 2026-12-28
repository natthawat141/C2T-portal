import { useState } from "react";
import { Alert, Group, Modal, Stack, Text, Textarea } from "@mantine/core";
import {
  FilePenLine,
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
import "./knowledge.css";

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

function KnowledgeEditor({
  book,
  initial,
  close,
}: {
  book: OfficeKnowledge;
  initial: KnowledgeSection;
  close: () => void;
}) {
  const { run, busy, isMobile } = useOffice();
  const [base] = useState(book);
  const [draft, change] = useState(base.sections);
  const [section, select] = useState(initial);
  const [review, show] = useState(false);
  const [discard, warn] = useState(false);
  const changed = chapterKeys.filter(
    (k) => draft[k].trim() !== base.sections[k],
  );
  const stale = base.revision !== book.revision;
  const invalid = chapterKeys.find(
    (k) =>
      !draft[k].trim() ||
      draft[k].length > 6000 ||
      /<\/?[a-z][^>]*>/i.test(draft[k]),
  );
  const cancel = () => {
    if (!busy) {
      if (changed.length) warn(true);
      else close();
    }
  };
  const publish = async () => {
    if (stale || busy || invalid) return;
    const result = await run("knowledge.publish", {
      revision: base.revision,
      sections: draft,
    });
    if (result) close();
  };
  return (
    <Modal
      opened
      title={
        discard
          ? "ทิ้งสิ่งที่แก้ไขหรือไม่"
          : review
            ? "ตรวจแนวทางก่อนเผยแพร่"
            : "แก้ไขแนวทางทีม"
      }
      onClose={discard ? () => warn(false) : cancel}
      fullScreen={isMobile}
      size={730}
      centered
      closeOnClickOutside={false}
      closeButtonProps={{ "aria-label": "ปิดการแก้ไข" }}
    >
      {discard ? (
        <Stack>
          <Text>การเปลี่ยนแปลงครั้งนี้ยังไม่ได้เผยแพร่</Text>
          <Group justify="end">
            <Button onClick={() => warn(false)}>แก้ไขต่อ</Button>
            <Button kind="danger" onClick={close}>
              ทิ้งการแก้ไข
            </Button>
          </Group>
        </Stack>
      ) : (
        <Stack gap="md">
          {stale && (
            <Alert color="orange" role="alert">
              มีฉบับใหม่กว่าที่คุณเปิดไว้ คัดลอกส่วนที่ต้องการเก็บก่อนปิด แล้วแก้จากฉบับล่าสุด
            </Alert>
          )}
          <Text size="sm">
            เจ้าหน้าที่ทุกรุ่นรวมถึง BD จะอ่านทั้ง 5 หัวข้อและถาม Ask AI ได้หลังเผยแพร่
            โปรดเว้นข้อมูลส่วนบุคคล ข้อมูลลับ และรายละเอียดงานรายคน
          </Text>
          {review ? (
            <div className="knowledge-review">
              {chapterKeys.map((k) => (
                <section key={k}>
                  <Group justify="space-between">
                    <h3>{chapters[k]}</h3>
                    {changed.includes(k) && (
                      <Text size="sm" c="teal">
                        แก้ไขแล้ว
                      </Text>
                    )}
                  </Group>
                  <Chapter section={k} body={draft[k]} />
                </section>
              ))}
            </div>
          ) : (
            <>
              <Tabs
                active={section}
                tabs={tabs}
                onChange={(v) => select(v as KnowledgeSection)}
              />
              <Textarea
                key={section}
                label={chapters[section]}
                description={
                  section === "roles" || section === "process"
                    ? "แยกบรรทัดตามหัวข้อ ใช้เครื่องหมาย — คั่นหัวข้อกับรายละเอียด"
                    : undefined
                }
                maxLength={6000}
                rows={isMobile ? 7 : 12}
                value={draft[section]}
                onChange={(e) =>
                  change({ ...draft, [section]: e.currentTarget.value })
                }
                error={
                  invalid === section
                    ? "ใช้ข้อความธรรมดา 1–6,000 ตัวอักษร"
                    : undefined
                }
              />
              <Group justify="space-between">
                <Text size="sm" c="dimmed">
                  {invalid
                    ? "ตรวจหัวข้อ " + chapters[invalid]
                    : "แก้ไขแล้ว " + changed.length + " หัวข้อ"}
                </Text>
                <Text size="sm" c="dimmed">
                  {draft[section].length.toLocaleString("th-TH")} / 6,000
                </Text>
              </Group>
            </>
          )}
          <Group justify="end">
            <Button
              disabled={busy}
              onClick={review ? () => show(false) : cancel}
            >
              {review ? "กลับไปแก้" : "ยกเลิก"}
            </Button>
            <Button
              kind="primary"
              disabled={
                busy ||
                stale ||
                !!invalid ||
                (!changed.length && base.revision > 0)
              }
              onClick={review ? publish : () => show(true)}
            >
              {busy
                ? "กำลังเผยแพร่…"
                : review
                  ? "เผยแพร่ให้ทุกทีม"
                  : "ตรวจฉบับก่อนเผยแพร่"}
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  );
}

export default function Knowledge() {
  const { d, q, go, patch, can, busy } = useOffice();
  const [editing, setEditing] = useState(false);
  const book = d.knowledge;
  if (!book)
    return (
      <>
        <Header />
        <Empty title="ยังเปิดแนวทางทีมไม่ได้" hint="ตรวจบทบาทที่เลือกแล้วลองใหม่" />
      </>
    );
  const section = chapterKeys.find((k) => k === q.tab) ?? "about";
  const stats = courseProgress(d);
  const owner = can("knowledge.publish");
  return (
    <>
      <Header global>
        {owner && (
          <Button
            icon={FilePenLine}
            onClick={() => setEditing(true)}
            disabled={busy}
          >
            แก้ไขแนวทาง
          </Button>
        )}
      </Header>
      <Tabs tabs={tabs} active={section} onChange={(tab) => patch({ tab })} />
      <div key={section} className="scroll-page">
        <div className="knowledge-layout">
          <article className="knowledge-article">
            <h2>{chapters[section]}</h2>
            <Group gap={7} className="knowledge-version">
              {book.revision ? (
                <>
                  <History size={15} />
                  ฉบับที่ {book.revision} · {book.updatedBy} ·{" "}
                  {book.updatedAt && dateTime(book.updatedAt)} น.
                </>
              ) : (
                <>
                  <BookOpenText size={15} />
                  ฉบับตัวอย่าง · รอ Root Admin เผยแพร่
                </>
              )}
            </Group>
            <Chapter section={section} body={book.sections[section]} />
            {section === "about" && (
              <Button
                icon={ArrowUpRight}
                onClick={() => patch({ tab: "direction" })}
              >
                อ่านทิศทางและเป้าหมาย
              </Button>
            )}
            {section === "process" && d.context.pages.includes("work") && (
              <Button icon={ArrowUpRight} onClick={() => go({ view: "work" })}>
                ดูงานวันนี้
              </Button>
            )}
          </article>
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
                    <strong>
                      {d.overall.people.toLocaleString("th-TH")} คน
                    </strong>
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
        </div>
      </div>
      {editing && owner && (
        <KnowledgeEditor
          key={d.context.grant}
          initial={section}
          book={book}
          close={() => setEditing(false)}
        />
      )}
    </>
  );
}
