import { Anchor, Drawer } from "@mantine/core";
import { Plus } from "lucide-react";
import type { NetworkRequest } from "@c2t/types/office";
import { Badge, Button, Empty, Header, Tabs } from "../components/Controls";
import { byId, dateTime, useOffice } from "../lib/context";
import { useNetworkEditor } from "./NetworkEditor";
import { NetworkOverview } from "./NetworkOverview";
import { combine } from "../lib/network-labels";
import { NetworkSearch } from "./NetworkSearch";
import { NetworkProfile } from "./NetworkProfile";
import { NetworkCreate } from "./NetworkCreate";
import "./network.css";

const outcomes = {
  introduced: "แนะนำแล้ว",
  unreachable: "ยังติดต่อไม่ได้",
  declined: "ไม่สะดวก",
};
const status = {
  pending: "รอคำตอบ",
  accepted: "รับประสานแล้ว",
  declined: "ไม่สะดวก",
};

type SelectNode = (id: string) => void;
function RequestList({
  requests,
  select,
}: {
  requests: NetworkRequest[];
  select: SelectNode;
}) {
  const { d, can, edit, run } = useOffice();
  const { reply } = useNetworkEditor(select);
  const waiting = (r: NetworkRequest) => r.incoming && r.status === "pending";
  const ordered = [...requests].sort(
    (a, b) =>
      Number(waiting(b)) - Number(waiting(a)) ||
      (b.repliedAt || b.at).localeCompare(a.repliedAt || a.at),
  );
  if (!requests.length)
    return (
      <Empty
        title="ยังไม่มีคำขอแนะนำ"
        hint="เมื่อคุณขอให้เพื่อนร่วมทีมช่วยแนะนำ หรือมีคนขอให้คุณช่วย จะเห็นคำขอที่นี่"
      />
    );
  return (
    <section className="scroll-page network-requests" aria-label="คำขอแนะนำ">
      {ordered.map((r) => {
        const node = byId(d.network?.nodes ?? [], r.node);
        return (
          <article key={r.id}>
            <div className="section-head">
              <h2>
                {node ? (
                  <Anchor component="button" onClick={() => select(node.id)}>
                    {combine(node.name, r.topic)}
                  </Anchor>
                ) : (
                  r.topic
                )}
              </h2>
              <Badge value={r.status === "accepted" ? "yes" : r.status}>
                {r.outcome
                  ? outcomes[r.outcome]
                  : waiting(r)
                    ? "รอคุณตอบ"
                    : status[r.status]}
              </Badge>
            </div>
            <small>
              {r.incoming
                ? r.other + " ขอให้คุณช่วย"
                : "คุณขอให้ " + r.other + " ช่วย"}{" "}
              · {dateTime(r.at)}
            </small>
            <p>{r.message}</p>
            {r.reply && (
              <p>
                <strong>{r.incoming ? "คุณ" : r.other}ตอบ</strong> · {r.reply}
              </p>
            )}
            {r.incoming &&
              r.central &&
              r.status === "accepted" &&
              !r.outcome &&
              can("network.outcome") && (
                <Button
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
                            ...Object.entries(outcomes).map(
                              ([value, label]) => ({ value, label }),
                            ),
                          ],
                        },
                      ],
                      initial: { outcome: "" },
                      submit: "บันทึกผล",
                      save: (v) =>
                        run("network.outcome", {
                          id: r.id,
                          outcome: v.outcome,
                        }),
                    })
                  }
                >
                  บันทึกผลการแนะนำ
                </Button>
              )}
            {waiting(r) && can("network.reply") && (
              <div className="inline-actions">
                <Button kind="primary" onClick={() => reply(r, "accepted")}>
                  ช่วยประสาน
                </Button>
                <Button onClick={() => reply(r, "declined")}>ไม่สะดวก</Button>
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}

export function Network() {
  const { q, d, can, go, patch, editing } = useOffice();
  const data = d.network;
  const waiting =
    data?.requests.filter((r) => r.incoming && r.status === "pending").length ??
    0;
  const adding = can("network.save") || can("network.log");
  const tab =
    q.tab === "new" && adding
      ? "new"
      : q.tab === "directory" || q.tab === "requests"
        ? q.tab
        : "search";
  const current = byId(data?.nodes ?? [], q.id);
  const select = (id: string) => patch({ id }, !!q.id);
  const close = () => patch({ id: undefined }, true);
  const change = (tab: string) => go({ view: "network", tab });
  return (
    <>
      <Header>
        {adding && tab !== "new" && (
          <Button kind="primary" icon={Plus} onClick={() => change("new")}>
            {can("network.save") ? "เพิ่มข้อมูล" : "บันทึกการคุย"}
          </Button>
        )}
      </Header>
      {tab === "new" ? (
        <div className="n-back">
          <Button kind="quiet" onClick={() => change("search")}>
            กลับไปค้นหา
          </Button>
          <Button kind="flat" onClick={() => change("directory")}>
            ดูข้อมูล
          </Button>
        </div>
      ) : (
        <Tabs
          active={tab}
          tabs={[
            { id: "search", label: "ค้นหา" },
            { id: "directory", label: "ดูข้อมูล" },
            { id: "requests", label: "คำขอแนะนำ", count: waiting || undefined },
          ]}
          onChange={change}
        />
      )}
      {!data ? (
        <Empty title="ยังเปิดเครือข่ายไม่ได้" hint="กรุณาตรวจรุ่นและสิทธิ์ที่เลือก" />
      ) : tab === "requests" ? (
        <RequestList requests={data.requests} select={select} />
      ) : tab === "directory" ? (
        <NetworkOverview data={data} select={select} />
      ) : tab === "new" ? (
        <NetworkCreate data={data} select={select} />
      ) : (
        <NetworkSearch data={data} select={select} />
      )}
      {q.id && !editing && (
        <Drawer
          opened
          title="ข้อมูลเครือข่าย"
          onClose={close}
          size="min(100vw, 760px)"
          position="right"
          classNames={{ body: "n-profile-body", header: "n-profile-header" }}
          closeButtonProps={{ "aria-label": "ปิดรายละเอียด" }}
          overlayProps={{ opacity: 0.16 }}
        >
          {current ? (
            <NetworkProfile
              node={current}
              key={current.id}
              select={select}
              back={close}
            />
          ) : (
            <Empty
              title="ไม่พบรายการหรือสิทธิ์เปลี่ยนไปแล้ว"
              action={<Button onClick={close}>กลับไปรายชื่อ</Button>}
            />
          )}
        </Drawer>
      )}
    </>
  );
}
