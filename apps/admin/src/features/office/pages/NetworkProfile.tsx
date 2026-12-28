import { useState } from "react";
import { Anchor } from "@mantine/core";
import type { NetworkNode } from "@c2t/types/office";
import { Avatar, Badge, Button, DetailLine } from "../components/Controls";
import { NetworkGraph } from "../components/NetworkGraph";
import { byId, time, fullDate, useOffice } from "../lib/context";
import { useNetworkEditor } from "./NetworkEditor";
import {
  availabilityLabel,
  combine,
  nodeLabel,
  nodeTitle,
} from "../lib/network-labels";

function Timeline({ node }: { node: NetworkNode }) {
  const [all, setAll] = useState(false);
  const timeline = node.events ?? [];
  if (!timeline.length) return null;
  return (
    <section aria-label="ประวัติการทำงาน">
      <h3>ประวัติการทำงาน</h3>
      <div className="activity">
        {(all ? timeline : timeline.slice(0, 4)).map((event) => (
          <div className="activity-row" key={event.id}>
            <Avatar name={event.by} size={27} />
            <div>
              <div className="activity-line">
                <strong>{event.by}</strong>
                <time dateTime={event.at}>
                  {fullDate(event.at)} · {time(event.at)} น.
                </time>
              </div>
              {event.date && <small>พูดคุยเมื่อ {fullDate(event.date)}</small>}
              <p>{event.text}</p>
            </div>
          </div>
        ))}
      </div>
      {timeline.length > 4 && (
        <Button kind="quiet" aria-expanded={all} onClick={() => setAll(!all)}>
          {all
            ? "แสดงเฉพาะล่าสุด"
            : "ดูประวัติอีก " + (timeline.length - 4) + " รายการ"}
        </Button>
      )}
    </section>
  );
}

const states = {
  pending: "รอคำตอบ",
  accepted: "รับประสานแล้ว",
  declined: "ไม่สะดวก",
};
const outcomes = {
  introduced: "แนะนำแล้ว",
  unreachable: "ยังติดต่อไม่ได้",
  declined: "ไม่สะดวก",
};
export function NetworkProfile({
  node,
  select,
  back,
}: {
  node: NetworkNode;
  select: (id: string) => void;
  back: () => void;
}) {
  const { d, session, can, go, edit, run, switchContext, patch } = useOffice();
  const { profile, central, log, link, request, contribute } =
    useNetworkEditor(select);
  const own = node.kind === "contact";
  const shared = node.kind === "shared";
  const member = node.kind === "member";
  const team = !!node.central || member;
  const personal = member && node.central ? node.personal : node;
  const otherScope =
    member && !node.enrollment
      ? session.contexts.find(
          (c) => c.role === "X" && c.cohort === node.profileCohort,
        )
      : undefined;
  const requests = (d.network?.requests ?? []).filter(
    (r) => r.node === node.id,
  );
  const latest = requests[0];
  const waiting = requests.find(
    (r) =>
      r.status === "pending" ||
      (r.central && r.status === "accepted" && !r.outcome),
  );
  const summary = waiting ?? latest;
  const archive = () =>
    edit({
      title: "เก็บรายชื่อนี้เข้าคลัง",
      note:
        node.name +
        " จะหายจากสมุดส่วนตัวและหยุดแชร์ในรุ่น คืนรายชื่อได้จากคลัง แต่คำขอแนะนำเดิมจะไม่กลับมา" +
        (node.contributed ? " ข้อมูลที่ยืนยันเข้าฐานกลางยังอยู่" : ""),
      submit: "เก็บเข้าคลัง",
      danger: true,
      sameRecord: (data) =>
        byId(data.network?.nodes ?? [], node.id)?.version === node.version,
      save: async () => {
        const result = await run("network.archive", {
          id: node.id,
          version: node.version,
        });
        if (result) back();
        return result;
      },
    });
  const mayEditPersonal = (own || !!node.enrollment) && can("network.save");
  const canLink =
    team &&
    can("network.link") &&
    d.network?.nodes.some(
      (n) => n.id !== node.id && (n.kind === "member" || n.central),
    );
  return (
    <article className="network-profile" aria-label={nodeTitle(node)}>
      <header>
        <h2>{nodeTitle(node)}</h2>
        <p className="muted">
          {combine(node.position, node.company, nodeLabel(node))}
        </p>
        <div className="inline-actions">
          {(shared || node.canRequest) &&
            !waiting &&
            can("network.request") && (
              <Button kind="primary" onClick={() => request(node)}>
                ขอให้ช่วยแนะนำ
              </Button>
            )}
          {team && can("network.log") && (
            <Button onClick={() => log(node)}>บันทึกการพูดคุย</Button>
          )}
          {canLink && <Button onClick={() => link(node)}>เชื่อมความสัมพันธ์</Button>}
          {mayEditPersonal && (
            <Button onClick={() => profile(node)}>
              {member && node.central ? "แก้บันทึกส่วนตัว" : "แก้ไข"}
            </Button>
          )}
          {team && can("network.central") && (
            <Button
              onClick={() =>
                central(
                  node.kind === "organization" ? "organization" : "person",
                  {},
                  node,
                )
              }
            >
              {!node.central ? "เพิ่มข้อมูลกลาง" : "แก้ไขข้อมูลกลาง"}
            </Button>
          )}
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
                switchContext(otherScope, { view: "network", id: node.id })
              }
            >
              เปิดรุ่น {d.courses.find((c) => c.id === otherScope.cohort)?.number}
            </Button>
          )}
        </div>
      </header>
      {((node.topic && node.name) ||
        node.place ||
        node.aliases ||
        node.lastContact ||
        node.need ||
        node.source) && (
        <section>
          {node.topic && node.name && (
            <DetailLine
              name={node.kind === "referral" ? "ต้องการความช่วยเหลือ" : "ช่วยเรื่อง"}
              value={node.topic}
            />
          )}
          {node.place && <DetailLine name="พื้นที่" value={node.place} />}
          {node.need && <DetailLine name="กำลังมองหา" value={node.need} />}
          {node.aliases && <DetailLine name="ชื่ออื่น" value={node.aliases} />}
          {node.lastContact && (
            <DetailLine name="คุยล่าสุด" value={fullDate(node.lastContact)} />
          )}
          {node.source && <DetailLine name="ที่มา" value={node.source} />}
        </section>
      )}
      {node.central && (
        <section>
          <div className="section-head">
            <h3>การประสานงาน</h3>
            {node.availability && (
              <Badge
                value={
                  node.availability === "ready"
                    ? "yes"
                    : node.availability === "closed"
                      ? "no"
                      : "pending"
                }
              >
                {availabilityLabel(node)}
              </Badge>
            )}
          </div>
          {node.via && (
            <DetailLine
              name="ผ่านผู้แนะนำ"
              value={combine(node.via, node.former ? "อดีต BD" : undefined)}
            />
          )}
          {node.channel && (
            <DetailLine
              name={node.kind === "route" ? "ติดต่อผู้แนะนำ" : "ช่องทางประสานงาน"}
              value={node.channel}
            />
          )}
          <DetailLine name="ผู้ดูแลภายใน" value={node.owner} />
          {!member && (
            <DetailLine
              name="ผู้รับช่วงสำรอง"
              value={node.backupName || "ยังไม่มีผู้รับช่วง"}
            />
          )}
          {node.note && (
            <>
              <h3>บันทึกสำหรับทีม</h3>
              <p className="network-prose">{node.note}</p>
            </>
          )}
        </section>
      )}
      {own && can("network.contribute") && (
        <section>
          {node.contributed ? (
            <p>ส่งหัวข้อเข้าฐานกลางแล้ว ทีมติดต่อผ่านคุณ</p>
          ) : (
            <>
              <h3>ให้ทีมขอคำแนะนำผ่านคุณ</h3>
              <p className="muted">
                คุณเลือกเรื่องและช่องทางที่ C2T ใช้ประสานต่อได้แม้พ้นหน้าที่
                คู่ค้าและบันทึกยังอยู่ในสมุดส่วนตัว
              </p>
              <Button onClick={() => contribute(node)}>ส่งหัวข้อเข้าฐานกลาง</Button>
            </>
          )}
        </section>
      )}
      {summary && (
        <section>
          <div className="section-head">
            <h3>คำขอแนะนำ</h3>
            <Button
              kind="quiet"
              onClick={() => patch({ tab: "requests", id: undefined })}
            >
              {summary.outcome
                ? outcomes[summary.outcome]
                : states[summary.status]}{" "}
              · ดูคำขอแนะนำ
            </Button>
          </div>
          <p>{summary.message}</p>
          {summary.reply && (
            <p className="network-prose">
              {summary.incoming ? "คุณ" : summary.other}ตอบ · {summary.reply}
            </p>
          )}
        </section>
      )}
      {(own || member) && (mayEditPersonal || personal?.note) && (
        <section>
          <h3>บันทึกส่วนตัว</h3>
          {own && node.channel && (
            <DetailLine name="ช่องทางติดต่อ" value={node.channel} />
          )}
          {member && node.central && personal && (
            <p className="muted">
              {combine(
                personal.topic,
                personal.place,
                personal.lastContact && fullDate(personal.lastContact),
              )}
            </p>
          )}
          {personal?.note ? (
            <p className="network-prose">{personal.note}</p>
          ) : (
            mayEditPersonal && (
              <Anchor component="button" onClick={() => profile(node)}>
                เพิ่มบันทึก
              </Anchor>
            )
          )}
          {own && node.shared && <small>ทีมในรุ่นเห็นเฉพาะหัวข้อ พื้นที่ และชื่อคุณ</small>}
        </section>
      )}
      <NetworkGraph node={node} select={select} />
      <Timeline node={node} />
      {own && can("network.archive") && (
        <Button kind="flat" onClick={archive}>
          เก็บเข้าคลัง
        </Button>
      )}
    </article>
  );
}
