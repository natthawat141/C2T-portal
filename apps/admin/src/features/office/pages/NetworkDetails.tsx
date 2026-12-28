import type { NetworkNode } from "@c2t/types/office";
import { Button, DetailLine } from "../components/Controls";
import { fullDate, useOffice } from "../lib/context";
import { combine } from "../lib/network-labels";

export function NetworkDetails({
  node,
  canEdit,
}: {
  node: NetworkNode;
  canEdit: boolean;
}) {
  const { d, session, go, switchContext } = useOffice();
  const member = node.kind === "member";
  const shared = node.kind === "shared";
  const own = node.kind === "contact";
  const otherScope =
    member && !node.enrollment
      ? session.contexts.find(
          (c) => c.role === "X" && c.cohort === node.profileCohort,
        )
      : undefined;
  const facts = !!(
    node.aliases ||
    node.need ||
    (member && (node.enrollment || otherScope))
  );
  const details =
    node.via || node.source || (node.topic && node.name) || node.place;
  const coordination =
    node.central || shared || node.lastContact || (own && node.channel);
  if (!details && !coordination && !facts) return null;
  return (
    <aside className="n-record-details" aria-label="รายละเอียดเครือข่าย">
      <div className="n-profile-summary">
        {details && (
          <div>
            <h3>ข้อมูลเครือข่าย</h3>
            {node.via && (
              <DetailLine
                name="รู้จักผ่าน"
                value={
                  <strong>
                    {combine(node.via, node.former ? "อดีต BD" : undefined)}
                  </strong>
                }
              />
            )}
            {node.source && <DetailLine name="ที่มา" value={node.source} />}
            {node.topic && node.name && (
              <DetailLine
                name={node.kind === "referral" ? "มองหา" : "ช่วยเรื่อง"}
                value={node.topic}
              />
            )}
            {node.place && <DetailLine name="พื้นที่" value={node.place} />}
          </div>
        )}
        {coordination && (
          <div>
            <h3>การประสานงาน</h3>
            {(node.central || shared) && (
              <DetailLine
                name={shared ? "ขอผ่าน" : "ผู้ดูแลภายใน"}
                value={<strong>{node.owner}</strong>}
              />
            )}
            {node.central && node.backupName && (
              <DetailLine name="ผู้รับช่วงสำรอง" value={node.backupName} />
            )}
            {node.lastContact && (
              <DetailLine name="คุยล่าสุด" value={fullDate(node.lastContact)} />
            )}
            {(node.central || own) && node.channel && (
              <DetailLine
                name={node.kind === "route" ? "ติดต่อผู้แนะนำ" : "ช่องทางติดต่อ"}
                value={node.channel}
              />
            )}
          </div>
        )}
      </div>
      {node.availability === "check" && (
        <p className="n-profile-guidance">
          {canEdit
            ? "ตรวจสอบความพร้อมก่อนเปิดรับคำขอแนะนำ"
            : "สอบถามผู้ดูแลก่อน เส้นทางนี้ยังไม่เปิดรับคำขอ"}
        </p>
      )}
      {facts && (
        <section>
          <div className="section-head">
            <h3>{member ? "ข้อมูลสมาชิก" : "ข้อมูลเพิ่มเติม"}</h3>
            <div className="inline-actions">
              {node.enrollment && (
                <Button
                  kind="quiet"
                  onClick={() => go({ view: "members", id: node.enrollment })}
                >
                  เปิดทะเบียน
                </Button>
              )}
              {otherScope && (
                <Button
                  kind="quiet"
                  onClick={() =>
                    switchContext(otherScope, {
                      view: "network",
                      id: node.id,
                    })
                  }
                >
                  เปิดรุ่น{" "}
                  {d.courses.find((c) => c.id === otherScope.cohort)?.number}
                </Button>
              )}
            </div>
          </div>
          {node.aliases && <DetailLine name="ชื่ออื่น" value={node.aliases} />}
          {node.need && <DetailLine name="ความสนใจที่บันทึกไว้" value={node.need} />}
        </section>
      )}
    </aside>
  );
}
