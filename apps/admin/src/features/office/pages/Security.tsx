import { Disclosure } from "@/components/ui/Disclosure";
import { UnstyledButton } from "@mantine/core";
import { useState, useEffect, useRef } from "react";
import {
  Check,
  ChevronRight,
  KeyRound,
  ListChecks,
  LockKeyhole,
  Plus,
  ShieldCheck,
  UserRoundPlus,
} from "lucide-react";
import type { Account, GrantRow } from "@c2t/types/office";
import {
  useOffice,
  label,
  byId,
  fullDate,
  dateTime,
  reason,
  future,
  languageField,
  type Field,
} from "../lib/context";
import { actionLabels, links } from "../lib/navigation";
import { useActions } from "../lib/work";
import {
  Header,
  Button,
  Badge,
  DetailLine,
  Empty,
  Name,
  Tabs,
  SearchBox,
} from "../components/Controls";
import { List } from "../components/List";

export function Staff() {
  const { d, go, can, q, patch } = useOffice();
  const { simple } = useActions();
  const account = byId(d.accounts, q.id);
  const canManage = (r: Account) => r.id !== d.context.id && !r.protected;
  const title = (r: string) => d.matrix.find((m) => m.role === r)?.title || r;
  function change(a: Account) {
    simple(
      a.enabled ? "staff.suspend" : "staff.restore",
      {
        title: (a.enabled ? "พักบัญชี " : "เปิดบัญชี ") + a.name,
        note: a.enabled
          ? "สิ้นสุดทุกเซสชันและทุกสิทธิ์ของบุคคลนี้ในทุกรุ่น งานโทรและเคสจะกลับให้หัวหน้าทีมรับช่วง ดีลเปิดจะรอเจ้าของใหม่"
          : "การคืนบัญชีจะไม่คืนสิทธิ์เดิมโดยอัตโนมัติ",
        danger: a.enabled,
        fields: [reason],
        submit: a.enabled ? "พักบัญชีและคืนคิว" : "คืนบัญชี",
      },
      { id: a.id },
    );
  }
  if (account)
    return (
      <>
        <Header back={{ ...q, id: undefined }} title={account.name}>
          <Badge value={account.enabled ? "active" : "revoked"}>
            {account.enabled ? "เปิดใช้งาน" : "พักบัญชี"}
          </Badge>
          {canManage(account) && (
            <Button onClick={() => change(account)}>
              {account.enabled ? "พักบัญชี" : "เปิดอีกครั้ง"}
            </Button>
          )}
        </Header>
        <div className="scroll-page">
          <div className="readable">
            <DetailLine name="บัญชี" value={account.contact} />
            <DetailLine
              name="บทบาทรุ่นนี้"
              value={account.roles.map(title).join(", ") || "ยังไม่มีสิทธิ์ในรุ่นนี้"}
            />
            <EffectiveAccess account={account} />
            <div className="section-head spaced">
              <h2>คำขอและประวัติสิทธิ์ในรุ่นนี้</h2>
              <Button
                icon={KeyRound}
                onClick={() => go({ view: "permissions", query: account.name })}
              >
                ดูคำขอ
              </Button>
            </div>
            {d.grants
              .filter((g) => g.user === account.id)
              .map((g) => (
                <UnstyledButton
                  className="line-row"
                  key={g.id}
                  onClick={() => go({ view: "permissions", id: g.id })}
                >
                  <span>
                    {title(g.role)} · {g.team || "ประจำรุ่น"}
                  </span>
                  <Badge value={g.state} />
                  <ChevronRight size={15} />
                </UnstyledButton>
              ))}
            {!d.grants.some((g) => g.user === account.id) && (
              <Empty
                title={
                  canManage(account) ? "ไม่มีประวัติสิทธิ์ในรุ่นนี้" : "บัญชีขอบเขตพิเศษ"
                }
                hint={
                  canManage(account)
                    ? "ให้หัวหน้าทีมส่งคำขอจากหน้าบทบาทและสิทธิ์"
                    : undefined
                }
              />
            )}
          </div>
        </div>
      </>
    );
  return (
    <>
      <Header>
        {can("staff.create") && (
          <Button
            kind="primary"
            icon={UserRoundPlus}
            onClick={() =>
              simple("staff.create", {
                title: "สร้างบัญชีเจ้าหน้าที่",
                note:
                  d.context.role === "X"
                    ? "เลือกหน้าที่เพื่อให้เข้าใช้รุ่นนี้ได้ทันที เว้นว่างเพื่อสร้างเฉพาะบัญชี"
                    : "บัญชีใหม่ยังเข้าถึงข้อมูลไม่ได้จนกว่าจะผ่านกระบวนการขอสิทธิ์",
                fields: [
                  { key: "name", label: "ชื่อเจ้าหน้าที่" },
                  { key: "contact", label: "อีเมล", type: "email" },
                  ...(d.context.role === "X"
                    ? [
                        {
                          key: "role",
                          label: "หน้าที่ในรุ่นนี้",
                          type: "select" as const,
                          optional: true,
                          options: [
                            { value: "R", label: "RM · ดูแลสมาชิก" },
                            { value: "B", label: "BD · งานที่ได้รับ" },
                            { value: "D", label: "ผู้บริหารหลักสูตร" },
                            { value: "P", label: "เจ้าหน้าที่หลักสูตร" },
                          ],
                        },
                        {
                          key: "backup",
                          label: "มอบหมาย Root สำรองตามอีเมลที่ตั้งไว้ (เว้นหน้าที่ว่าง)",
                          type: "check" as const,
                          optional: true,
                        },
                      ]
                    : []),
                ],
                submit: "สร้างบัญชี",
              })
            }
          >
            เพิ่มเจ้าหน้าที่
          </Button>
        )}
      </Header>
      <List<Account>
        rows={d.accounts}
        columns={[
          {
            id: "name",
            name: "เจ้าหน้าที่",
            width: 178,
            value: (a) => a.name,
            cell: (a) => <Name value={a.name} />,
          },
          {
            id: "contact",
            name: "อีเมล",
            width: 190,
            value: (a) => a.contact,
            cell: (a) => a.contact,
          },
          {
            id: "roles",
            name: "บทบาทในรุ่นนี้",
            width: 174,
            value: (a) => a.roles.map(title).join(" "),
            cell: (a) => a.roles.map(title).join(", ") || "ยังไม่มีสิทธิ์ในรุ่นนี้",
          },
          {
            id: "state",
            name: "สถานะ",
            width: 116,
            value: (a) => Number(a.enabled),
            cell: (a) => (
              <Badge value={a.enabled ? "active" : "revoked"}>
                {a.enabled ? "เปิดใช้งาน" : "พักบัญชี"}
              </Badge>
            ),
          },
          {
            id: "manage",
            name: "จัดการ",
            right: true,
            width: 123,
            cell: (a) =>
              canManage(a) ? (
                <Button kind="flat" onClick={() => change(a)}>
                  {a.enabled ? "พักบัญชี" : "เปิดอีกครั้ง"}
                </Button>
              ) : (
                <span className="muted">
                  {a.id === d.context.id ? "บัญชีของคุณ" : "จำกัดสิทธิ์"}
                </span>
              ),
          },
        ]}
        filters={[
          { id: "active", name: "เปิดใช้", match: (a) => a.enabled },
          { id: "disabled", name: "พักบัญชี", match: (a) => !a.enabled },
          {
            id: "empty",
            name: "ยังไม่มีสิทธิ์",
            match: (a) => !a.roles.length && canManage(a),
          },
        ]}
        onOpen={(a) => patch({ id: a.id })}
      />
    </>
  );
}
export function Permissions() {
  const { d, q, patch, can, go } = useOffice();
  const { simple } = useActions();
  const selected = byId(d.grants, q.id);
  const title = (r: string) => d.matrix.find((m) => m.role === r)?.title || r;
  function request(previous?: GrantRow) {
    const scopes = d.matrix.filter(
      (x) =>
        !["Y", "X", "M"].includes(x.role) &&
        (d.context.role !== "H" || ["R", "C"].includes(x.role)),
    );
    const fields: Field[] = [
      {
        key: "user",
        label: "เจ้าหน้าที่ผู้รับสิทธิ์",
        type: "select",
        options: d.accounts
          .filter((a) => a.enabled && a.id !== d.context.id && !a.protected)
          .map((a) => ({ label: a.name, value: a.id })),
      },
      {
        key: "role",
        label: "บทบาท",
        type: "select",
        options: scopes.map((x) => ({ label: x.title, value: x.role })),
      },
      {
        key: "scope",
        label: "ขอบเขต",
        render: (v) => (
          <>
            <DetailLine
              name="สิทธิ์เดิมในรุ่น"
              value={
                byId(d.accounts, String(v.user))?.roles.map(title).join(", ") ||
                "—"
              }
            />
            <div className="muted">
              {scopes.find((x) => x.role === v.role)?.description}
            </div>
          </>
        ),
      },
      {
        key: "team",
        label: "ทีม",
        type: "select",
        when: (v) => ["C", "R", "H"].includes(String(v.role)),
        options: [
          { value: "main", label: "ทีมหลัก" },
          { value: "west", label: "ทีมตะวันตก" },
        ].filter((x) => d.context.role !== "H" || x.value === d.context.team),
      },
      { ...languageField, when: (v) => v.role === "C" },
      {
        key: "task",
        label: "งานที่มอบหมาย",
        type: "select",
        options: d.meetings
          .filter((x) => x.state !== "cancelled" && x.state !== "draft")
          .map((t) => ({ value: t.id, label: t.title })),
        when: (v) => v.role === "E",
      },
      {
        key: "from",
        label: "เริ่มใช้ (เว้นว่างเพื่อเริ่มทันที)",
        optional: true,
        half: true,
        type: "time",
      },
      { key: "until", half: true, label: "สิ้นสุดสิทธิ์ (เวลาไทย)", type: "time" },
      reason,
    ];
    simple(
      "grant.request",
      {
        title: "ขอสิทธิ์เจ้าหน้าที่ · รุ่น " + d.cohort.number,
        fields,
        initial: {
          until: future(90 * 24),
          team: d.context.team || "main",
          language: "zh",
          role: "R",
          ...(previous
            ? {
                user: previous.user,
                role: previous.role,
                language: previous.language,
                team: previous.team,
                task: previous.task,
                reason: previous.reason,
              }
            : {}),
        },
        review: (v) => (
          <>
            <DetailLine
              name="ผู้รับ"
              value={byId(d.accounts, String(v.user))?.name}
            />
            <DetailLine name="บทบาท" value={title(String(v.role))} />
            <DetailLine
              name="ขอบเขต"
              value={v.role === "S" ? "ทั้งระบบ" : "รุ่น " + d.cohort.number}
            />
            <DetailLine
              name="เริ่มใช้"
              value={v.from ? dateTime(String(v.from)) : "เมื่อลงสิทธิ์"}
            />
            <DetailLine name="สิ้นสุด" value={dateTime(String(v.until))} />
            <p>Root Admin พิจารณาก่อนให้ Tech Admin ลงสิทธิ์</p>
          </>
        ),
        submit: "ส่งคำขอ",
      },
      {},
      (id) => go({ view: "permissions", id }),
    );
  }
  const decide = (g: GrantRow, action: string, approve = false) => {
    const name =
      action === "grant.review"
        ? approve
          ? "อนุมัติ"
          : "ส่งกลับ"
        : action === "grant.apply"
          ? "ลงสิทธิ์"
          : "ถอนสิทธิ์";
    simple(
      action,
      {
        title: name + " · " + g.name,
        note:
          title(g.role) +
          " · " +
          (g.role === "S" ? "ทั้งระบบ" : "รุ่น " + d.cohort.number) +
          "\n" +
          g.reason,
        fields: [
          {
            ...reason,
            label: action === "grant.apply" ? "หลักฐานการลงสิทธิ์" : "เหตุผล",
          },
        ],
        danger: action === "grant.revoke",
        submit: name,
      },
      { id: g.id, approve },
    );
  };
  if (selected) {
    const g = selected;
    return (
      <>
        <Header title={g.name} back={{ ...q, id: undefined }}>
          <Badge value={g.state} />
          {can("grant.request") &&
            g.state === "rejected" &&
            g.requesterId === d.context.id && (
              <Button kind="primary" onClick={() => request(g)}>
                แก้ไขและขอใหม่
              </Button>
            )}
          {can("grant.review") &&
            g.state === "requested" &&
            g.requesterId !== d.context.id &&
            g.user !== d.context.id && (
              <>
                <Button onClick={() => decide(g, "grant.review")}>ส่งกลับ</Button>
                <Button
                  kind="primary"
                  icon={Check}
                  onClick={() => decide(g, "grant.review", true)}
                >
                  อนุมัติ
                </Button>
              </>
            )}
          {can("grant.apply") &&
            g.state === "approved" &&
            g.reviewerId !== d.context.id &&
            g.requesterId !== d.context.id &&
            g.user !== d.context.id && (
              <Button
                kind="primary"
                icon={KeyRound}
                onClick={() => decide(g, "grant.apply")}
              >
                ลงสิทธิ์
              </Button>
            )}
          {can("grant.revoke") &&
            g.state === "active" &&
            g.user !== d.context.id && (
              <Button onClick={() => decide(g, "grant.revoke")}>ถอนสิทธิ์</Button>
            )}
        </Header>
        <div className="detail">
          <div className="detail-main">
            <div className="scroll-page">
              <div className="readable">
                <div className="section-head">
                  <h2>{title(g.role)}</h2>
                  <small>{fullDate(g.from)}</small>
                </div>
                <DetailLine
                  name="ขอบเขต"
                  value={g.role === "S" ? "ทั้งระบบ" : "รุ่น " + d.cohort.number}
                />
                {g.team && <DetailLine name="ทีม" value={g.team} />}
                {g.language && (
                  <DetailLine name="คิวภาษา" value={label(g.language)} />
                )}
                {g.task && (
                  <DetailLine
                    name="กิจกรรม"
                    value={byId(d.meetings, g.task)?.title || g.task}
                  />
                )}
                <DetailLine name="สิ้นสุด" value={dateTime(g.until)} />
                <DetailLine name="เหตุผล" value={g.reason} />
                <h2 className="spaced">การอนุมัติ</h2>
                <DetailLine name="ผู้ขอ" value={g.requester || "ตั้งต้น"} />
                <DetailLine name="ผู้พิจารณา" value={g.reviewer} />
                <DetailLine name="ผู้ลงสิทธิ์" value={g.appliedBy} />
                <DetailLine name="เริ่มใช้" value={dateTime(g.from)} />
                <DetailLine name="หลักฐาน" value={g.evidence} />
                <p className="muted spaced">
                  {g.state === "requested"
                    ? "รอ Root Admin ที่ไม่ใช่ผู้ขอหรือผู้รับสิทธิ์พิจารณา"
                    : g.state === "approved"
                      ? "อนุมัติแล้ว รอ Tech Admin ลงสิทธิ์ตามขอบเขต"
                      : ""}
                </p>
              </div>
            </div>
          </div>
          <aside className="inspector">
            <section>
              <h3>สิ่งที่เข้าถึงได้</h3>
              <p>{d.matrix.find((x) => x.role === g.role)?.description}</p>
              <Button
                kind="flat"
                onClick={() =>
                  go({ view: "permissions", tab: "matrix", filter: g.role })
                }
              >
                ดูรายการสิทธิ์
                <ChevronRight size={13} />
              </Button>
            </section>
          </aside>
        </div>
      </>
    );
  }
  return (
    <>
      <Header>
        {can("grant.request") && (
          <Button kind="primary" icon={Plus} onClick={() => request()}>
            ขอสิทธิ์
          </Button>
        )}
      </Header>
      <Tabs
        active={q.tab ?? "requests"}
        onChange={(tab) =>
          patch({ tab, query: undefined, filter: undefined, sort: undefined })
        }
        tabs={[
          { id: "requests", label: "คำขอและสิทธิ์", icon: KeyRound },
          { id: "matrix", label: "ขอบเขตแต่ละบทบาท", icon: ShieldCheck },
          { id: "catalogue", label: "รหัสสิทธิ์ระบบเดิม", icon: ListChecks },
        ]}
      />
      {q.tab === "matrix" ? (
        <Matrix />
      ) : q.tab === "catalogue" ? (
        <List
          rows={d.catalogue.map((r) => ({ ...r, id: r.key }))}
          columns={[
            {
              id: "key",
              name: "รหัสอ้างอิง",
              width: 100,
              value: (r) => r.key,
              cell: (r) => r.key,
            },
            {
              id: "title",
              name: "งานที่ทำได้",
              width: 220,
              value: (r) => r.title,
              cell: (r) => r.title,
            },
            {
              id: "roles",
              name: "รหัสขอบเขตเดิม",
              width: 148,
              value: (r) => r.roles,
              cell: (r) => r.roles,
            },
            {
              id: "description",
              name: "เงื่อนไข",
              width: 395,
              value: (r) => r.description,
              cell: (r) => r.description,
            },
          ]}
        />
      ) : (
        <List<GrantRow>
          rows={d.grants}
          placeholder="ค้นหาเจ้าหน้าที่หรือบทบาท"
          filters={[
            "requested",
            "approved",
            "active",
            "rejected",
            "revoked",
          ].map((id) => ({
            id,
            name: label(id),
            match: (r) => r.state === id,
          }))}
          columns={[
            {
              id: "name",
              name: "เจ้าหน้าที่",
              width: 180,
              value: (g) => g.name,
              cell: (g) => <Name value={g.name} />,
            },
            {
              id: "role",
              name: "บทบาท",
              width: 173,
              value: (g) => title(g.role),
              cell: (g) => title(g.role),
            },
            {
              id: "status",
              name: "สถานะ",
              width: 138,
              value: (g) => g.state,
              cell: (g) => (
                <Badge value={g.state}>
                  {g.state === "approved" ? "รอลงสิทธิ์" : label(g.state)}
                </Badge>
              ),
            },
            {
              id: "scope",
              name: "ขอบเขต",
              width: 132,
              value: (g) => g.team || g.task,
              cell: (g) =>
                g.role === "S"
                  ? "ระบบ"
                  : g.task
                    ? byId(d.meetings, g.task)?.title || "เฉพาะงาน"
                    : g.team
                      ? (g.team === "main" ? "ทีมหลัก" : "ทีมตะวันตก") +
                        (g.language ? " · " + label(g.language) : "")
                      : "รุ่น " + d.cohort.number,
            },
            {
              id: "requester",
              name: "ผู้ขอ",
              value: (g) => g.requester,
              cell: (g) => g.requester || "ตั้งต้น",
            },
            {
              id: "until",
              name: "สิ้นสุด",
              value: (g) => g.until,
              cell: (g) => fullDate(g.until),
            },
          ]}
          onOpen={(g) => patch({ id: g.id })}
          empty="ไม่มีคำขอสิทธิ์ที่คุณรับผิดชอบ"
        />
      )}
    </>
  );
}
function Matrix() {
  const { d, q, patch } = useOffice();
  const [term, set] = useState("");
  const role =
    d.matrix.find((p) => p.role === q.filter) ??
    d.matrix.find((p) => p.role === d.context.role)!;
  const roster = useRef<HTMLElement>(null);
  useEffect(() => {
    roster.current
      ?.querySelector(".selected")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [role.role]);
  const record = (action: string) => actionLabels[action] ?? action;
  const matches = (key: string) =>
    record(key).toLowerCase().includes(term.toLowerCase()) ||
    key.includes(term.toLowerCase());
  const commands = [...new Set(d.matrix.flatMap((g) => g.actions))].filter(
    matches,
  );
  const rows = commands.filter((k) => role.actions.includes(k));
  const outside = commands.filter((k) => !role.actions.includes(k));
  return (
    <div className="matrix">
      <aside ref={roster}>
        {d.matrix.map((g) => (
          <UnstyledButton
            className={g.role === role.role ? "selected" : ""}
            key={g.role}
            onClick={() => patch({ filter: g.role })}
          >
            <span>{g.title}</span>
            <small>{g.actions.length}</small>
          </UnstyledButton>
        ))}
      </aside>
      <div className="scroll-page">
        <div className="readable">
          <div className="section-head">
            <h2>{role.title}</h2>
            <SearchBox placeholder="ค้นหาคำสั่ง" value={term} onChange={set} />
          </div>
          <p className="muted">{role.description}</p>
          <h3 className="spaced">เปิดดูได้ {role.pages.length} เมนู</h3>
          <p>{role.pages.map((p) => links[p][0]).join(" · ")}</p>
          {[
            [true, rows],
            [false, outside],
          ].map(([enabled, actions]) => (
            <Disclosure
              key={String(enabled)}
              open={!!enabled || !!term}
              summary={
                <>
                  {enabled ? "ทำได้ในขอบเขตที่มอบหมาย" : "ไม่มีสิทธิ์ทำ"} ·{" "}
                  {(actions as string[]).length}
                </>
              }
            >
              {(actions as string[]).map((k) => (
                <div className="line-row" key={k}>
                  <span>{record(k)}</span>
                  <small>{k}</small>
                  {enabled ? <Check size={14} /> : <LockKeyhole size={14} />}
                </div>
              ))}
            </Disclosure>
          ))}
        </div>
      </div>
    </div>
  );
}
export function Audit() {
  const { d, edit } = useOffice();
  return (
    <>
      <Header />
      <List
        rows={d.audit}
        placeholder="ค้นหาคำสั่งหรือผู้ทำรายการ"
        columns={[
          {
            id: "action",
            name: "การกระทำ",
            width: 194,
            value: (h) => actionLabels[h.action] ?? h.action,
            cell: (h) => actionLabels[h.action] ?? h.action,
          },
          {
            id: "who",
            name: "เจ้าหน้าที่",
            width: 158,
            value: (h) => h.who,
            cell: (h) => <Name value={h.who} />,
          },
          {
            id: "role",
            name: "บทบาท",
            width: 152,
            value: (h) => h.role,
            cell: (h) =>
              d.matrix.find((x) => x.role === h.role)?.title || h.role,
          },
          {
            id: "at",
            name: "วันเวลา",
            width: 134,
            value: (h) => h.at,
            cell: (h) => dateTime(h.at),
          },
          {
            id: "reason",
            name: "เหตุผล",
            width: 211,
            value: (h) => h.reason,
            cell: (h) => h.reason || "—",
          },
        ]}
        onOpen={(h) =>
          edit({
            title: actionLabels[h.action] ?? h.action,
            note: (
              <>
                <DetailLine name="ผู้กระทำ" value={h.who} />
                <DetailLine name="รหัสรายการ" value={h.item} />
                <DetailLine name="เวลา" value={dateTime(h.at)} />
                <DetailLine name="เหตุผล" value={h.reason} />
              </>
            ),
            submit: "ปิด",
            save: () => true,
          })
        }
        empty="ยังไม่มีประวัติคำสั่งในขอบเขตนี้"
      />
    </>
  );
}

function EffectiveAccess({ account }: { account: Account }) {
  const { d, go } = useOffice();
  const scopes = account.scopes || [];
  return (
    <>
      <div className="section-head spaced">
        <h2>สิทธิ์ที่ใช้ได้ขณะนี้</h2>
      </div>
      {account.enabled ? (
        scopes.length > 0 ? (
          scopes.map((s) => {
            const selected = !s.cohort || s.cohort === d.cohort.id;
            const role = d.matrix.find((r) => r.role === s.role);
            const course = byId(d.courses, s.cohort);
            const staff = d.staff.find((t) => t.id === s.id);
            const tasks = d.tasks.filter(
              (j) => j.owner === s.id || j.offered === s.id,
            );
            const open = tasks.filter(
              (t) => !["done", "cancelled"].includes(t.state),
            );
            const members = d.people.filter(
              (m) => m.owner === s.id && m.status === "approved",
            );
            return (
              <Disclosure
                className="op-entry"
                open={selected}
                key={s.id}
                summary={
                  <>
                    <strong>
                      {course
                        ? "รุ่น " + course.number + " · " + course.label
                        : s.cohort
                          ? "ประจำรุ่น"
                          : "ทั้งระบบ"}{" "}
                      · {role?.title}
                    </strong>
                  </>
                }
              >
                <p>{role?.description}</p>
                <DetailLine
                  name="ช่วงมีสิทธิ์"
                  value={
                    dateTime(s.from) +
                    " – " +
                    (s.until ? dateTime(s.until) : "ไม่มีกำหนด")
                  }
                />
                <DetailLine
                  name="ขอบเขต"
                  value={
                    [s.team, s.language?.toUpperCase(), s.task]
                      .filter(Boolean)
                      .join(" · ") || "ตามบทบาท"
                  }
                />
                <DetailLine name="อนุมัติโดย" value={s.reviewer || "สิทธิ์เริ่มต้น"} />
                {staff?.shift && (
                  <DetailLine
                    name="ช่วงรับงาน"
                    value={
                      dateTime(staff.shift.from) +
                      " – " +
                      dateTime(staff.shift.until)
                    }
                  />
                )}
                {selected &&
                  d.context.role === "X" &&
                  ["R", "C"].includes(s.role) && (
                    <>
                      <DetailLine
                        name="สมาชิกประจำ / งานค้าง"
                        value={members.length + " คน / " + open.length + " งาน"}
                      />
                      {open.length > 0 && (
                        <Button
                          onClick={() => go({ view: "tasks", filter: s.id })}
                        >
                          ตรวจงานก่อนเปลี่ยนสิทธิ์
                        </Button>
                      )}
                      {tasks.some((j) => j.history.length > 1) && (
                        <Disclosure
                          className="op-entry"
                          summary={<> ประวัติการรับและโอนงาน </>}
                        >
                          {tasks
                            .filter((j) => j.history.length > 1)
                            .map((j) => (
                              <UnstyledButton
                                key={j.id}
                                className="line-row"
                                onClick={() => go({ view: "tasks", id: j.id })}
                              >
                                {j.name} · {j.history.at(-1)?.action}
                                <ChevronRight size={14} />
                              </UnstyledButton>
                            ))}
                        </Disclosure>
                      )}
                    </>
                  )}
                <Disclosure
                  className="op-entry"
                  summary={<> เมนูและคำสั่งที่อนุญาต </>}
                >
                  <p>{role?.pages.map((p) => links[p][0]).join(" · ")}</p>
                  <ul>
                    {role?.actions.map((k) => (
                      <li key={k}>{actionLabels[k] || k}</li>
                    ))}
                  </ul>
                </Disclosure>
                {selected && (
                  <Button
                    kind="flat"
                    onClick={() => go({ view: "permissions", id: s.id })}
                  >
                    เปิดประวัติสิทธิ์
                  </Button>
                )}
              </Disclosure>
            );
          })
        ) : (
          <p>
            {account.protected ? "ใช้สิทธิ์พิเศษตามขอบเขตบัญชี" : "ยังไม่มีสิทธิ์ที่ใช้งานได้"}
          </p>
        )
      ) : (
        <p>บัญชีถูกพักแล้ว เข้าระบบไม่ได้</p>
      )}
    </>
  );
}
