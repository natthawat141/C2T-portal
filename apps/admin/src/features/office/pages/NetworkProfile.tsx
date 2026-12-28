import { useLayoutEffect, useRef, useState } from "react";
import { Anchor } from "@mantine/core";
import type { NetworkNode, NetworkRequest } from "@c2t/types/office";
import {
  Avatar,
  Badge,
  Button,
  DetailLine,
  IconButton,
} from "../components/Controls";
import { Plus, ArrowRight, Pencil } from "lucide-react";
import { NetworkGraph } from "../components/NetworkGraph";
import { byId, time, dateTime, fullDate, useOffice } from "../lib/context";
import { useNetworkEditor } from "./NetworkEditor";
import {
  availabilityLabel,
  canAskForIntroduction,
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
export function Introduction({
  record: r,
  select,
  inline = false,
}: {
  record: NetworkRequest;
  select: (id: string) => void;
  inline?: boolean;
}) {
  const { d, can, edit, run, patch } = useOffice();
  const { reply } = useNetworkEditor(select);
  const node = byId(d.network?.nodes ?? [], r.node);
  const waiting = r.incoming && r.status === "pending";
  const available = !r.central || node?.availability === "ready";
  const tone = r.outcome
    ? r.outcome === "introduced"
      ? "yes"
      : "no"
    : r.status === "accepted"
      ? "yes"
      : r.status;
  const recordOutcome =
    r.incoming &&
    r.central &&
    r.status === "accepted" &&
    !r.outcome &&
    can("network.outcome");
  return (
    <div className="n-introduction">
      <div className="section-head">
        {inline ? (
          <h3>คำขอแนะนำ</h3>
        ) : (
          <h2>
            {node ? (
              <Anchor component="button" onClick={() => select(node.id)}>
                {combine(node.name, r.topic)}
              </Anchor>
            ) : (
              r.topic
            )}
          </h2>
        )}
        <Badge value={tone}>
          {r.outcome
            ? outcomes[r.outcome]
            : waiting
              ? "รอคุณตอบ"
              : states[r.status]}
        </Badge>
      </div>
      <small>
        {r.incoming ? r.other + " ขอให้คุณช่วย" : "คุณขอให้ " + r.other + " ช่วย"} ·{" "}
        {dateTime(r.at)}
      </small>
      <p className="network-prose">{r.message}</p>
      {r.reply && (
        <p className="network-prose">
          <strong>{r.incoming ? "คุณ" : r.other}ตอบ</strong> · {r.reply}
        </p>
      )}
      {!available && (waiting || recordOutcome) && (
        <p className="muted">เส้นทางนี้ยังไม่พร้อมแนะนำ</p>
      )}
      <div className="inline-actions">
        {recordOutcome && (
          <Button
            kind={inline ? "primary" : ""}
            onClick={() =>
              edit({
                title: "บันทึกผลการแนะนำ",
                note: r.topic,
                fields: [
                  {
                    key: "outcome",
                    label: "ผลการประสาน",
                    type: "select",
                    options: [
                      { value: "", label: "เลือกผลการประสาน" },
                      ...Object.entries(outcomes)
                        .filter(([key]) => available || key !== "introduced")
                        .map(([value, label]) => ({ value, label })),
                    ],
                  },
                ],
                initial: { outcome: "" },
                submit: "บันทึกผล",
                save: (v) =>
                  run("network.outcome", { id: r.id, outcome: v.outcome }),
              })
            }
          >
            บันทึกผลการแนะนำ
          </Button>
        )}
        {waiting && can("network.reply") && (
          <>
            {available && (
              <Button kind="primary" onClick={() => reply(r, "accepted")}>
                ช่วยประสาน
              </Button>
            )}
            <Button onClick={() => reply(r, "declined")}>ไม่สะดวก</Button>
          </>
        )}
        {inline && (
          <Button
            kind="quiet"
            onClick={() => patch({ tab: "requests", id: undefined })}
          >
            ดูคำขอแนะนำทั้งหมด
            <ArrowRight size={15} />
          </Button>
        )}
      </div>
    </div>
  );
}

export function NetworkProfile({
  node,
  select,
  back,
}: {
  node: NetworkNode;
  select: (id: string) => void;
  back: () => void;
}) {
  const { d, session, can, go, edit, run, switchContext } = useOffice();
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
  const waiting = requests.filter(
    (r) =>
      r.status === "pending" ||
      (r.central && r.status === "accepted" && !r.outcome),
  );
  const summary =
    waiting.find((r) => r.incoming && r.status === "pending") ??
    waiting.find((r) => r.incoming) ??
    waiting[0] ??
    requests[0];
  const ask =
    canAskForIntroduction(node, d.context) &&
    !waiting.length &&
    can("network.request");
  const canEdit = team && can("network.central");
  const review =
    canEdit &&
    node.availability === "check" &&
    !(summary?.incoming && waiting.length && summary.status === "accepted");
  const canLog = team && can("network.log");
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const heading = title.current;
    if (!heading) return;
    heading.closest(".mantine-Drawer-content")?.scrollTo({ top: 0 });
    heading.focus({ preventScroll: true });
  }, [node.id]);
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
  const editCentral = () =>
    central(node.kind === "organization" ? "organization" : "person", {}, node);
  const facts = !!(
    node.aliases ||
    node.lastContact ||
    node.source ||
    (member && (canEdit || node.enrollment || otherScope))
  );
  const info = combine(
    node.position,
    node.company,
    node.kind === "person" && node.position && !node.former
      ? undefined
      : nodeLabel(node),
  );
  return (
    <article className="network-profile" aria-label={nodeTitle(node)}>
      <header>
        <div className="n-profile-identity">
          {!!node.name && <Avatar name={node.name} size={48} />}
          <div>
            <div className="inline-actions">
              <h2 ref={title} data-autofocus tabIndex={-1}>
                {nodeTitle(node)}
              </h2>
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
            {info && <p className="muted">{info}</p>}
          </div>
        </div>
        <div className="inline-actions">
          {canEdit && !review && !member && (
            <IconButton
              title="แก้ไขข้อมูลกลาง"
              icon={Pencil}
              onClick={editCentral}
            />
          )}
          {canLog && (
            <Button
              kind={ask || review || waiting.length ? "" : "primary"}
              onClick={() => log(node)}
            >
              บันทึกการพูดคุย
            </Button>
          )}
          {own && mayEditPersonal && (
            <Button
              kind={waiting.length ? "" : "primary"}
              onClick={() => profile(node)}
            >
              แก้ไข
            </Button>
          )}
          {review && (
            <Button kind="primary" onClick={editCentral}>
              ตรวจและแก้ไขข้อมูล
            </Button>
          )}
          {ask && (
            <Button kind="primary" onClick={() => request(node)}>
              ขอให้ช่วยแนะนำ
            </Button>
          )}
        </div>
      </header>
      <div className="n-profile-summary">
        <div>
          {node.topic && node.name && (
            <DetailLine
              name={node.kind === "referral" ? "ต้องการความช่วยเหลือ" : "ช่วยเรื่อง"}
              value={<strong>{node.topic}</strong>}
            />
          )}
          {node.place && <DetailLine name="พื้นที่" value={node.place} />}
          {node.need && <DetailLine name="กำลังมองหา" value={node.need} />}
        </div>
        <div>
          {(node.central || shared) && (
            <DetailLine
              name={shared ? "ขอผ่าน" : "ผู้ดูแลภายใน"}
              value={<strong>{node.owner}</strong>}
            />
          )}
          {node.central && node.via && (
            <DetailLine
              name="ผ่านผู้แนะนำ"
              value={combine(node.via, node.former ? "อดีต BD" : undefined)}
            />
          )}
          {node.central && !member && (
            <DetailLine
              name="ผู้รับช่วงสำรอง"
              value={node.backupName || "ยังไม่มีผู้รับช่วง"}
            />
          )}
          {node.central && node.channel && (
            <DetailLine
              name={node.kind === "route" ? "ติดต่อผู้แนะนำ" : "ช่องทางติดต่อ"}
              value={node.channel}
            />
          )}
          {own && node.channel && (
            <DetailLine name="ช่องทางติดต่อ" value={node.channel} />
          )}
        </div>
        {node.availability === "check" && (
          <p className="n-profile-guidance">
            {canEdit
              ? "ยืนยันความพร้อมก่อนเปิดให้ทีมส่งคำขอแนะนำ"
              : "สอบถามผู้ดูแลก่อน เส้นทางนี้ยังไม่เปิดรับคำขอ"}
          </p>
        )}
      </div>
      {summary && waiting.length > 0 && (
        <section>
          <Introduction record={summary} select={select} inline />
        </section>
      )}
      <NetworkGraph
        node={node}
        select={select}
        action={
          canLink ? (
            <Button
              icon={Plus}
              aria-label="เชื่อมความสัมพันธ์"
              onClick={() => link(node)}
            >
              <span className="n-link-action">เชื่อมความสัมพันธ์</span>
              <span className="n-link-compact">เชื่อม</span>
            </Button>
          ) : undefined
        }
      />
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
                    switchContext(otherScope, { view: "network", id: node.id })
                  }
                >
                  เปิดรุ่น{" "}
                  {d.courses.find((c) => c.id === otherScope.cohort)?.number}
                </Button>
              )}
              {member && canEdit && !review && (
                <Button onClick={editCentral}>
                  {node.central ? "แก้ไขข้อมูลกลาง" : "เพิ่มข้อมูลกลาง"}
                </Button>
              )}
            </div>
          </div>
          {node.aliases && <DetailLine name="ชื่ออื่น" value={node.aliases} />}
          {node.source && <DetailLine name="ที่มา" value={node.source} />}
          {node.lastContact && (
            <DetailLine name="คุยล่าสุด" value={fullDate(node.lastContact)} />
          )}
        </section>
      )}
      {node.central && node.note && (
        <section>
          <h3>บันทึกสำหรับทีม</h3>
          <p className="network-prose">{node.note}</p>
        </section>
      )}
      {summary && !waiting.length && (
        <section>
          <Introduction record={summary} select={select} inline />
        </section>
      )}
      {(own || member) && (mayEditPersonal || personal?.note) && (
        <section>
          <div className="section-head">
            <h3>บันทึกส่วนตัว</h3>
            {member && mayEditPersonal && (
              <Button onClick={() => profile(node)}>
                {node.central ? "แก้บันทึกส่วนตัว" : "แก้ไข"}
              </Button>
            )}
          </div>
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
      <Timeline node={node} />
      {own && can("network.archive") && (
        <Button kind="flat" onClick={archive}>
          เก็บเข้าคลัง
        </Button>
      )}
    </article>
  );
}
