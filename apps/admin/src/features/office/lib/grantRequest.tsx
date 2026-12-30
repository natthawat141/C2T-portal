import type { GrantRow, OfficeData } from "@c2t/types/office";
import { Alert, Stack } from "@mantine/core";
import { SupervisorScope } from "../components/SupervisorScope";
import { AdminSelect } from "@/components/ui/AdminSelect";
import {
  byId,
  dateTime,
  future,
  languageField,
  reason,
  useOffice,
  type Field,
} from "./context";
import { useActions } from "./work";
import { DetailLine } from "../components/Controls";

export const grantTeamName = (team: string) =>
  team === "main" ? "ทีมหลัก (main)" : team === "west" ? "ทีมตะวันตก (west)" : team;

function teamOptions(d: OfficeData) {
  const names =
    d.context.role === "H"
      ? new Set([d.context.team])
      : new Set([
          "main",
          "west",
          ...d.staff.map((s) => s.team),
          ...d.grants.map((g) => g.team),
        ]);
  return Array.from(names)
    .filter((id): id is string => !!id)
    .map((value) => {
      const managers = d.staff
        .filter((person) => person.team === value && person.role === "H")
        .map((s) => s.name);
      const detail = managers.length ? " · " + managers.join(", ") : "";
      return { value, label: grantTeamName(value) + detail };
    });
}

function approvalPath(d: OfficeData, user?: string) {
  if (d.context.role === "X") {
    const other = d.accounts.filter(
      (a) => a.enabled && a.id !== user && a.id !== d.context.id,
    );
    const reviewers = other.filter((a) => a.roles.includes("X"));
    if (!reviewers.length)
      return "ยังไม่มี Root Admin คนอื่นอนุมัติคำขอนี้ได้ ให้หัวหน้า RM ที่ดูแลทั้งรุ่น หรือ Programme Admin เป็นผู้ขอ เพื่อให้คุณตรวจได้ แล้วให้ Tech Admin ลงสิทธิ์";
    if (
      !reviewers.some((r) =>
        other.some(
          (a) =>
            a.id !== r.id &&
            a.roles.some((role) => role === "S" || role === "X"),
        ),
      )
    )
      return "มีผู้อนุมัติแล้ว แต่ยังขาด Tech Admin หรือ Root Admin อีกคนเพื่อลงสิทธิ์ ผู้ขอและผู้อนุมัติลงสิทธิ์เองไม่ได้";
  }
  return "Root Admin พิจารณา แล้วให้ Tech Admin หรือ Root Admin ลงสิทธิ์ ผู้ขอ ผู้รับ ผู้อนุมัติ และผู้ลงสิทธิ์ต้องเป็นคนละคน";
}

type RequestOptions = { previous?: GrantRow; rmTeam?: boolean; user?: string };

export function useGrantRequest() {
  const { d, go, can } = useOffice();
  const { simple } = useActions();
  const title = (r: string) => d.matrix.find((m) => m.role === r)?.title || r;
  return ({ previous, rmTeam, user }: RequestOptions = {}) => {
    if (!can("grant.request")) return;
    const teams = teamOptions(d);
    const recipients = d.accounts.filter(
      (a) => a.enabled && a.id !== d.context.id && !a.protected,
    );
    const scopes = d.matrix.filter(
      (x) =>
        !["Y", "X", "M"].includes(x.role) &&
        (!rmTeam || x.role === "H" || x.role === "R") &&
        (d.context.role !== "H" || ["R", "C"].includes(x.role)),
    );
    const chooseScope = ["H", "L"].every((code) =>
      scopes.some((x) => x.role === code),
    );
    const roles = scopes
      .filter((x) => !chooseScope || x.role !== "L")
      .map((x) => ({
        label: chooseScope && x.role === "H" ? "หัวหน้า RM" : x.title,
        value: x.role,
      }));
    const fields: Field[] = [
      {
        key: "user",
        label: "เจ้าหน้าที่ผู้รับสิทธิ์",
        type: "select",
        dropdownPortal: true,
        options: recipients.map((a) => ({
          label: a.name + (a.contact ? " · " + a.contact : ""),
          value: a.id,
        })),
      },
      {
        key: "role",
        label: "บทบาท",
        render: (v, set) => (
          <Stack gap="xs">
            <AdminSelect
              label="บทบาท"
              required
              data={roles}
              value={chooseScope && v.role === "L" ? "H" : String(v.role)}
              onChange={(role) => set("role", role)}
              searchable={roles.length > 6}
              comboboxProps={{ withinPortal: true }}
            />
            {chooseScope && (v.role === "L" || v.role === "H") && (
              <SupervisorScope
                value={v.role}
                change={(role) => set("role", role)}
              />
            )}
          </Stack>
        ),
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
            {rmTeam &&
              (byId(recipients, String(v.user))?.scopes?.some(
                (s) => s.role === "B",
              ) ||
                byId(recipients, String(v.user))?.roles.includes("B")) && (
                <Alert mt="xs" color="orange">
                  บัญชีนี้มีสิทธิ์ BD อยู่ โปรดตรวจว่าควรใช้บัญชีพนักงานแยกกันก่อนขอสิทธิ์ดูแลสมาชิก
                </Alert>
              )}
          </>
        ),
      },
      {
        key: "team",
        label: "ทีม",
        type: "select",
        when: (v) => ["C", "R", "H"].includes(String(v.role)),
        dropdownPortal: true,
        options: teams,
        hint: rmTeam ? "เลือกทีมของผู้ดูแลและหัวหน้าทีมให้ตรงกัน" : undefined,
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
        title:
          (rmTeam ? "ขอสิทธิ์ทีม RM · รุ่น " : "ขอสิทธิ์เจ้าหน้าที่ · รุ่น ") +
          d.cohort.number,
        note: rmTeam
          ? "เลือกหัวหน้า RM เพื่อจัดสรรสมาชิกในทีม หรือ Relationship Manager เพื่อดูแลสมาชิกในทีมที่เลือก"
          : undefined,
        fields,
        initial: {
          until: future(90 * 24),
          team: d.context.team || "main",
          language: "zh",
          role: rmTeam && scopes.some((x) => x.role === "H") ? "H" : "R",
          user,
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
            {["H", "R", "C"].includes(String(v.role)) && (
              <DetailLine name="ทีม" value={grantTeamName(String(v.team))} />
            )}
            <DetailLine
              name="ขอบเขต"
              value={v.role === "S" ? "ทั้งระบบ" : "รุ่น " + d.cohort.number}
            />
            <DetailLine
              name="เริ่มใช้"
              value={v.from ? dateTime(String(v.from)) : "เมื่อลงสิทธิ์"}
            />
            <DetailLine name="สิ้นสุด" value={dateTime(String(v.until))} />
            <p>{approvalPath(d, String(v.user))}</p>
          </>
        ),
        submit: "ส่งคำขอ",
      },
      {},
      (id) => go({ view: "permissions", id }),
    );
  };
}
