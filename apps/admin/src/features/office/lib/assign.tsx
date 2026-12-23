import type { Person, FollowUpSource } from "@c2t/types/office";
import { useOffice, dateTime, future, type Data } from "./context";
import { PeopleList } from "../components/Controls";
export function useAssignment() {
  const { d, edit, run, can } = useOffice();
  return (
    people: Person[],
    source: FollowUpSource = "care",
    ref = "",
    name = "ติดตามสมาชิก",
    done?: () => void,
  ) => {
    if (!can("task.assign") || !people.length) return;
    const rows = Array.from(new Map(people.map((p) => [p.id, p])).values());
    const team = d.staff.filter(
      (s) =>
        ["R", "C"].includes(s.role) &&
        rows.some(
          (m) =>
            m.team === s.team && (!s.language || s.language === m.language),
        ),
    );
    const options = team.map((s) => {
      const load = s.activeLoad || 0;
      return {
        value: s.id,
        label:
          s.name +
          " · " +
          s.team +
          " · " +
          load +
          " งาน" +
          (s.language ? " · " + s.language.toUpperCase() : "") +
          (s.shift ? " · ถึง " + dateTime(s.shift.until) : ""),
      };
    });
    const ids = rows.map((p) => p.id);
    const owners = (v: Data) =>
      Array.isArray(v.owners) ? (v.owners as string[]) : [];
    const chosen = (v: Data) => {
      const load = new Map(team.map((s) => [s.id, s.activeLoad || 0]));
      const due = String(v.due);
      return rows.map((m) => {
        const assigned = owners(v).length ? owners(v) : [m.owner];
        const pick = team.filter(
          (t) =>
            assigned.includes(t.id) &&
            t.team === m.team &&
            (!t.language || t.language === m.language) &&
            (!t.shift || (t.shift.from <= d.now && t.shift.until >= due)) &&
            (!t.validTo || t.validTo >= due),
        );
        pick.sort(
          (a, b) =>
            (load.get(a.id) || 0) - (load.get(b.id) || 0) ||
            Number(b.id === m.owner) - Number(a.id === m.owner) ||
            assigned.indexOf(a.id) - assigned.indexOf(b.id),
        );
        const existing = d.tasks.find(
          (j) =>
            j.person === m.id &&
            j.ref === ref &&
            (j.source === source ||
              (["attendance", "missed"].includes(j.source) &&
                ["attendance", "missed"].includes(source))) &&
            (source !== "care"
              ? j.state !== "cancelled"
              : j.subject === v.subject &&
                !["cancelled", "done"].includes(j.state)),
        );
        const why =
          m.status !== "approved" || m.paused
            ? "พักการติดต่อ"
            : existing
              ? "มีงานนี้แล้ว"
              : !pick.length
                ? "ไม่มีผู้รับตรงทีม ภาษา และเวลา"
                : "";
        if (!why) load.set(pick[0].id, (load.get(pick[0].id) || 0) + 1);
        return {
          name: m.name + " · " + (why ? "ข้าม · " + why : pick[0].name),
          skip: !!why,
          owner: why ? undefined : pick[0].id,
        };
      });
    };
    edit({
      title: "มอบหมายงานติดตาม · รุ่น " + d.cohort.number,
      note: rows.length + " คน · คง RM ประจำตัวเดิม ผู้รับต้องกดรับงานก่อนเห็นเบอร์โทร",
      initial: {
        subject: name.slice(0, 180),
        owners: [],
        due: future(24),
        reason:
          source === "care" ? "" : "ตรวจประวัติล่าสุดก่อนติดต่อ และบันทึกผลลงในงานนี้",
      },
      fields: [
        { key: "subject", label: "ชื่องาน", max: 180 },
        {
          key: "owners",
          label: "ผู้รับงาน",
          placeholder: "ใช้ RM ประจำตัวแต่ละคน",
          type: "multi",
          optional: true,
          options,
          hint: "เลือกหลายคนเพื่อแบ่งตามทีม ภาษา และงานค้าง",
        },
        { key: "due", label: "กำหนดส่งงานภายในทีม (เวลาไทย)", type: "time" },
        {
          key: "reason",
          type: "textarea",
          max: 500,
          label: "สิ่งที่ต้องทำและเหตุผล",
          hint: "ผู้รับงานเห็นข้อความนี้ ระบุเฉพาะข้อมูลที่จำเป็น",
        },
      ],
      validate: (v) =>
        Date.parse(String(v.due)) <= Date.now()
          ? "กรุณาเลือกกำหนดในอนาคต"
          : chosen(v).every((x) => x.skip)
            ? "ยังไม่มีงานที่มอบหมายได้ ตรวจผู้รับและงานซ้ำ"
            : "",
      review: (v) => {
        const list = chosen(v);
        return (
          <>
            <h3>{String(v.subject)}</h3>
            <p>
              {dateTime(String(v.due))} · พร้อมมอบหมาย{" "}
              {list.filter((x) => !x.skip).length} คน จาก {list.length} คน
            </p>
            <p>{String(v.reason)}</p>
            <h3>ภาระงานก่อนและหลังมอบหมาย</h3>
            {team.map((s) => {
              const count = list.filter((x) => x.owner === s.id).length;
              if (!count) return null;
              return (
                <div key={s.id} className="line-row">
                  <span>{s.name}</span>
                  <strong>
                    {s.activeLoad || 0} → {(s.activeLoad || 0) + count} งาน
                  </strong>
                </div>
              );
            })}
            <p>ข้าม {list.filter((x) => x.skip).length} คน · ตรวจรายชื่อก่อนยืนยัน</p>
            <PeopleList names={list.map((x) => x.name)} />
          </>
        );
      },
      submit: "ยืนยันมอบหมาย",
      save: async (v) => {
        const result = await run("task.assign", { ...v, ids, ref, source });
        if (!result) return false;
        done?.();
        if (result.skipped?.length || owners(v).length > 1) {
          window.setTimeout(
            () =>
              edit({
                title: "ผลการมอบหมาย",
                note: (
                  <>
                    <p>
                      รับเข้าคิว {result.count} งาน · ข้าม{" "}
                      {result.skipped?.length || 0} รายการ
                    </p>
                    <PeopleList
                      names={[
                        ...(result.skipped || []).map(
                          (x) =>
                            (rows.find((y) => y.id === x.id)?.name || "") +
                            " · " +
                            x.why,
                        ),
                        ...(result.assigned || []).map(
                          (x) =>
                            (rows.find((y) => y.id === x.id)?.name || "") +
                            " → " +
                            x.to,
                        ),
                      ]}
                    />
                  </>
                ),
                submit: "รับทราบ",
                save: () => true,
              }),
            0,
          );
        }
        return true;
      },
    });
  };
}
