import { NetworkDetails } from "./NetworkDetails";
import { Anchor, UnstyledButton } from "@mantine/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { NetworkNoteReview, type NoteDraft } from "./NetworkNoteSource";
import { NetworkHistory, NetworkNotes } from "./NetworkNotes";
import type { NetworkNode, NetworkRequest } from "@c2t/types/office";
import { Avatar, Badge, Button, Header, Tabs } from "../components/Controls";
import { Plus, ArrowLeft, ArrowRight, Pencil } from "lucide-react";
import { NetworkGraph } from "../components/NetworkGraph";
import { byId, dateTime, useOffice } from "../lib/context";
import { useNetworkEditor } from "./NetworkEditor";
import {
  availabilityLabel,
  canAskForIntroduction,
  combine,
  nodeLabel,
  nodeTitle,
} from "../lib/network-labels";

import "./network-profile.css";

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
  previous,
  tab,
  showTab,
}: {
  node: NetworkNode;
  select: (id: string) => void;
  back: () => void;
  previous?: string;
  tab: string;
  showTab: (next: string) => void;
}) {
  const { d, can, edit, run, busy, editing } = useOffice();
  const { profile, central, link, request, contribute } =
    useNetworkEditor(select);
  const own = node.kind === "contact";
  const member = node.kind === "member";
  const team = !!node.central || member;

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
  const hasBook = !!(
    own ||
    node.central ||
    (member && (node.enrollment || node.note || node.audit?.length))
  );
  const active = hasBook ? tab : "info";
  const title = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const [draft, setDraft] = useState<NoteDraft>();
  const [saved, setSaved] = useState(0);
  const reviewing =
    !!draft && !!node.central && can("network.log") && active === "notes";
  const review = (value: NoteDraft) => {
    trigger.current = document.activeElement as HTMLElement;
    // Never serialize the transcript, message or thread into navigation state.
    history.pushState(history.state, "");
    setDraft(value);
  };
  useEffect(() => {
    if (!draft) return;
    const dismiss = () => setDraft(undefined);
    window.addEventListener("popstate", dismiss);
    return () => window.removeEventListener("popstate", dismiss);
  }, [draft]);
  useLayoutEffect(() => {
    if (reviewing) return;
    const source = trigger.current;
    trigger.current = null;
    if (source?.isConnected) source.focus({ preventScroll: true });
    else {
      body.current?.scrollTo(0, 0);
      title.current?.focus({ preventScroll: true });
    }
  }, [node.id, reviewing]);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (
        e.key !== "Escape" ||
        editing ||
        busy ||
        e.defaultPrevented ||
        document.querySelector(
          '[role="dialog"], [role="menu"], [aria-expanded="true"][role="combobox"]',
        ) ||
        (e.target instanceof HTMLElement &&
          e.target.matches("input,textarea,[contenteditable]"))
      )
        return;
      if (reviewing || previous) history.back();
      else back();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [editing, busy, reviewing, previous, back]);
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
  const info = combine(
    node.position,
    node.company,
    node.kind === "person" && node.position && !node.former
      ? undefined
      : nodeLabel(node),
  );
  return (
    <article className="network-profile" aria-label={nodeTitle(node)}>
      <Header
        title={
          <UnstyledButton
            className="crumb n-return"
            aria-label={reviewing ? "กลับไปเลือกข้อความ" : "กลับไปยังรายการ"}
            disabled={busy}
            onClick={reviewing ? () => history.back() : back}
          >
            <ArrowLeft size={17} aria-hidden />
            {reviewing ? "เลือกข้อความ" : "เครือข่ายธุรกิจ"}
          </UnstyledButton>
        }
      />
      {reviewing && (
        <NetworkNoteReview
          node={node}
          draft={draft}
          approved={() => {
            trigger.current = null;
            setSaved((n) => n + 1);
            history.back();
          }}
        />
      )}
      <div
        className="scroll-page n-record-scroll"
        ref={body}
        hidden={reviewing}
      >
        <div className="n-record">
          {previous && (
            <Button
              kind="quiet"
              icon={ArrowLeft}
              className="n-previous"
              aria-label={"กลับไปที่ " + previous}
              onClick={() => history.back()}
            >
              <span>{previous}</span>
            </Button>
          )}
          <header>
            <div className="n-profile-identity">
              {!!node.name && <Avatar name={node.name} size={54} />}
              <div>
                <div className="inline-actions">
                  <h2 ref={title} tabIndex={-1}>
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
              {active === "info" && canEdit && (
                <Button
                  kind={ask || waiting.length ? "" : "primary"}
                  icon={Pencil}
                  onClick={editCentral}
                >
                  {node.central ? "แก้ไขข้อมูลกลาง" : "เพิ่มข้อมูลกลาง"}
                </Button>
              )}
              {active === "info" && own && mayEditPersonal && (
                <Button
                  icon={Pencil}
                  kind={waiting.length ? "" : "primary"}
                  onClick={() => profile(node)}
                >
                  แก้ไข
                </Button>
              )}
              {active === "info" && ask && (
                <Button kind="primary" onClick={() => request(node)}>
                  ขอให้ช่วยแนะนำ
                </Button>
              )}
            </div>
          </header>
          {hasBook && (
            <Tabs
              active={active}
              onChange={(next) => {
                showTab(next);
                body.current?.scrollTo(0, 0);
              }}
              tabs={[
                { id: "info", label: "ข้อมูล" },
                { id: "notes", label: "โน้ต" },
                { id: "history", label: "ประวัติการแก้ไข" },
              ]}
            />
          )}
          <div className="n-record-layout" data-section={active}>
            <div className="n-record-work">
              {active === "notes" ? (
                <NetworkNotes
                  key={saved}
                  review={review}
                  node={node}
                  editPrivate={
                    mayEditPersonal ? () => profile(node) : undefined
                  }
                />
              ) : active === "history" ? (
                <NetworkHistory node={node} />
              ) : (
                <>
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
                  {node.central && node.note && (
                    <section className="n-note-preview">
                      <div className="section-head">
                        <h3>โน้ตของทีม</h3>
                        <Button
                          kind="quiet"
                          onClick={() => {
                            showTab("notes");
                            body.current?.scrollTo(0, 0);
                          }}
                        >
                          เปิดโน้ต <ArrowRight size={15} />
                        </Button>
                      </div>
                      <p className="network-prose">{node.note}</p>
                    </section>
                  )}
                  {summary && !waiting.length && (
                    <section>
                      <Introduction record={summary} select={select} inline />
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
                          <Button onClick={() => contribute(node)}>
                            ส่งหัวข้อเข้าฐานกลาง
                          </Button>
                        </>
                      )}
                    </section>
                  )}

                  {own && can("network.archive") && (
                    <Button kind="flat" onClick={archive}>
                      เก็บเข้าคลัง
                    </Button>
                  )}
                </>
              )}
            </div>
            <NetworkDetails node={node} canEdit={canEdit} />
          </div>
        </div>
      </div>
    </article>
  );
}
