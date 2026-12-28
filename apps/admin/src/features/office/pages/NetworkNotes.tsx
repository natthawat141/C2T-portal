import { useState } from "react";
import { Textarea } from "@mantine/core";
import type { NetworkChange, NetworkNode } from "@c2t/types/office";
import { Avatar, Button } from "../components/Controls";
import { byId, fullDate, textValue, useOffice } from "../lib/context";
import { combine, nodeTitle } from "../lib/network-labels";
import { NetworkNoteSource, type NoteDraft } from "./NetworkNoteSource";

const clock = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
function Author({
  entry,
  timeOnly = false,
}: {
  entry: Pick<NetworkChange, "at" | "by" | "ai">;
  timeOnly?: boolean;
}) {
  return (
    <div className="activity-line">
      <strong>
        {entry.ai ? "อนุมัติโดย " : ""}
        {entry.by}
      </strong>
      <time dateTime={entry.at}>
        {!timeOnly && fullDate(entry.at) + " · "}
        {clock.format(new Date(entry.at))}
      </time>
    </div>
  );
}

function Changes({ entry }: { entry: NetworkChange }) {
  const changes = entry.changes ?? [];
  const fields = entry.fields.filter(
    (name) =>
      !entry.text.includes(name) &&
      !changes.some((change) => change.field === name),
  );
  return (
    <>
      {entry.ai && <p>ร่างโดย C2T AI · {entry.ai.model}</p>}
      {changes.map(({ field, before, after }) => (
        <p key={field}>
          {field} · {before || "ยังไม่ระบุ"} → {after || "ยังไม่ระบุ"}
        </p>
      ))}
      {!!fields.length && <p className="muted">{fields.join(" · ")}</p>}
    </>
  );
}

export function NetworkHistory({ node }: { node: NetworkNode }) {
  const [all, setAll] = useState(false);
  const changes = node.audit ?? [];
  const ids = new Set(changes.map((row) => row.id));
  const existing = (node.events ?? []).filter(
    (event) => !event.knowledge && !ids.has(event.id),
  );
  const timeline = [
    ...changes.map((row) => ({
      row,
      privateNote: node.kind === "contact" || !node.central,
    })),
    ...(node.personal?.audit ?? []).map((row) => ({ row, privateNote: true })),
    ...existing.map((row) => ({ row, privateNote: false })),
  ].sort((a, b) => b.row.at.localeCompare(a.row.at));
  const days = new Map<string, typeof timeline>();
  for (const entry of all ? timeline : timeline.slice(0, 10)) {
    const day = fullDate(entry.row.at);
    const events = days.get(day) ?? [];
    events.push(entry);
    days.set(day, events);
  }
  return (
    <section className="n-history" aria-label="ประวัติการแก้ไข">
      {!timeline.length ? (
        <p className="muted">ยังไม่มีประวัติการแก้ไขในเครือข่าย</p>
      ) : (
        Array.from(days).map(([day, entries]) => (
          <div className="activity" key={day}>
            <h3>{day}</h3>
            {entries.map(({ row, privateNote }) => (
              <div className="activity-row" key={row.id}>
                <Avatar name={row.by} size={30} />
                <div>
                  <Author entry={row} timeOnly />
                  <p>
                    {privateNote && "ส่วนตัว · "}
                    {"date" in row && row.date
                      ? "บันทึกเดิมเมื่อ " + fullDate(row.date)
                      : row.text}
                  </p>
                  {"fields" in row && <Changes entry={row} />}
                </div>
              </div>
            ))}
          </div>
        ))
      )}
      {timeline.length > 10 && (
        <Button kind="quiet" aria-expanded={all} onClick={() => setAll(!all)}>
          {all
            ? "แสดง 10 รายการล่าสุด"
            : "ดูอีก " + (timeline.length - 10) + " รายการ"}
        </Button>
      )}
    </section>
  );
}

export function NetworkNotes({
  node,
  editPrivate,
  review,
}: {
  node: NetworkNode;
  editPrivate?: () => void;
  review: (draft: NoteDraft) => void;
}) {
  const { can, edit, run } = useOffice();
  const [pick, show] = useState(false);
  const { id, version, kind } = node;
  const privateBook = kind === "member" && node.central ? node.personal : node;
  const mayWrite = node.central && can("network.log");
  const mayEdit = node.central && can("network.central");
  const entries = (node.events ?? []).filter(
    (e) => e.knowledge || (e.date && !e.outcome),
  );
  const updated = node.audit?.find((row) => row.fields.includes("โน้ตหลัก"));
  const lastPrivate = privateBook?.audit?.find((row) =>
    row.fields.some((key) => key.includes("โน้ต")),
  );
  const write = (main: boolean) => {
    const initial = main ? (node.note ?? "") : "";
    const max = main ? 5000 : 2000;
    const title = main ? (initial ? "แก้ไขโน้ต" : "เขียนโน้ต") : "เพิ่มโน้ต";
    edit({
      title,
      size: 680,
      note: nodeTitle(node) + " · ทีมที่เข้าถึงรายชื่อนี้จะเห็นข้อความ",
      sameRecord: (data) =>
        byId(data.network?.nodes ?? [], id)?.version === version,
      initial: { text: initial },
      fields: [
        {
          key: "text",
          label: "โน้ต",
          max,
          render: (v, set) => (
            <Textarea
              autosize
              minRows={9}
              maxRows={16}
              label="โน้ต"
              required
              maxLength={max}
              placeholder="เช่น รู้จักผ่านพี่ป้อมจาก C2M รุ่นแรก เคยทำโครงการร่วมกันที่เชียงใหม่"
              value={textValue(v.text)}
              onChange={(e) => set("text", e.currentTarget.value)}
            />
          ),
        },
      ],
      validate: (v) =>
        textValue(v.text).trim() === initial.trim()
          ? "ยังไม่ได้เปลี่ยนข้อความ"
          : undefined,
      submit: "บันทึกโน้ต",
      save: (v) =>
        main
          ? run("network.central", {
              id,
              kind,
              version,
              note: textValue(v.text),
            })
          : run("network.log", {
              id,
              version,
              knowledge: true,
              text: textValue(v.text),
            }),
    });
  };
  return (
    <>
      {node.central && (
        <section className="n-notebook">
          <div className="section-head">
            <h3>{pick ? "เลือกคำตอบจาก C2T AI" : "โน้ตของทีม"}</h3>
            <div className="inline-actions">
              {mayWrite && (
                <Button
                  kind="quiet"
                  aria-expanded={pick}
                  onClick={() => show(!pick)}
                >
                  {pick ? "ปิดตัวเลือก" : "เลือกจาก C2T AI"}
                </Button>
              )}
              {!pick && mayEdit && (
                <Button
                  kind={node.note ? "flat" : "primary"}
                  onClick={() => write(true)}
                >
                  {node.note ? "แก้ไขโน้ต" : "เขียนโน้ต"}
                </Button>
              )}
              {mayWrite && !pick && !mayEdit && (
                <Button kind="primary" onClick={() => write(false)}>
                  เพิ่มโน้ต
                </Button>
              )}
            </div>
          </div>
          {pick && mayWrite && (
            <NetworkNoteSource node={node} review={review} />
          )}
          {!pick && node.note && (
            <div className="n-paper">
              <p className="network-prose">{node.note}</p>
              {updated && <Author entry={updated} />}
            </div>
          )}
          {!node.note && !entries.length && !pick && (
            <p className="muted">
              ยังไม่มีโน้ต เก็บที่มาหรือเรื่องที่ควรรู้ก่อนขอให้ช่วยแนะนำได้ที่นี่
            </p>
          )}
          {!pick &&
            entries.map((event) => {
              const entry =
                node.audit?.find((row) => row.id === event.id) ?? event;
              return (
                <div className="n-paper" key={event.id}>
                  {event.date && (
                    <small>บันทึกเดิม · คุยเมื่อ {fullDate(event.date)}</small>
                  )}
                  <p className="network-prose">{event.text}</p>
                  {"ai" in entry && entry.ai && (
                    <p>ร่างโดย C2T AI · {entry.ai.model}</p>
                  )}
                  <Author entry={entry} />
                </div>
              );
            })}
        </section>
      )}
      {!pick &&
        (kind === "member" || kind === "contact") &&
        (editPrivate || privateBook?.note) && (
          <section className="n-notebook">
            <div className="section-head">
              <h3>บันทึกส่วนตัว</h3>
              {editPrivate && (
                <Button onClick={editPrivate}>
                  {privateBook?.note ? "แก้บันทึกส่วนตัว" : "เพิ่มบันทึกส่วนตัว"}
                </Button>
              )}
            </div>
            {node.central && privateBook && (
              <small>
                {combine(
                  privateBook.topic,
                  privateBook.place,
                  privateBook.lastContact && fullDate(privateBook.lastContact),
                )}
              </small>
            )}
            {privateBook?.note ? (
              <p className="network-prose">{privateBook.note}</p>
            ) : (
              <p className="muted">มีเพียงคุณที่เห็นบันทึกนี้</p>
            )}
            {lastPrivate && <Author entry={lastPrivate} />}
            {node.shared && <small>ทีมในรุ่นเห็นเฉพาะหัวข้อ พื้นที่ และชื่อคุณ</small>}
          </section>
        )}
    </>
  );
}
