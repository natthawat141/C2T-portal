import { useState } from "react";
import {
  Modal,
  Select,
  UnstyledButton,
  TextInput,
  Checkbox,
  Button as MantineButton,
} from "@mantine/core";

import { Search, UsersRound, ArrowRight, CheckCircle2 } from "lucide-react";
import {
  type Room,
  type Owner,
  type Person,
  people,
  bucket,
  format,
} from "./model";
import { Portrait, Status } from "./Details";

type Filter = "waiting" | "yes" | "no" | "failed" | "all" | "review";
export function Lead({
  room,
  now,
  delegate,
  open,
  cohort,
  suspended,
  stopped,
}: {
  stopped: boolean;
  cohort: number;
  suspended?: Owner;
  room: Room;
  now: string;
  delegate: (ids: string[], owner: Owner, expected: string) => string;
  open: (p: Person) => void;
}) {
  const [filter, setFilter] = useState<Filter>("waiting");
  const [later, setLater] = useState(false);
  const [term, setTerm] = useState("");
  const [ids, select] = useState<string[]>([]);
  const [to, setTo] = useState<Owner>(suspended === "nan" ? "pim" : "nan");
  const [check, setCheck] = useState("");
  const [receipt, setReceipt] = useState("");
  const members = room.members;
  const counts: Record<Filter, string> = {
    all: "เชิญทั้งหมด",
    yes: "มา",
    no: "ไม่มา",
    waiting: "ยังไม่ตอบ",
    failed: "ส่งไม่ถึง",
    review: "รอตรวจ",
  };
  const match = (p: Person, f: Filter) =>
    f === "all" ||
    (f === "review" ? p.review : f === "failed" ? !p.sent : p.answer === f);
  const waiting = members.filter((p) => p.answer === "waiting");
  const rows = members.filter(
    (p) =>
      match(p, filter) &&
      (filter !== "waiting" || bucket(p, now) === (later ? "later" : "now")) &&
      [p.name, p.member, p.phone]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  const eligible = (p: Person) =>
    bucket(p, now) === "now" && !p.claim && !stopped;
  const valid = rows.filter(eligible);
  const chosen = members.filter((p) => ids.includes(p.id));
  const accepted = chosen.filter(eligible);
  const signature = JSON.stringify(
    accepted.map((p) => [p.id, p.rev, p.assigned, eligible(p)]),
  );
  function clear(f: Filter) {
    setFilter(f);
    select([]);
    setLater(false);
    setTerm("");
    setReceipt("");
  }
  return (
    <section className="lead">
      <h1>
        รายชื่อประจำกิจกรรม <small>· RM Lead</small>
      </h1>
      <div className="metrics">
        {(Object.keys(counts) as Filter[]).map((f) => (
          <UnstyledButton
            key={f}
            onClick={() => clear(f)}
            aria-pressed={filter === f}
          >
            {counts[f]}
            <strong>{members.filter((p) => match(p, f)).length}</strong>
          </UnstyledButton>
        ))}
      </div>
      <div className="line wrap leadBar">
        {filter === "waiting" && (
          <div className="choice twoChoice">
            {[false, true].map((l) => (
              <MantineButton
                variant="default"
                key={String(l)}
                aria-pressed={l === later}
                onClick={() => {
                  setLater(l);
                  select([]);
                }}
              >
                {l ? "นัดไว้ภายหลัง" : "ถึงเวลาตาม"}{" "}
                {
                  waiting.filter(
                    (p) => bucket(p, now) === (l ? "later" : "now"),
                  ).length
                }
              </MantineButton>
            ))}
          </div>
        )}
        <div className="search">
          <Search size={17} />
          <TextInput
            variant="unstyled"
            className="admin-field"
            value={term}
            onChange={(e) => {
              setTerm(e.target.value);
              select([]);
            }}
            placeholder="ค้นหาชื่อหรือรหัส"
          />
        </div>
      </div>
      {receipt && (
        <div className="notice success" role="status">
          <CheckCircle2 size={17} />
          {receipt}
        </div>
      )}
      <div className="line wrap leadActions">
        <label className="tick">
          <Checkbox
            type="checkbox"
            checked={!!valid.length && valid.every((p) => ids.includes(p.id))}
            disabled={!valid.length}
            onChange={(e) =>
              select(e.target.checked ? valid.map((p) => p.id) : [])
            }
          />
          เลือกงานถึงเวลาทั้งหมด {valid.length} คน
        </label>
        {ids.length > 0 && (
          <MantineButton
            className="primary"
            onClick={() => setCheck(signature)}
          >
            ตรวจการมอบหมาย ({ids.length}) <ArrowRight size={15} />
          </MantineButton>
        )}
      </div>
      <div className="leadList">
        <div className="leadRow leadHeader">
          <span />
          <span>สมาชิก</span>
          <span>การเข้าร่วม</span>
          <span>การติดตาม</span>
          <span>คำเชิญ</span>
          <span>ผู้รับงาน</span>
        </div>
        {rows.map((p) => (
          <div key={p.id} className="leadRow leadRecord">
            <Checkbox
              type="checkbox"
              aria-label={"เลือก " + p.name}
              disabled={!eligible(p)}
              checked={ids.includes(p.id)}
              onChange={(e) =>
                select(
                  e.target.checked
                    ? [...ids, p.id]
                    : ids.filter((x) => x !== p.id),
                )
              }
            />
            <UnstyledButton className="inline" onClick={() => open(p)}>
              <Portrait p={p} />
              <div>
                <strong>{p.name}</strong>
                <small>
                  {p.member} · {p.lang}
                </small>
                <small>สะดวก {p.available}</small>
              </div>
            </UnstyledButton>
            <Status answer={p.answer} />
            <div>
              {p.review
                ? "หัวหน้าตรวจ"
                : p.claim
                  ? "กำลังติดต่อ"
                  : p.due
                    ? p.reason
                    : "ตอบแล้ว"}
              <small>{format(p.due, now) || p.via}</small>
            </div>
            <span className={p.sent ? "muted" : "warnText"}>
              {p.sent ? "ส่งถึง" : "ส่งไม่ถึง"}
            </span>
            <div>
              {" "}
              {people[p.assigned]} <small>RM หลัก · {people[p.owner]}</small>
            </div>
          </div>
        ))}
        {!rows.length && <p>ไม่มีรายชื่อตามเงื่อนไข</p>}
      </div>
      <Modal
        title="ตรวจการมอบหมาย"
        opened={!!check}
        onClose={() => setCheck("")}
        size="md"
      >
        <p>
          รุ่น {cohort} · {room.title} · {room.day}
        </p>
        <p className="meta">มอบหมายเฉพาะงานโทร · RM หลักยังเป็นคนเดิม</p>
        <Select
          label="มอบให้"
          data={["pim", "nan"]
            .filter((o) => o !== suspended)
            .map((o) => ({ label: people[o as Owner], value: o }))}
          value={to}
          onChange={(v) => setTo(v as Owner)}
          allowDeselect={false}
        />
        <div className="reviewNames">
          {chosen.map((p) => (
            <div className="line" key={p.id}>
              <span>{p.name}</span>
              <small>
                {!eligible(p)
                  ? "ข้าม · ไม่อยู่ในคิวแล้ว"
                  : p.assigned === to
                    ? "เจ้าของเดิม"
                    : people[p.assigned] + " → " + people[to]}
              </small>
            </div>
          ))}
        </div>
        {check !== signature && (
          <div className="notice">ข้อมูลเปลี่ยน กรุณาตรวจชุดใหม่</div>
        )}
        <MantineButton
          className="primary"
          disabled={!accepted.length || to === suspended}
          onClick={() => {
            if (check !== signature) {
              setCheck(signature);
              return;
            }
            const msg = delegate(
              accepted.map((p) => p.id),
              to,
              signature,
            );
            if (msg) {
              setReceipt(msg);
              select([]);
              setCheck("");
            }
          }}
        >
          <UsersRound size={17} />
          {check !== signature
            ? "ตรวจอีกครั้ง"
            : "ยืนยันมอบหมาย " + accepted.length + " งาน"}
        </MantineButton>
      </Modal>
    </section>
  );
}
