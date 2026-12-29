import { UnstyledButton, Anchor as MantineAnchor } from "@mantine/core";
import type { Person } from "@c2t/types/office";
import { useOffice, byId, dateTime, label } from "../lib/context";
import { useMemberInvitation } from "../hooks/useMemberInvitation";
import { useAssignment } from "../lib/assign";
import { useActions } from "../lib/work";
import { Button, Activity, Badge } from "../components/Controls";
import { closed, nextStep } from "../lib/tasks";
export function MemberOverview({
  person: m,
  select,
}: {
  person: Person;
  select: (id: string) => void;
}) {
  const { d, go, can, session, switchContext } = useOffice();
  const assignTask = useAssignment();
  const invitations = useMemberInvitation();
  const { assign, approve, note } = useActions();
  const others = d.courses.filter(
    (c) => c.id !== d.cohort.id && m.enrolledCohorts?.includes(c.id),
  );
  const identity = !!others.length && (
    <section>
      <h3>ลงทะเบียนด้วย Member ID นี้ในรุ่นอื่น</h3>
      {others.map((c) => {
        const next = session.contexts.find(
          (s) =>
            s.cohort === c.id &&
            s.role === d.context.role &&
            s.pages.includes("members"),
        );
        return (
          <UnstyledButton
            key={c.id}
            disabled={!next}
            className="line-row"
            onClick={() =>
              next && switchContext(next, { view: "members", query: m.code })
            }
          >
            รุ่น {c.number} · {c.label} <span>ดูทะเบียน →</span>
          </UnstyledButton>
        );
      })}
    </section>
  );
  if (m.status !== "approved")
    return (
      <div className="member-overview">
        <section>
          <h2>
            {m.status === "pending"
              ? "รอตรวจทะเบียนรุ่น " + d.cohort.number
              : "ระงับสิทธิ์ในรุ่นนี้"}
          </h2>
          {m.status === "pending" ? (
            <>
              <p>
                ลงทะเบียนเมื่อ {dateTime(m.created)} น. · {m.code}
              </p>
              <ol className="member-steps">
                <li>
                  <strong>ตรวจชื่อ บริษัท และช่องทางติดต่อ</strong>
                  <span>
                    {[m.name, m.company, m.contact]
                      .filter(Boolean)
                      .join(" · ")}{" "}
                  </span>
                </li>
                <li>
                  <strong>ตรวจประวัติสมาชิกเดิมก่อนอนุมัติ</strong>
                  <span>
                    {others.length
                      ? "พบทะเบียนเดิม " + others.length + " รุ่น"
                      : "ตรวจการลงทะเบียนซ้ำจากข้อมูลที่เข้าถึงได้"}
                  </span>
                </li>
                <li>
                  <strong>หลังอนุมัติ</strong>
                  <span>ตรวจรหัสผู้เรียน ผู้ดูแลประจำตัว และสถานะคำเชิญเข้าใช้งาน</span>
                </li>
              </ol>
              {can("member.review") ? (
                <Button kind="primary" onClick={() => approve(m, "approved")}>
                  ตรวจและอนุมัติทะเบียน
                </Button>
              ) : (
                <p>รอผู้มีสิทธิ์ตรวจทะเบียน</p>
              )}
            </>
          ) : (
            <p>{m.reason || "ตรวจสถานะกับผู้ดูแลหลักสูตรก่อนติดต่อ"}</p>
          )}
        </section>
        {identity}
      </div>
    );
  const jobs = d.tasks
    .filter((t) => t.person === m.id)
    .sort(
      (a, b) =>
        Number(closed(a)) - Number(closed(b)) ||
        (closed(a)
          ? b.updated.localeCompare(a.updated)
          : a.due.localeCompare(b.due)),
    );
  const invites = d.invites.filter((i) => i.person === m.id && !i.shadow);
  const lessons = invites.filter((i) => {
    const e = byId(d.meetings, i.event);
    return (
      e?.required &&
      e.state !== "cancelled" &&
      e.checkin === "closed" &&
      !e.paperDue &&
      !!i.attendance
    );
  });
  const here = lessons.filter((i) =>
    ["late", "present"].includes(i.attendance),
  ).length;
  const next = d.meetings
    .filter(
      (e) =>
        e.state === "published" &&
        e.ends > d.now &&
        invites.some((i) => i.event === e.id),
    )
    .sort((a, b) => a.starts.localeCompare(b.starts))[0];
  const rsvp = invites.find((i) => i.event === next?.id)?.rsvp;
  const polls = d.surveys.filter(
    (s) =>
      s.status !== "draft" && !s.confidential && s.eligible?.includes(m.id),
  );
  const transcript = d.gradebook?.transcripts.find((t) => t.person === m.id);
  const cases = d.cases.filter(
    (c) => c.person === m.id && c.state !== "resolved",
  );
  const needs = d.needs.filter(
    (c) =>
      c.person === m.id &&
      !["closed", "withdrawn", "referred"].includes(c.status),
  );
  const deals = d.deals.filter((t) => t.person === m.id);
  const openDeals = deals.filter(
    (t) => !["lost", "won", "withdrawn"].includes(t.stage),
  );
  const latestContact = d.history
    .filter((h) => h.person === m.id && ["call", "message"].includes(h.type))
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  const latest = d.history
    .filter((h) => h.person === m.id)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 2);
  return (
    <div className="member-overview">
      <section>
        <div className="section-head">
          <h2>การดูแลในรุ่น {d.cohort.number}</h2>
          {can("task.assign") && !m.paused && (
            <Button onClick={() => assignTask([m])}>ฝากงานติดตาม</Button>
          )}
        </div>
        {m.paused && (
          <p className="inline-warning">พักการติดต่ออยู่ ตรวจประวัติก่อนดำเนินการ</p>
        )}
        <div className="line-row">
          <span>ผู้ดูแลหลัก</span>
          {m.assigned || "รอมอบหมาย"}
          {!m.owner && can("member.assign") && (
            <Button onClick={() => assign([m])}>เลือก RM</Button>
          )}
        </div>
        {invitations.allowed && (
          <div className="line-row">
            <span>เข้าใช้งาน Portal</span>
            {invitations.trigger(m)}
          </div>
        )}
        {invitations.dialog}
        {!m.activated && can("member.access") && (
          <UnstyledButton
            className="line-row"
            onClick={() =>
              go({ view: "members", tab: "access", query: m.name })
            }
          >
            <span>ยังไม่เข้าใช้งาน</span>ดูบันทึกการแจ้ง →
          </UnstyledButton>
        )}
        {d.context.pages.includes("tasks") && (
          <>
            <h3>งานติดตาม · ค้าง {jobs.filter((t) => !closed(t)).length} งาน</h3>
            {jobs.map((t) => (
              <UnstyledButton
                key={t.id}
                className="line-row member-job"
                onClick={() =>
                  go({
                    view: "tasks",
                    id: t.id,
                    tab: closed(t) ? "all" : "open",
                    from: "members",
                    owner: m.id,
                  })
                }
              >
                <span>
                  <strong>{t.subject}</strong>
                  <small>
                    {nextStep(t, can("task.move"))} · {t.assignee || "รอจัดคน"}
                  </small>
                </span>
                <small
                  className={!closed(t) && t.due < d.now ? "op-alert" : ""}
                >
                  {closed(t) ? "สิ้นสุด " : "กำหนด "}
                  {dateTime(t.ended ?? t.due)} →
                </small>
              </UnstyledButton>
            ))}
            {!jobs.length && <p>ยังไม่มีงานติดตามในรุ่นนี้</p>}
          </>
        )}
        {!!cases.length && (
          <UnstyledButton className="line-row" onClick={() => select("cases")}>
            <span>เคสบริการที่ยังเปิด</span>
            {cases.length} เรื่อง →
          </UnstyledButton>
        )}
        {!!needs.length && (
          <UnstyledButton className="line-row" onClick={() => select("needs")}>
            <span>คำขอรอดำเนินการ</span>
            {needs.length} เรื่อง →
          </UnstyledButton>
        )}
      </section>
      {d.context.pages.includes("deals") && deals.length > 0 && (
        <section>
          <h2>
            โอกาสธุรกิจ · เปิดอยู่ {openDeals.length} จาก {deals.length} ดีล
          </h2>
          {deals.map((t) => (
            <UnstyledButton
              key={t.id}
              className="line-row"
              onClick={() => go({ view: "deals", id: t.id })}
            >
              <span>
                {t.topic} · {t.assigned || "รอ BD รับเรื่อง"}
                {t.due && (
                  <small>
                    ติดตาม {dateTime(t.due)} · {t.next}
                  </small>
                )}
              </span>
              <Badge
                value={t.owner && t.stage === "new" ? "ยังไม่ได้ติดต่อ" : t.stage}
              />
            </UnstyledButton>
          ))}
        </section>
      )}
      <section>
        <div className="section-head">
          <h2>ความเคลื่อนไหวล่าสุด</h2>
          {can("member.note") && (
            <Button onClick={() => note(m)}>เพิ่มบันทึก</Button>
          )}
        </div>
        {latestContact && (
          <p>
            ติดต่อล่าสุด {dateTime(latestContact.at)} · {latestContact.by}
          </p>
        )}
        <Activity items={latest} empty="ยังไม่มีประวัติการติดต่อในรุ่นนี้" />
        {latest.length > 0 && (
          <MantineAnchor
            component="button"
            type="button"
            className="op-link"
            onClick={() => select("activity")}
          >
            ดูประวัติทั้งหมด →
          </MantineAnchor>
        )}
      </section>
      <section>
        <h2>การเรียนและการเข้าร่วม</h2>
        {next && (
          <UnstyledButton
            className="line-row"
            onClick={() => select("schedule")}
          >
            <span>นัดถัดไป · {next.title}</span>
            {dateTime(next.starts)} ·{" "}
            {rsvp === "pending" ? "ยังไม่ตอบ" : label(rsvp || "")} →
          </UnstyledButton>
        )}
        <UnstyledButton className="line-row" onClick={() => select("schedule")}>
          <span>เข้าเรียนคาบบังคับที่ปิดรอบแล้ว</span>
          {lessons.length
            ? here + " / " + lessons.length + " ครั้ง"
            : "ยังไม่มีผลเช็กชื่อ"}{" "}
          →
        </UnstyledButton>
        {polls.length > 0 && (
          <UnstyledButton
            className="line-row"
            onClick={() => select("surveys")}
          >
            <span>แบบสำรวจที่ระบุตัวผู้ตอบ</span>
            {
              polls.filter((s) => s.answers.some((a) => a.person === m.id))
                .length
            }{" "}
            / {polls.length} ชุด →
          </UnstyledButton>
        )}
        {transcript && (
          <>
            <div className="line-row">
              <span>คะแนนสะสม · เกณฑ์ {d.gradebook?.policy.threshold}</span>
              <strong>{transcript.total ?? "รอสรุปผล"}</strong>
            </div>
            <p>
              คะแนนหลัก {transcript.base ?? "รอสรุป"} · แบบสำรวจ{" "}
              {transcript.survey} · จิตพิสัย {transcript.conduct} ·
              คะแนนเสริมหลังใช้เพดาน {transcript.bonus}
            </p>
            {transcript.hold.length > 0 && <p>{transcript.hold.join(" · ")}</p>}
          </>
        )}
      </section>
      {identity}
    </div>
  );
}
