import {
  ActionIcon as MantineActionIcon,
  Textarea,
  Anchor as MantineAnchor,
} from "@mantine/core";
import { toast } from "sonner";
import { serializeFile } from "../lib/attachment";
import { CaseFile, FileChoice } from "../components/CaseFile";
import { useState } from "react";
import {
  Check,
  CornerUpLeft,
  Ellipsis,
  FilePenLine,
  MessagesSquare,
  ClipboardList,
  Headset,
  LockKeyhole,
  Plus,
  Send,
  Split,
  UserRound,
  UserRoundCheck,
  UserRoundCog,
} from "lucide-react";
import type { CaseItem, Timeline } from "@c2t/types/office";
import {
  useOffice,
  byId,
  label,
  dateTime,
  when,
  reason,
  contactText,
  future,
} from "../lib/context";
import { useDraft } from "../lib/drafts";
import { useActions, personName } from "../lib/work";
import { List } from "../components/List";
import {
  Header,
  SearchBox,
  Button,
  Avatar,
  Name,
  Actions,
  Badge,
  Tabs,
  DetailLine,
} from "../components/Controls";

export function Cases() {
  const { d, q, can, patch } = useOffice();
  const { createCase, simple } = useActions();
  const visible = byId(d.cases, q.id);
  const filters = [
    {
      id: "mine",
      name: "ของฉัน",
      match: (t: CaseItem) =>
        t.owner === d.context.grant && t.state !== "resolved",
    },
    {
      id: "received",
      name: "รอผู้รับ",
      match: (t: CaseItem) =>
        (t.toMe || (!t.owner && !t.offered)) && t.state !== "resolved",
    },
    {
      id: "team",
      name: "รอทีมอื่น",
      match: (t: CaseItem) => !!t.offered && !t.toMe && t.state !== "resolved",
    },
    {
      id: "member",
      name: "รอสมาชิก",
      match: (t: CaseItem) => t.waiting === "member" && t.state !== "resolved",
    },
    {
      id: "due",
      name: "เกินกำหนด",
      match: (t: CaseItem) =>
        !!t.due && Date.parse(t.due) < Date.now() && t.state !== "resolved",
    },
    {
      id: "high",
      name: "เร่งด่วน",
      match: (t: CaseItem) => t.priority === "high" && t.state !== "resolved",
    },
    {
      id: "resolved",
      name: "ปิดแล้ว",
      match: (t: CaseItem) => t.state === "resolved",
    },
  ];
  const claim = (t: CaseItem) => {
    if (t.toMe) {
      simple(
        "case.accept",
        {
          title: "รับช่วงเคส " + t.ref,
          note: "ครบกำหนด " + dateTime(t.due) + " น. · ผู้แจ้งจะได้รับชื่อผู้ดูแลคนใหม่",
          submit: "รับช่วงและเปิดเรื่อง",
        },
        { id: t.id },
        () => patch({ id: t.id }),
      );
      return;
    }
    if (t.canOpen) {
      patch({ id: t.id });
      return;
    }
    if (t.state !== "resolved")
      simple(
        t.canTake ? "case.claim" : "case.claimLead",
        {
          title: "รับเคส " + t.ref,
          note:
            "ภาษา" +
            label(t.language) +
            " · " +
            label(t.priority) +
            " · " +
            when(t.at),
          fields: t.canTake ? [] : [reason],
          submit: "รับเรื่องและเปิดดู",
        },
        { id: t.id },
        () => patch({ id: t.id }),
      );
  };
  if (visible?.canOpen) return <Thread key={visible.id} ticket={visible} />;
  return (
    <>
      <Header>
        {can("case.create") && (
          <Button kind="primary" icon={Plus} onClick={() => createCase()}>
            เปิดเคส
          </Button>
        )}
      </Header>
      <Tabs
        active={q.filter ?? "all"}
        tabs={[
          { id: "all", label: "ทุกเคส", count: d.cases.length },
          ...filters.map((x) => ({
            id: x.id,
            label: x.name,
            count: d.cases.filter(x.match).length,
          })),
        ]}
        onChange={(filter) =>
          patch({ filter, id: undefined, query: undefined })
        }
      />
      <List
        rows={d.cases}
        filters={filters}
        placeholder="หัวข้อ เลขเคส ชื่อ หรือข้อความ"
        searchText={(t) =>
          [
            t.ref,
            t.subject,
            t.description,
            t.personName,
            t.ownerName,
            label(t.category),
            t.messages.map((m) => m.text).join(" "),
          ].join(" ")
        }
        columns={[
          {
            id: "subject",
            name: "หัวข้อ",
            width: 182,
            value: (t) => t.subject,
            cell: (t) => t.subject,
          },
          {
            id: "ref",
            name: "เลขเคส",
            width: 91,
            value: (t) => t.ref,
            cell: (t) => t.ref,
          },
          {
            id: "state",
            name: "สถานะ",
            width: 114,
            value: (t) => label(t.state),
            cell: (t) =>
              t.state === "resolved" ? (
                <Badge value="resolved" />
              ) : t.toMe ? (
                <Badge value="high">รอคุณรับ</Badge>
              ) : t.offered ? (
                <Badge value="pending">รอทีมอื่น</Badge>
              ) : t.waiting === "member" ? (
                <Badge value="later">รอสมาชิก</Badge>
              ) : (
                <Badge value={t.state} />
              ),
          },
          {
            id: "category",
            name: "หมวด",
            width: 118,
            optional: true,
            value: (t) => label(t.category),
            cell: (t) => label(t.category),
          },
          {
            id: "due",
            name: "นัดถัดไป",
            width: 130,
            optional: true,
            value: (t) => t.due ?? "",
            cell: (t) => dateTime(t.due),
          },
          {
            id: "person",
            name: "ผู้แจ้ง",
            width: 123,
            value: (t) => t.personName,
            cell: (t) =>
              t.canOpen ? (
                <Name value={t.personName} size={22} />
              ) : (
                <span className="muted">จำกัดข้อมูล</span>
              ),
          },
          {
            id: "priority",
            name: "เร่งด่วน",
            width: 84,
            value: (t) => t.priority,
            cell: (t) => <Badge value={t.priority} />,
          },
          {
            id: "language",
            name: "ภาษา",
            width: 63,
            optional: d.context.role === "C",
            value: (t) => label(t.language),
            cell: (t) => label(t.language),
          },
          {
            id: "owner",
            name: "ผู้รับผิดชอบ",
            width: 99,
            value: (t) => t.ownerName,
            cell: (t) => t.ownerName.split(" ")[0] || "—",
          },
          {
            id: "updated",
            name: "อัปเดต",
            width: 99,
            value: (t) => t.updated,
            cell: (t) => when(t.updated),
          },
          {
            id: "open",
            name: "ดูแล",
            width: 148,
            right: true,
            cell: (t) => (
              <div className="row">
                <Button
                  kind={t.canOpen && !t.toMe ? "flat" : ""}
                  icon={!t.canOpen || t.toMe ? UserRoundCheck : undefined}
                  onClick={() => claim(t)}
                >
                  {t.toMe
                    ? "รับช่วง"
                    : t.canOpen
                      ? "เปิด"
                      : t.canTake
                        ? "รับเคส"
                        : "รับช่วง"}
                </Button>
                {t.toMe && (
                  <Button
                    kind="flat"
                    onClick={() =>
                      simple(
                        "case.decline",
                        {
                          title: "ส่งคืน " + t.ref,
                          fields: [reason],
                          submit: "ส่งคืนเจ้าของเดิม",
                        },
                        { id: t.id },
                      )
                    }
                  >
                    คืน
                  </Button>
                )}
              </div>
            ),
          },
        ]}
        onOpen={claim}
        empty="ไม่มีเคสในคิวนี้"
      />
    </>
  );
}
function Thread({ ticket: t }: { ticket: CaseItem }) {
  const { d, q, patch, go, can, run, busy } = useOffice();
  const { simple, need } = useActions();
  const [term, setTerm] = useState("");
  const [documents, attach] = useState<Record<string, File | null>>({
    reply: null,
    internal: null,
  });
  const nextTime = {
    key: "due",
    type: "time" as const,
    label: "กำหนดรับช่วง (เวลาไทย)",
  };
  const msgMatch = (v: string) =>
    !term.trim() || v.toLowerCase().includes(term.toLowerCase().trim());
  const [mode, select] = useState("reply");
  const draft = useDraft("case", t.id, { reply: "", internal: "" });
  const internal = mode === "internal";
  const text = internal ? draft.value.internal : draft.value.reply;
  const person = byId(d.people, t.person);
  const resolved = t.state === "resolved";
  const link = t.parent && byId(d.cases, t.parent);
  const owner = d.staff.find((s) => s.id === t.owner);
  // Only a visible message in this user's projection can link back to a room.
  const origin =
    d.context.pages.includes("chats") &&
    d.chat?.threads.find(
      (thread) =>
        thread.kind === "direct" &&
        thread.person === t.person &&
        !thread.restricted &&
        thread.posts.some(
          (post) =>
            !post.hidden &&
            post.links?.some(
              (item) => item.page === "cases" && item.id === t.id,
            ),
        ),
    );
  const source = origin ? "chat" : t.source;
  const initiator =
    t.initiator ||
    (source === "member" || source === "reflection"
      ? t.personName
      : "ไม่ระบุผู้เปิดเคส");
  const from =
    source === "chat"
      ? "เปิดจากแชตสมาชิก"
      : source === "member"
        ? "สมาชิกแจ้งเอง"
        : source === "staff"
          ? "เจ้าหน้าที่เปิดให้"
          : source === "reflection"
            ? "สมาชิกขอให้ติดต่อกลับจากแบบประเมิน"
            : source === "split"
              ? "แยกจากเคสเดิม" + (link ? " · " + link.ref : "")
              : "ไม่มีบันทึกที่มา";
  const close = () =>
    simple(
      resolved ? "case.reopen" : "case.close",
      {
        title: (resolved ? "เปิดเรื่องอีกครั้ง" : "ปิดเรื่อง") + " · " + t.ref,
        note: resolved
          ? "งานจะกลับเข้าคิวเดิมและแจ้งสมาชิก"
          : "สมาชิกจะเห็นสถานะปิดเรื่อง เหตุผลเป็นบันทึกสำหรับทีม",
        fields: [reason],
        submit: resolved ? "เปิดเรื่อง" : "ปิดเรื่อง",
      },
      { id: t.id },
    );
  const split = () =>
    simple(
      "case.split",
      {
        title: "แยกเป็นอีกเรื่อง",
        note: "เคสใหม่จะเชื่อมกลับมาที่ " + t.ref + " และใช้ผู้รับผิดชอบเดิม",
        fields: [{ key: "subject", label: "หัวข้อใหม่" }, contactText],
        submit: "แยกเคส",
      },
      { id: t.id },
      (id) => patch({ id }),
    );
  const transfer = () =>
    simple(
      "case.transfer",
      {
        title: "ขอส่งต่อเคส",
        note: "เจ้าของเดิมดูแลต่อจนกว่าผู้รับยืนยัน กำหนดรับช่วงจะแสดงในคิวติดตาม",
        fields: [
          {
            key: "owner",
            type: "select",
            label: "ส่งให้",
            options: d.staff
              .filter(
                (s) =>
                  s.id !== t.owner &&
                  s.id !== d.context.grant &&
                  ((s.role === "H" && s.team === person?.team) ||
                    s.role === "L" ||
                    (s.role === "R" && s.id === person?.owner) ||
                    (s.role === "C" &&
                      t.type === "general" &&
                      s.team === person?.team &&
                      s.language === t.language)),
              )
              .map((s) => ({ value: s.id, label: s.name })),
          },
          nextTime,
          reason,
        ],
        submit: "ขอส่งต่อ",
      },
      { id: t.id },
      () => patch({ id: undefined }),
    );
  async function send() {
    if (!text.trim()) return;
    let file;
    try {
      file = await serializeFile(documents[mode]);
    } catch {
      toast.error("อ่านเอกสารไม่ได้ โปรดแนบอีกครั้ง");
      return;
    }
    const ok = await run("case.reply", { id: t.id, text, internal, file });
    if (ok) {
      attach((x) => ({ ...x, [mode]: null }));
      const other = internal ? draft.value.reply : draft.value.internal;
      if (other) draft.update(internal ? { internal: "" } : { reply: "" });
      else draft.reset();
    }
  }
  return (
    <>
      <Header title={t.subject} back={{ ...q, id: undefined }}>
        <Badge value={t.state} />
        {t.toMe && !resolved && can("case.accept") && (
          <Button
            kind="primary"
            onClick={() =>
              simple(
                "case.accept",
                {
                  title: "รับช่วง " + t.ref,
                  note: "ผู้แจ้งจะได้รับชื่อผู้ดูแลใหม่",
                  submit: "ยืนยันรับช่วง",
                },
                { id: t.id },
              )
            }
          >
            รับช่วงเคส
          </Button>
        )}
        {t.toMe && !resolved && can("case.decline") && (
          <Button
            onClick={() =>
              simple(
                "case.decline",
                { title: "ส่งคืนให้ผู้ดูแลเดิม", fields: [reason], submit: "ส่งคืน" },
                { id: t.id },
              )
            }
          >
            ส่งคืน
          </Button>
        )}
        {t.canAnswer && !t.toMe && (
          <Button
            icon={resolved ? CornerUpLeft : Check}
            disabled={!resolved && (!t.answered || !!t.offered)}
            title={
              t.offered
                ? "รอรับช่วงก่อน"
                : !resolved && !t.answered
                  ? "ตอบสมาชิกก่อนปิดเรื่อง"
                  : undefined
            }
            onClick={close}
          >
            {resolved ? "เปิดอีกครั้ง" : "ปิดเรื่อง"}
          </Button>
        )}
        <Actions
          trigger={
            <MantineActionIcon aria-label="เครื่องมือเคส" className="iconbtn">
              <Ellipsis size={16} />
            </MantineActionIcon>
          }
          items={[
            t.canOpen &&
              can("internal.send") && {
                label: "คุยกับทีมเรื่องนี้",
                icon: MessagesSquare,
                run: () => go({ view: "team", tab: "chat", from: t.id }),
              },
            t.canOpen &&
              can("internal.create") &&
              !resolved && {
                label: "มอบงานภายในทีม",
                icon: ClipboardList,
                run: () => go({ view: "team", tab: "board", from: t.id }),
              },
            can("case.transfer") &&
              !resolved &&
              !t.offered && {
                label: "เปลี่ยนผู้รับผิดชอบ",
                icon: UserRoundCog,
                run: transfer,
              },
            t.canAnswer &&
              can("case.escalate") &&
              !resolved &&
              !t.offered && {
                label: "ส่งให้ RM ประจำตัว",
                icon: UserRound,
                run: () =>
                  simple(
                    "case.escalate",
                    {
                      title: "ส่งให้ RM ประจำตัว",
                      note: "หากยังไม่มี RM จะส่งให้หัวหน้าทีมรับงาน คุณยังดูแลต่อจนกว่าผู้รับยืนยัน",
                      fields: [nextTime, reason],
                      submit: "ขอส่งต่อ",
                    },
                    { id: t.id },
                    () => patch({ id: undefined }),
                  ),
              },
            t.canAnswer &&
              can("case.split") &&
              !resolved && { label: "แยกเป็นเรื่องใหม่", icon: Split, run: split },
            person &&
              can("need.create") &&
              t.canOpen && {
                label: "บันทึกคำขอให้ RM ติดต่อ",
                icon: FilePenLine,
                run: () => need(person.id),
              },
            can("root.takeover") &&
              !t.canAnswer &&
              !resolved && {
                label: "รับช่วงฉุกเฉิน",
                icon: Headset,
                run: () =>
                  simple(
                    "root.takeover",
                    {
                      title: "รับช่วงฉุกเฉิน",
                      note: "ผู้แจ้งจะทราบว่าเปลี่ยนผู้ดูแล เมื่อหมดเวลาระบบจะคืนงานให้เจ้าของเดิมหรือคิวทีม",
                      initial: { until: future(1) },
                      fields: [
                        reason,
                        {
                          key: "until",
                          label: "สิ้นสุดการรับช่วง (เวลาไทย)",
                          type: "time",
                        },
                      ],
                      submit: "บันทึกการรับช่วง",
                    },
                    { id: t.id },
                  ),
              },
          ]}
        />
      </Header>
      <div className="detail">
        <div className="detail-main thread-main">
          <div className="scroll-page thread-feed">
            <div className="readable">
              <div className="section-head">
                <h2>
                  {t.ref} · {t.subject}
                </h2>
                <small>{label(t.type)}</small>
              </div>
              <div className="section-head">
                <small>
                  {from} · {dateTime(t.at)}
                </small>
                {origin && (
                  <Button
                    kind="quiet"
                    icon={MessagesSquare}
                    onClick={() =>
                      go({
                        view: "chats",
                        tab: "direct",
                        id: origin.id,
                        from: "cases",
                        owner: t.id,
                      })
                    }
                  >
                    กลับไปคุยในแชต
                  </Button>
                )}
              </div>
              {t.emergencyUntil && (
                <div className="case-route">
                  รับช่วงฉุกเฉินถึง {dateTime(t.emergencyUntil)} น.
                </div>
              )}
              {t.offered && (
                <div className="case-route">
                  <span>
                    รอ {t.offeredName} รับช่วง · {dateTime(t.due)}
                  </span>
                  {can("case.cancelTransfer") && (
                    <Button
                      onClick={() =>
                        simple(
                          "case.cancelTransfer",
                          {
                            title: "ยกเลิกการโอน " + t.ref,
                            fields: [reason],
                            submit: "ยกเลิกการโอน",
                          },
                          { id: t.id },
                        )
                      }
                    >
                      ยกเลิกการโอน
                    </Button>
                  )}
                </div>
              )}
              <SearchBox
                value={term}
                onChange={setTerm}
                placeholder="ค้นหาข้อความในเรื่องนี้"
              />
              {msgMatch(t.description) && (
                <div className="thread-note">
                  <Avatar name={initiator} size={30} />
                  <div>
                    <div className="activity-line">
                      <strong>{initiator}</strong>
                      <time>{dateTime(t.at)}</time>
                    </div>
                    <p>{t.description}</p>
                  </div>
                </div>
              )}
              {!msgMatch(t.description) &&
                !t.messages.some((row) => msgMatch(row.text)) && (
                  <p className="spaced muted">ไม่พบข้อความที่ตรงกัน</p>
                )}
              {t.messages
                .filter((row) => msgMatch(row.text))
                .map((row) => (
                  <div
                    key={row.id}
                    className={
                      "thread-note" + (row.visible ? "" : " team-only")
                    }
                  >
                    <Avatar name={row.by} size={30} />
                    <div>
                      <div className="activity-line">
                        <strong>{row.by}</strong>
                        {!row.visible && (
                          <span>
                            <LockKeyhole size={13} /> เฉพาะทีม
                          </span>
                        )}
                        <time>{dateTime(row.at)}</time>
                      </div>
                      <p>{row.text}</p>
                      {row.attachment && <CaseFile file={row.attachment} />}
                    </div>
                  </div>
                ))}
            </div>
          </div>
          {!resolved && t.canAnswer ? (
            <div className={"composer" + (internal ? " internal" : "")}>
              <Tabs
                tabs={[
                  { id: "reply", label: "ตอบสมาชิก", icon: CornerUpLeft },
                  { id: "internal", label: "โน้ตภายใน", icon: LockKeyhole },
                ]}
                active={mode}
                onChange={select}
              />
              <Textarea
                placeholder={
                  internal
                    ? "บันทึกสำหรับผู้รับช่วง สมาชิกจะไม่เห็นโน้ตนี้"
                    : "ข้อความถึง " + t.personName + "…"
                }
                aria-label={internal ? "โน้ตภายใน" : "ตอบสมาชิก"}
                value={text}
                onChange={(e) =>
                  draft.update(
                    internal
                      ? { internal: e.target.value }
                      : { reply: e.target.value },
                  )
                }
                rows={4}
                maxLength={3000}
              />
              <div className="row wrap">
                <FileChoice
                  file={documents[mode]}
                  choose={(file) => attach((x) => ({ ...x, [mode]: file }))}
                />
                <small>
                  {draft.saved
                    ? "เก็บร่างในแท็บนี้แล้ว"
                    : internal
                      ? "เห็นเฉพาะทีมผู้รับงาน"
                      : "ถึง " + t.personName}
                </small>
                <span className="space" />
                <Button
                  kind="primary"
                  icon={internal ? FilePenLine : Send}
                  disabled={!text.trim() || busy}
                  onClick={send}
                >
                  {internal ? "บันทึกโน้ต" : "ส่งคำตอบ"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="contact-actions">
              <small>
                {resolved ? "ปิดแล้ว สมาชิกส่งข้อความกลับมาได้" : "เจ้าของเคสเป็นผู้ตอบ"}
              </small>
            </div>
          )}
        </div>
        <aside className="inspector">
          <section>
            <h3>สมาชิก</h3>
            <Name size={34} value={t.personName} secondary={person?.company} />
            {person && d.context.pages.includes("members") && (
              <Button
                kind="flat"
                icon={UserRound}
                onClick={() => go({ view: "members", id: t.person })}
              >
                เปิดข้อมูลสมาชิก
              </Button>
            )}
          </section>
          <section>
            <h3>รายละเอียดเคส</h3>
            <DetailLine name="เลขเคส" value={t.ref} />
            <DetailLine name="หมวด" value={label(t.category)} />
            {t.event && (
              <DetailLine
                name="กิจกรรม"
                value={byId(d.meetings, t.event)?.title}
              />
            )}{" "}
            <DetailLine name="ความสำคัญ" value={<Badge value={t.priority} />} />
            <DetailLine name="ภาษา" value={label(t.language)} />
            <DetailLine
              name="ผู้ดูแล"
              value={owner?.name ?? (t.ownerName || "ยังไม่มีเจ้าของ")}
            />
            <DetailLine name="อัปเดตล่าสุด" value={when(t.updated)} />
            {link && (
              <MantineAnchor
                component="button"
                type="button"
                className="text-link"
                onClick={() => patch({ id: link.id })}
              >
                เคสเดิม · {link.ref}
              </MantineAnchor>
            )}
          </section>
          {can("case.transfer") && !resolved && !t.offered && (
            <section>
              <Button icon={UserRoundCog} onClick={transfer}>
                ส่งต่อเคส
              </Button>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
export function ContactHistory() {
  const { d, go } = useOffice();
  const types: Record<string, string> = {
    message: "ข้อความ",
    note: "บันทึกภายใน",
    call: "การโทร",
    assignment: "มอบหมาย",
    need: "คำขอ",
    registration: "ทะเบียน",
    rsvp: "ตอบรับ",
    attendance: "เช็กชื่อ",
  };
  return (
    <>
      <Header />
      <List<Timeline>
        rows={d.history}
        columns={[
          {
            id: "person",
            name: "สมาชิก",
            width: 155,
            value: (t) => personName(d, t.person),
            cell: (t) => <Name value={personName(d, t.person)} />,
          },
          {
            id: "type",
            name: "ประเภท",
            width: 99,
            value: (t) => types[t.type] ?? t.type,
            cell: (t) => types[t.type] ?? t.type,
          },
          {
            id: "text",
            name: "สรุปการติดต่อ",
            width: 270,
            value: (t) => t.text,
            cell: (t) => t.text,
          },
          {
            id: "status",
            name: "ผล",
            width: 142,
            value: (t) => t.status ?? "",
            cell: (t) => t.status || "—",
          },
          {
            id: "by",
            name: "บันทึกโดย",
            width: 128,
            value: (t) => t.by,
            cell: (t) => t.by.split(" ")[0],
          },
          {
            id: "at",
            name: "เวลาไทย",
            width: 132,
            value: (t) => t.at,
            cell: (t) => dateTime(t.at),
          },
        ]}
        filters={Object.entries(types).map(([id, name]) => ({
          id,
          name,
          match: (t) => t.type === id,
        }))}
        onOpen={
          d.context.pages.includes("members")
            ? (t) => go({ view: "members", id: t.person })
            : undefined
        }
        empty="ยังไม่มีประวัติในขอบเขตนี้"
      />
    </>
  );
}
