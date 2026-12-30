import { MaterialReview } from "../components/EventMaterials";
import { useEffect, useMemo, useState } from "react";
import { Checkbox, UnstyledButton } from "@mantine/core";

import { Send, Users, RotateCw } from "lucide-react";
import type {
  AudienceRow,
  Meeting,
  PublicationPreview,
} from "@c2t/types/office";
import { useOffice, fullDate, time, byId, dateTime } from "../lib/context";
import { api } from "../services/http";
import {
  Header,
  Button,
  Empty,
  Name,
  SearchBox,
  Pick,
  DetailLine,
} from "../components/Controls";

type Recipient = AudienceRow & { batches: number[] };
export function Publish({ meeting: e }: { meeting: Meeting }) {
  const { d, session, edit, run, go, busy } = useOffice();
  const proposal = d.assistantDrafts.some(
    (r) => r.kind === "event" && r.event === e.id,
  );
  const [other, choose] = useState<string[]>([]);
  const [excluded, exclude] = useState(new Set<string>());
  const [term, search] = useState("");
  const [quick, filter] = useState("all");
  const [refresh, retry] = useState(0);
  const [data, setData] = useState<{
    key: string;
    error?: string;
    preview?: PublicationPreview;
  }>();
  const group = byId(d.teams, e.target)?.name;
  const cohorts = d.courses.filter(
    (c) =>
      c.state !== "alumni" &&
      session.contexts.some(
        (g) =>
          g.role === d.context.role &&
          g.cohort === c.id &&
          g.actions.includes("event.publish"),
      ),
  );
  const scopes = useMemo(() => [d.cohort.id, ...other], [d.cohort.id, other]);
  const key = [e.id, d.version, d.context.grant, ...scopes, refresh].join("|");
  useEffect(() => {
    let live = true;
    api
      .audience(d.context, e.id, scopes)
      .then((preview) => {
        if (live) setData({ key, preview });
      })
      .catch((err: Error) => {
        if (live) setData({ key, error: err.message });
      });
    return () => {
      live = false;
    };
  }, [key, e.id, scopes, d.context]);
  const preview = data?.key === key ? data.preview : undefined;
  const error = data?.key === key ? data.error : undefined;
  const registrations = preview?.rows ?? [];
  const unique = new Map<string, Recipient>();
  for (const row of registrations) {
    const person = unique.get(row.member);
    if (person) person.batches.push(row.cohort);
    else unique.set(row.member, { ...row, batches: [row.cohort] });
  }
  const list = Array.from(unique.values());
  const duplicate = list.filter((x) => x.batches.length > 1);
  const picked = list.filter((p) => !excluded.has(p.member));
  const selected = registrations.filter((p) => !excluded.has(p.member));
  const missingScope = scopes.find(
    (scope) => !selected.some((row) => row.scope === scope),
  );
  const visible = list.filter(
    (p) =>
      (quick === "all" ||
        (quick === "missing" && !p.assigned) ||
        (quick === "unreachable" && !p.reachable) ||
        (quick === "duplicate" && p.batches.length > 1)) &&
      [p.name, p.student, p.code, p.ownerName, p.group].some((txt) =>
        txt.toLowerCase().includes(term.trim().toLowerCase()),
      ),
  );
  const count = visible.filter((p) => !excluded.has(p.member)).length;
  const noRM = picked.filter((p) => !p.assigned).length;
  const rootCover =
    noRM > 0 &&
    picked
      .filter((p) => !p.assigned)
      .every((p) => p.ownerName === "Root ดูแลอยู่");
  const noContact = picked.filter((p) => !p.reachable).length;
  function select(rows: Recipient[], add: boolean) {
    const next = new Set(excluded);
    for (const row of rows) {
      if (add) next.delete(row.member);
      else next.add(row.member);
    }
    exclude(next);
  }
  function confirm() {
    if (!preview || missingScope || !picked.length) return;
    edit({
      title: proposal ? "อนุมัติร่างกิจกรรมและส่งคำเชิญ" : "ยืนยันส่งคำเชิญ",
      size: 485,
      note: (
        <>
          <h3>{e.title}</h3>
          <p>
            {fullDate(e.starts)} · {time(e.starts)}–{time(e.ends)} น. ·{" "}
            {e.venue}
          </p>
          {(!!e.materialFiles?.length || e.material) && (
            <MaterialReview values={e} />
          )}
          {cohorts
            .filter((c) => scopes.includes(c.id))
            .map((c) => (
              <DetailLine
                key={c.id}
                name={"รุ่น " + c.number}
                value={
                  selected.filter((i) => i.scope === c.id).length + " ทะเบียน"
                }
              />
            ))}
          <p>
            ส่งในระบบให้สมาชิก {picked.length} คน คนละหนึ่งครั้ง
            {e.respond === false
              ? " · แจ้งเพื่อทราบเท่านั้น"
              : " พร้อมสร้างคิวติดตามคนที่ยังไม่ตอบ"}
          </p>
          {!!noRM && (
            <p>
              {rootCover
                ? "Root ดูแลสมาชิก " + noRM + " คน จนกว่าจะมอบหมาย RM"
                : "ยังไม่มี RM " + noRM + " คน ตรวจผู้ดูแลของแต่ละรุ่น"}
            </p>
          )}
          {!!noContact && <p>ไม่มีเบอร์ติดต่อ {noContact} คน ยังรับคำเชิญในระบบได้</p>}
          {e.remindAt && <p>เตือนผู้ที่ยังไม่ตอบ {dateTime(e.remindAt)} น.</p>}
          {e.respond !== false && (
            <p>
              RM เริ่มติดตาม
              {e.followUpAt && Date.parse(e.followUpAt) > Date.now()
                ? " " + dateTime(e.followUpAt) + " น."
                : "ทันทีหลังเผยแพร่"}
            </p>
          )}
        </>
      ),
      submit:
        (proposal ? "อนุมัติและเผยแพร่ให้ " : "เผยแพร่และส่ง ") +
        picked.length +
        " คน",
      save: async () => {
        const result = await run("event.publish", {
          event: e.id,
          cohorts: scopes,
          ids: selected.map((row) => row.id),
          fingerprint: preview.fingerprint,
        });
        if (result) go({ view: "invitations", event: e.id });
        else retry((i) => i + 1);
        return result;
      },
    });
  }
  return (
    <>
      <Header title="ผู้รับคำเชิญ" back={{ view: "schedule", id: e.id }}>
        <Button
          kind="primary"
          icon={Send}
          disabled={busy || !preview || !picked.length || !!missingScope}
          onClick={confirm}
        >
          ตรวจและส่ง {preview ? picked.length + " คน" : ""}
        </Button>
      </Header>
      <div className="publish-layout">
        <aside className="publish-options">
          <section>
            <h3>{e.title}</h3>
            <p>
              {fullDate(e.starts)} · {time(e.starts)}–{time(e.ends)} น.
            </p>
            <small>{e.venue}</small>
            {e.respond === false ? (
              <p>แจ้งเพื่อทราบเท่านั้น</p>
            ) : (
              e.capacity > 0 && <p>รับ {e.capacity} ที่นั่ง · เกินจำนวนเข้าคิวสำรอง</p>
            )}
          </section>
          <section>
            <h3>รุ่นที่เชิญ</h3>
            {cohorts.map((c) => {
              const owner = c.id === d.cohort.id;
              const checked = scopes.includes(c.id);
              return (
                <label className="scope-check" key={c.id}>
                  <Checkbox
                    aria-label={"รุ่น " + c.number}
                    size="xs"
                    checked={checked}
                    disabled={owner}
                    onChange={() =>
                      choose(
                        checked
                          ? other.filter((id) => id !== c.id)
                          : [...other, c.id],
                      )
                    }
                  />
                  <span>
                    รุ่น {c.number} · {c.label}
                    <small>
                      {owner ? (group || "ทั้งรุ่น") + " · รุ่นผู้จัด" : "ทั้งรุ่น"}
                      {preview && checked
                        ? " · " +
                          registrations.filter((row) => row.scope === c.id)
                            .length +
                          " คน"
                        : ""}
                    </small>
                  </span>
                </label>
              );
            })}
          </section>
          {preview && (
            <section>
              <h3>ส่งจริง {picked.length} คน</h3>
              <DetailLine name="ทะเบียนที่เลือก" value={selected.length} />
              <DetailLine
                name="รวมชื่อซ้ำแล้ว"
                value={selected.length - picked.length + " รายการ"}
              />
              {!!noRM && (
                <UnstyledButton
                  className="line-row"
                  onClick={() => {
                    search("");
                    filter("missing");
                  }}
                >
                  {rootCover ? "Root ดูแลอยู่" : "ยังไม่มี RM"} <b>{noRM} คน</b>
                </UnstyledButton>
              )}
              {!!noContact && (
                <UnstyledButton
                  className="line-row"
                  onClick={() => {
                    search("");
                    filter("unreachable");
                  }}
                >
                  ไม่มีเบอร์ติดต่อ <b>{noContact} คน</b>
                </UnstyledButton>
              )}
              {duplicate.length > 0 && (
                <p>สมาชิกซ้ำจะได้รับคำเชิญครั้งเดียว โดยให้ RM จากรุ่นผู้จัดติดตามก่อน</p>
              )}
              {missingScope && (
                <p role="alert">
                  กรุณาเลือกผู้รับในรุ่น {byId(cohorts, missingScope)?.number} อย่างน้อย
                  1 คน หรือเอารุ่นนี้ออก
                </p>
              )}
            </section>
          )}
        </aside>
        <div className="publish-roster">
          <div className="toolbar">
            <SearchBox
              value={term}
              onChange={search}
              placeholder="ค้นหาชื่อ รหัส กลุ่ม หรือ RM"
            />
            <Pick
              label="กรองรายชื่อ"
              width={158}
              value={quick}
              onChange={filter}
              options={[
                { value: "all", label: "ทุกคน (" + list.length + ")" },
                {
                  value: "duplicate",
                  label: "หลายรุ่น (" + duplicate.length + ")",
                },
                {
                  value: "missing",
                  label: rootCover ? "Root ดูแลอยู่" : "ยังไม่มี RM",
                },
                { value: "unreachable", label: "ไม่มีเบอร์ติดต่อ" },
              ]}
            />
          </div>
          {error ? (
            <Empty
              title="โหลดรายชื่อไม่ได้"
              hint={error}
              action={
                <Button icon={RotateCw} onClick={() => retry((i) => i + 1)}>
                  ลองอีกครั้ง
                </Button>
              }
            />
          ) : !preview ? (
            <Empty title="กำลังตรวจสมาชิกซ้ำ…" />
          ) : !visible.length ? (
            <Empty
              icon={Users}
              title={list.length ? "ไม่พบชื่อที่ตรงกัน" : "ยังไม่มีผู้เรียนที่ได้รับอนุมัติ"}
              action={
                list.length > 0 ? (
                  <Button
                    onClick={() => {
                      search("");
                      filter("all");
                    }}
                  >
                    ล้างตัวกรอง
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid-scroll">
              <label className="publish-row check-all">
                <Checkbox
                  aria-label="เลือกทั้งหมดตามตัวกรอง"
                  size="xs"
                  checked={count === visible.length}
                  indeterminate={count > 0 && count < visible.length}
                  onChange={() => select(visible, count !== visible.length)}
                />
                <span>
                  ผู้รับ ({count}/{visible.length})
                </span>
                <span>รุ่น</span>
                <span>กลุ่ม</span>
                <span>{e.respond === false ? "ผู้ดูแล" : "RM ผู้ติดตาม"}</span>
              </label>
              {visible.map((p) => (
                <label className="publish-row" key={p.member}>
                  <Checkbox
                    size="xs"
                    aria-label={"เชิญ " + p.name}
                    checked={!excluded.has(p.member)}
                    onChange={() => select([p], excluded.has(p.member))}
                  />
                  <Name value={p.name} secondary={p.code || p.student} />
                  <span>{p.batches.join(", ")}</span>
                  <span>{p.group || "—"}</span>
                  <span>{p.ownerName || "รอมอบหมาย"}</span>
                </label>
              ))}
            </div>
          )}
          {preview && (
            <footer className="pager">
              <span>
                เลือก {picked.length} จาก {list.length} คน
              </span>
              <Button
                kind="flat"
                disabled={!excluded.size}
                onClick={() => exclude(new Set())}
              >
                เลือกกลับทั้งหมด
              </Button>
            </footer>
          )}
        </div>
      </div>
    </>
  );
}
