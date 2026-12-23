import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Drawer,
  Menu,
  Modal,
  Select,
  UnstyledButton,
  Tabs as MantineTabs,
  ActionIcon as MantineActionIcon,
  Button as MantineButton,
  TextInput,
  Progress,
  Anchor as MantineAnchor,
} from "@mantine/core";

import { useMediaQuery } from "@mantine/hooks";
import {
  ArrowLeft,
  ArrowRight,
  BookUser,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Clock3,
  ContactRound,
  FilePenLine,
  FlaskConical,
  Headphones,
  History,
  Inbox,
  ListChecks,
  ListFilter,
  Menu as MenuIcon,
  PanelLeft,
  PhoneCall,
  PhoneIncoming,
  RotateCcw,
  Search,
  Send,
  UsersRound,
  X,
} from "lucide-react";
import logo from "@c2t/brand/c2t-wordmark.svg";
import {
  type Person,
  type Draft,
  type DB,
  type Role,
  type Failure,
  type View,
  type Tab,
  type Owner,
  seed,
  readDB,
  storageKey,
  draftKey,
  events,
  people,
  uid,
  format,
  addMinutes,
  bucket,
  allowed,
  emptyDraft,
  reply,
  logCall,
  openRequest,
  transfer,
  handover,
} from "./model";
import { Details, Portrait, Status, type Update } from "./Details";
import { Lead } from "./Lead";
import "./workspace.css";

const nav = {
  queue: { label: "คิวติดตาม", icon: PhoneCall },
  members: { label: "สมาชิก", icon: BookUser },
  tickets: { label: "เคสบริการ", icon: Headphones },
  history: { label: "ประวัติการโทร", icon: History },
  assign: { label: "จัดสรรงาน", icon: UsersRound },
  overdue: { label: "เกินเวลานัด", icon: Clock3 },
  first: { label: "ยังไม่เคยโทร", icon: PhoneIncoming },
  drafts: { label: "แบบร่าง", icon: FilePenLine },
};
const tabs = { now: "ต้องติดต่อ", later: "นัดไว้", done: "จบงาน" };
const failures: Record<Failure, string> = {
  none: "ปกติ",
  lost: "เน็ตหลุดหลังบันทึกแล้ว",
  partial: "บันทึกสายได้ แต่เปิดเคสไม่สำเร็จ",
  offline: "ออฟไลน์ก่อนบันทึก",
};
const userKey = "rm-workspace-preview-user";
function initial() {
  try {
    return readDB();
  } catch {
    return seed();
  }
}

function lastMessage(p: Person) {
  return (
    p.tickets
      .map((t) => t.messages[0]?.time || "")
      .sort()
      .at(-1) || ""
  );
}
export default function App() {
  const [db, setDB] = useState<DB>(initial);
  const [transferFrom, selectTransfer] = useState<Owner | null>(null);
  const [token] = useState(uid);
  const [role, setRole] = useState<Role>(
    () => (sessionStorage.getItem(userKey) as Role) || "pim",
  );
  const [meeting, setMeeting] = useState(
    () => sessionStorage.getItem(userKey + ".event") || events[0].id,
  );
  const [resume] = useState(() => {
    const key = sessionStorage.getItem(userKey + ".resume");
    return db.rooms[meeting].members.find(
      (p) =>
        p.id === key &&
        allowed(role, p) &&
        db.suspended !== role &&
        db.drafts[draftKey(role, p.id)],
    );
  });
  const [view, setView] = useState<View>(() =>
    resume && bucket(resume, db.time) !== "now" ? "drafts" : "queue",
  );
  const [tab, setTab] = useState<Tab>("now");
  const [term, setTerm] = useState("");
  const [language, languageFilter] = useState("ทุกภาษา");
  const [picked, pick] = useState(resume?.id || "");
  const [hold, setHold] = useState(resume?.id || "");
  const [done, setDone] = useState("");
  const [phonePage, showPhone] = useState(!!resume);
  const [dialog, setDialog] = useState<
    "" | "sim" | "reset" | "summary" | "release"
  >("");
  const [navOpen, setNavOpen] = useState(false);
  const [collapsed, collapse] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, tell] = useState("");
  const [receiptId, setReceiptId] = useState("");
  const [confirmedDate, confirmDate] = useState("");
  const [dateInfo, showDateInfo] = useState(false);
  const [error, setError] = useState(false);
  const [failure, fail] = useState<Failure>("none");
  const [loadFailed, loadFail] = useState(false);
  const [loading, setLoading] = useState(false);
  const queueRef = useRef<HTMLDivElement>(null);
  const scroll = useRef(0);
  const caseOrigin = useRef<{
    view: View;
    term: string;
    language: string;
    id: string;
    scroll: number;
  } | null>(null);
  const returnFocus = useRef(false);
  const small = useMediaQuery("(max-width: 735px)", false);
  const narrow = useMediaQuery("(max-width: 1120px)", false);
  const room = db.rooms[meeting];
  const event = events.find((e) => e.id === meeting)!;
  const now = db.time;
  const end = room.end || event.end;
  const reviewDate = !!room.changes && confirmedDate !== meeting + room.day;
  const savedPerson = room.members.find(
    (p) => p.id === receiptId && allowed(role, p),
  );
  const reviewing = !!reviewDate || now >= end;
  const isLead = role === "lead";
  const suspended = role === db.suspended;
  const accessible = room.members
    .filter(() => !suspended)
    .map((p) => ({
      ...p,
      tickets: p.tickets.filter((t) => isLead || (t.owner || p.owner) === role),
    }));
  const mine = accessible.filter((p) => allowed(role, p));
  const caseOwners = accessible.filter((p) => p.tickets.length);
  const due =
    room.cancelled || reviewing
      ? []
      : mine.filter((p) => bucket(p, now) === "now");
  const ordered = [...mine].sort(
    (a, b) =>
      (a.due || "z").localeCompare(b.due || "z") ||
      Number(!a.calls.length) - Number(!b.calls.length) ||
      a.num - b.num,
  );
  const data: Record<View, Person[]> = {
    queue: ordered.filter(
      (p) =>
        bucket(p, now) === tab &&
        (!(room.cancelled || reviewing) || tab === "done"),
    ),
    members: mine,
    tickets: caseOwners.sort((a, b) =>
      lastMessage(b).localeCompare(lastMessage(a)),
    ),
    history: mine
      .filter((p) => p.calls.length)
      .sort((a, b) => b.calls[0].time.localeCompare(a.calls[0].time)),
    assign: room.members,
    overdue: ordered.filter((p) => due.includes(p) && p.due < now),
    first: due.filter((p) => !p.calls.length),
    drafts: mine.filter((p) => db.drafts[draftKey(role, p.id)]),
  };
  const rows = data[view].filter(
    (p) =>
      [
        p.name,
        p.member,
        p.company,
        p.phone,
        ...(view === "tickets"
          ? p.tickets.flatMap((t) => [
              t.title,
              t.ref,
              ...t.messages.map((m) => m.text),
            ])
          : []),
      ]
        .join(" ")
        .toLowerCase()
        .includes(term.toLowerCase().trim()) &&
      (language === "ทุกภาษา" || language === p.lang),
  );
  const claim = token + "/" + role;
  const member =
    (view === "tickets" ? caseOwners : mine).find(
      (p) =>
        p.id === hold &&
        (db.drafts[draftKey(role, p.id)] || p.claim === claim || p.id === done),
    ) ||
    rows.find((p) => p.id === picked) ||
    rows[0];
  const id = member?.id;
  const myActive = room.members.find((p) => p.claim === claim);
  const draftId = draftKey(role, id);
  const stored = db.drafts[draftId];
  const d = stored || emptyDraft(member?.rev ?? 0);
  const active = !!member && member.claim === claim;
  const last = rows.every((p) => p.id === id);
  const memberCompleted = done === id && !!id;
  const progress = mine.filter((p) => p.answer !== "waiting").length;
  const selectedBefore = useRef("");
  const savedFocus = useRef<HTMLElement | null>(null);
  const measured = mine.filter((p) =>
    p.calls.some((c) => c.ref !== "seed"),
  ).length;
  useEffect(() => {
    const sync = (ev: StorageEvent) => {
      if (ev.key !== storageKey) return;
      const next = initial();
      if (next.suspended === role) {
        setDialog("");
        setNavOpen(false);
        setTerm("");
        setHold("");
        pick("");
        setDone("");
        showPhone(false);
        tell("");
      }
      setDB(next);
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [role]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => tell(""), 4400);
    return () => clearTimeout(t);
  }, [notice]);
  useLayoutEffect(() => {
    if (!id) return;
    if (selectedBefore.current !== id) {
      const elm = queueRef.current?.querySelector<HTMLElement>(
        "[aria-current=true]",
      );
      if (elm) elm.scrollIntoView({ block: "nearest" });
      if (
        selectedBefore.current &&
        (!small || phonePage) &&
        !document.activeElement?.matches(".search input")
      )
        document
          .querySelector<HTMLElement>("#person-name")
          ?.focus({ preventScroll: true });
      selectedBefore.current = id;
    }
  }, [id, phonePage, small]);
  useEffect(() => {
    function releaseOnExit() {
      const s = readDB();
      let released = false;
      for (const r of Object.values(s.rooms))
        for (const p of r.members) {
          if (p.claim?.startsWith(token + "/")) {
            delete p.claim;
            released = true;
          }
        }
      if (released) localStorage.setItem(storageKey, JSON.stringify(s));
    }
    window.addEventListener("pagehide", releaseOnExit);
    return () => window.removeEventListener("pagehide", releaseOnExit);
  }, [token]);
  function write(change: (s: DB) => void) {
    try {
      const fresh = readDB();
      change(fresh);
      localStorage.setItem(storageKey, JSON.stringify(fresh));
      setError(false);
      setDB(fresh);
      return true;
    } catch {
      setError(true);
      tell("เก็บข้อมูลในเครื่องไม่ได้ · กรุณาตรวจพื้นที่และสิทธิ์ของเบราว์เซอร์");
      return false;
    }
  }
  const mutate: Update = (fn) => {
    write((s) => {
      const p = s.rooms[meeting].members.find((r) => r.id === id);
      if (
        p &&
        s.suspended !== role &&
        (allowed(role, p) ||
          (view === "tickets" && p.tickets.some((t) => t.owner === role)))
      )
        fn(s, p);
    });
  };
  function modify(patch: Partial<Draft>) {
    const next = { ...d, ...patch };
    sessionStorage.setItem(userKey + ".resume", id);
    setHold(id);
    pick(id);
    setDone("");
    if (
      !write((s) => {
        const subject = s.rooms[meeting].members.find((r) => r.id === id);
        if (
          !subject ||
          !allowed(role, subject) ||
          s.suspended === role ||
          (subject.claim && subject.claim !== claim)
        )
          return;
        s.drafts[draftId] = next;
      })
    ) {
      setDB({ ...db, drafts: { ...db.drafts, [draftId]: next } });
    }
  }
  function clear() {
    write((s) => {
      delete s.drafts[draftId];
    });
    setHold(active ? id : "");
  }
  function canLeave() {
    if (busy || error) {
      tell("รอให้เก็บข้อมูลสำเร็จก่อน");
      return false;
    }
    if (myActive) {
      setDialog("release");
      return false;
    }
    return true;
  }
  function deselect() {
    setHold("");
    setDone("");
    pick("");
    showPhone(false);
  }
  function changeView(next: View, filter: Tab = "now") {
    if (!canLeave()) return;
    caseOrigin.current = null;
    setView(next);
    setNavOpen(false);
    setTab(filter);
    setTerm("");
    languageFilter("ทุกภาษา");
    deselect();
    queueRef.current?.scrollTo(0, 0);
  }
  function switchRole(r: Role) {
    if (!canLeave()) return;
    sessionStorage.setItem(userKey, r);
    setRole(r);
    changeView(r === "lead" ? "assign" : "queue");
    setDialog("");
    tell("มุมมอง " + people[r] + " · " + (r === "lead" ? "RM Lead" : "RM"));
  }
  function changeEvent(eid: string) {
    if (!canLeave()) return;
    setMeeting(eid);
    sessionStorage.setItem(userKey + ".event", eid);
    changeView(isLead ? "assign" : "queue");
    setDialog("");
  }
  function choose(p: Person) {
    if (p.id !== id && !canLeave()) return;
    scroll.current = queueRef.current?.scrollTop || 0;
    pick(p.id);
    setHold(p.id);
    setDone("");
    showPhone(true);
  }
  function back() {
    showPhone(false);
    requestAnimationFrame(() => {
      if (queueRef.current) queueRef.current.scrollTop = scroll.current;
      queueRef.current
        ?.querySelector<HTMLElement>("[aria-current=true]")
        ?.focus({ preventScroll: true });
    });
  }
  function leaveCase() {
    const source = caseOrigin.current;
    if (!source || !mine.some((person) => person.id === source.id)) {
      changeView("queue");
      return;
    }
    setView(source.view);
    setTerm(source.term);
    languageFilter(source.language);
    pick(source.id);
    setHold(source.id);
    scroll.current = source.scroll;
    requestAnimationFrame(() => queueRef.current?.scrollTo(0, source.scroll));
    caseOrigin.current = null;
  }
  function moveNext() {
    const idx = rows.findIndex((p) => p.id === id);
    const next = rows[idx + 1] || rows.find((p) => p.id !== id);
    setHold("");
    setDone("");
    if (last || !next) {
      deselect();
      setDialog("summary");
      return;
    }
    pick(next.id);
    if (small) showPhone(true);
  }
  function call() {
    if (navigator.locks)
      void navigator.locks.request(storageKey + ".call", claimCall);
    else claimCall();
  }
  function claimCall() {
    let accepted = false;
    mutate((s, p) => {
      if (p.claim === claim) {
        delete p.claim;
        if (!d.outcome && !d.follow && !d.note && !d.request && !d.sync)
          delete s.drafts[draftId];
        return;
      }
      if (
        s.rooms[meeting].cancelled ||
        s.rooms[meeting].changes !== room.changes ||
        reviewDate ||
        p.claim ||
        bucket(p, s.time) !== "now" ||
        p.rev !== member.rev ||
        s.time >= end
      ) {
        tell("สถานะเปลี่ยนแล้ว ตรวจนัดและคำตอบก่อนโทร");
        return;
      }
      p.claim = claim;
      accepted = true;
    });
    if (accepted) {
      setHold(id);
      pick(id);
      if (!stored) modify({});
    } else if (active) tell("สิ้นสุดสายจำลองแล้ว · บันทึกผลเมื่อพร้อม");
  }
  function save() {
    if (busy || error || !stored) return;
    const collided =
      d.revision !== member.rev && (!d.sync || d.sync === "offline");
    setBusy(true);
    window.setTimeout(() => {
      let saved = false,
        receipt = "";
      const ok = write((s) => {
        const p = s.rooms[meeting].members.find((r) => r.id === id);
        if (
          !p ||
          s.suspended === role ||
          !allowed(role, p) ||
          s.rooms[meeting].cancelled ||
          s.rooms[meeting].changes !== room.changes ||
          (p.claim && p.claim !== claim)
        ) {
          tell("สิทธิ์หรืองานเปลี่ยนแล้ว โปรดตรวจอีกครั้ง");
          return;
        }
        if ((!d.sync || d.sync === "offline") && p.rev !== member.rev) {
          tell("มีคำตอบใหม่ โปรดตรวจอีกครั้ง");
          return;
        }
        const draft = s.drafts[draftId];
        if (!draft || draft.action !== d.action) {
          tell("ข้อมูลเปลี่ยนแล้ว กรุณาตรวจผลเดิม");
          return;
        }
        if (!d.sync && p.answer === "waiting" && d.follow && d.when <= s.time) {
          tell("เวลานัดผ่านไปแล้ว เลือกเวลาใหม่");
          return;
        }
        if (failure === "offline" && !d.sync) {
          draft.sync = "offline";
          return;
        }
        if (d.sync === "partial") {
          openRequest(p, d, s.time, role);
        } else if (d.sync !== "lost") {
          const final = {
            ...d,
            answer: collided && p.answer !== "waiting" ? "" : d.answer,
          };
          logCall(p, final, s, role);
          if (final.request) {
            if (failure === "partial" && !d.sync) {
              draft.sync = "partial";
              return;
            }
            openRequest(p, final, s.time, role);
          }
          if (failure === "lost" && !d.sync) {
            draft.sync = "lost";
            return;
          }
        }
        const ticket = p.tickets.find((t) =>
          t.messages.some((m) => m.ref === d.action),
        );
        if (ticket)
          receipt =
            " · เคส " + ticket.ref + " · " + people[ticket.owner || p.owner];
        delete s.drafts[draftId];
        saved = true;
      });
      setBusy(false);
      fail("none");
      if (!ok || !saved) return;
      setReceiptId(id);
      tell("บันทึก " + member.name + " แล้ว" + receipt);
      if (collided || d.sync || view === "history" || view === "members") {
        setDone(id);
        setHold(id);
      } else moveNext();
    }, 260);
  }
  function memberReply(a: "yes" | "no") {
    const origin = savedFocus.current;
    const keep = !!stored || active || view === "members";
    mutate((s, p) => reply(p, a, s));
    if (keep) setHold(id);
    else {
      setHold("");
      pick("");
      showPhone(false);
    }
    setDialog("");
    tell(member.name + (a === "yes" ? " ยืนยันเข้าร่วมแล้ว" : " แจ้งว่าไม่มาแล้ว"));
    if (keep && returnFocus.current)
      setTimeout(() => origin?.focus({ preventScroll: true }), 260);
  }
  function simulator() {
    selectTransfer(null);
    setDialog("sim");
  }
  function reload() {
    setLoading(true);
    loadFail(false);
    setTimeout(() => {
      setDB(initial());
      setLoading(false);
    }, 500);
  }
  function assign(ids: string[], to: Owner, expected: string) {
    let n = 0,
      skip = 0;
    const ok = write((s) => {
      const r = s.rooms[meeting];
      if (
        !isLead ||
        r.cancelled ||
        r.changes !== room.changes ||
        reviewing ||
        s.suspended === to
      ) {
        skip = -1;
        tell("มอบหมายไม่ได้ โปรดตรวจผู้รับและกิจกรรม");
        return;
      }
      const snapshot = r.members
        .filter((p) => ids.includes(p.id))
        .map((p) => [
          p.id,
          p.rev,
          p.assigned,
          bucket(p, s.time) === "now" && !p.claim,
        ]);
      if (JSON.stringify(snapshot) !== expected) {
        tell("ข้อมูลเปลี่ยนแปลง ตรวจรายชื่ออีกครั้ง");
        skip = -1;
        return;
      }
      r.members
        .filter((p) => ids.includes(p.id))
        .forEach((p) => {
          if (
            p.claim ||
            bucket(p, s.time) !== "now" ||
            p.assigned === to ||
            p.rev !== room.members.find((m) => m.id === p.id)?.rev
          ) {
            skip++;
            return;
          }
          p.assigned = to;
          p.rev++;
          n++;
        });
    });
    return ok && skip >= 0
      ? "มอบหมายให้" +
          people[to] +
          " " +
          n +
          " งาน · ข้าม " +
          skip +
          " งานที่มีเจ้าของเดิมหรือสถานะเปลี่ยน"
      : "";
  }
  const panel = (
    <div className="navInner">
      <div className="brand">
        <img src={logo} alt="C2T" />
        Workspace
      </div>
      <Menu width={185} position="bottom-start" shadow="md">
        <Menu.Target>
          <UnstyledButton className="cohort">
            <span className="cohortMark">
              <UsersRound size={16} />
            </span>
            รุ่น {event.cohort}
            <ChevronsUpDown size={15} />
          </UnstyledButton>
        </Menu.Target>
        <Menu.Dropdown>
          {[1, 2].map((num) => (
            <Menu.Item
              key={num}
              leftSection={<UsersRound size={15} />}
              onClick={() => changeEvent(num === 1 ? "e1" : "e3")}
            >
              รุ่น {num}
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>
      {(
        [
          ["assign", "queue", "members", "tickets", "history"],
          ["overdue", "first", "drafts"],
        ] as View[][]
      ).map((section, j) => (
        <nav key={j}>
          <p>{j ? "ตัวกรองด่วน" : "งานของฉัน"}</p>
          {section
            .filter((k) => isLead || k !== "assign")
            .map((k) => {
              const Icon = nav[k].icon;
              const count =
                k === "queue"
                  ? due.length
                  : k === "tickets"
                    ? data.tickets.reduce(
                        (sum, p) =>
                          sum +
                          p.tickets.filter((t) => t.status === "รอทีมตอบ")
                            .length,
                        0,
                      )
                    : j
                      ? data[k].length
                      : 0;
              return (
                <UnstyledButton
                  className={"navItem " + (view === k ? "chosen" : "")}
                  aria-current={view === k ? "page" : undefined}
                  key={k}
                  onClick={() => changeView(k)}
                >
                  <Icon size={18} />
                  {nav[k].label}
                  {!!count && <span>{count}</span>}
                </UnstyledButton>
              );
            })}
        </nav>
      ))}
      <section className="progressBox">
        <div className="line">
          <strong>ตอบแล้ว</strong>
          <span>
            {progress}/{mine.length}
          </span>
        </div>
        <Progress
          my={10}
          size={6}
          aria-label="ตอบแล้ว"
          value={(100 * progress) / (mine.length || 1)}
        />
        <small>รอคำตอบอีก {mine.length - progress} คน</small>
      </section>
      <UnstyledButton className="navFoot" onClick={() => setDialog("summary")}>
        <ListChecks size={17} />
        สรุปการติดตาม <ChevronRight size={15} />
      </UnstyledButton>
    </div>
  );
  function filterChanged() {
    if (!canLeave()) return false;
    setHold("");
    pick("");
    setDone("");
    queueRef.current?.scrollTo(0, 0);
    return true;
  }
  const feedback = notice && (
    <div className="snack" role="status">
      <CheckCircle2 size={17} />
      <span>{notice}</span>
      {notice.startsWith("บันทึก ") &&
        savedPerson &&
        savedPerson.id !== id &&
        !myActive && (
          <MantineAnchor
            component="button"
            type="button"
            className="receiptLink"
            onClick={() => {
              if (!canLeave()) return;
              changeView("history");
              choose(savedPerson);
              tell("");
            }}
          >
            ดูประวัติ
          </MantineAnchor>
        )}
      <MantineActionIcon aria-label="ปิดการแจ้งผล" onClick={() => tell("")}>
        <X size={16} />
      </MantineActionIcon>
    </div>
  );
  const waitingCount = mine.filter((p) => p.answer === "waiting").length;
  return (
    <div
      className={
        "rmShell " +
        (collapsed ? "collapsed " : "") +
        (phonePage ? "showPerson" : "")
      }
    >
      {!suspended && !narrow && !collapsed && (
        <aside className="rail">{panel}</aside>
      )}
      <Drawer
        opened={navOpen}
        onClose={() => setNavOpen(false)}
        position="left"
        size={244}
        withCloseButton={false}
        padding={0}
      >
        <div className="rail popRail">{panel}</div>
      </Drawer>
      <div className="work">
        <header className="header">
          {suspended ? null : small && phonePage ? (
            <MantineActionIcon
              className="square"
              aria-label="กลับคิว"
              onClick={back}
            >
              <ArrowLeft />
            </MantineActionIcon>
          ) : (
            <MantineActionIcon
              className="square"
              aria-label="เมนู"
              onClick={() => (narrow ? setNavOpen(true) : collapse(!collapsed))}
            >
              {narrow ? <MenuIcon size={20} /> : <PanelLeft size={19} />}
            </MantineActionIcon>
          )}
          <span className="headRule" />
          <Menu shadow="md" width={270} position="bottom-start">
            <Menu.Target>
              <UnstyledButton className="meeting" disabled={suspended}>
                <CalendarDays size={17} />
                <span>
                  {(narrow || collapsed) && "รุ่น " + event.cohort + " · "}
                  {room.title}
                  <small className="onNarrow">
                    {room.cancelled
                      ? "ยกเลิก"
                      : room.day + " · " + event.hours + " น."}
                  </small>
                </span>
                <ChevronDown size={15} />
              </UnstyledButton>
            </Menu.Target>
            <Menu.Dropdown>
              {events.map((e) => (
                <Menu.Item
                  key={e.id}
                  onClick={() => changeEvent(e.id)}
                  rightSection={meeting === e.id ? <Check size={15} /> : null}
                >
                  รุ่น {e.cohort} · {e.title}
                </Menu.Item>
              ))}
            </Menu.Dropdown>
          </Menu>
          <span className="eventDate">
            {room.cancelled ? "ยกเลิก" : room.day + " · " + event.hours + " น."}
          </span>
          <div className="rightHead">
            <UnstyledButton
              className="simButton"
              disabled={suspended}
              onPointerDown={() => {
                const origin = document.activeElement;
                returnFocus.current = origin instanceof HTMLTextAreaElement;
                if (returnFocus.current)
                  savedFocus.current = origin as HTMLTextAreaElement;
              }}
              title="จำลองสถานการณ์"
              aria-label="จำลองสถานการณ์"
              onClick={simulator}
            >
              <FlaskConical size={16} />
              <span>จำลองสถานการณ์</span>
              <b>เดโม</b>
            </UnstyledButton>
            <Menu shadow="md" width={232} position="bottom-end">
              <Menu.Target>
                <UnstyledButton
                  className="persona"
                  title="สลับบทบาท"
                  aria-label="สลับบทบาท"
                >
                  <span className="face">
                    {role === "pim" ? "พ" : role === "nan" ? "น" : "ภ"}
                  </span>
                  <span>
                    {people[role]}
                    <small>{isLead ? "RM Lead" : "RM"}</small>
                  </span>
                  <ChevronDown size={14} />
                </UnstyledButton>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>ทดลองสลับผู้ใช้</Menu.Label>
                {(Object.keys(people) as Role[]).map((r) => (
                  <Menu.Item
                    key={r}
                    onClick={() => switchRole(r)}
                    rightSection={role === r ? <Check size={16} /> : null}
                  >
                    {people[r]} · {r === "lead" ? "RM Lead" : "RM"}
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>
          </div>
        </header>
        {!suspended && feedback}
        {!suspended && (room.cancelled || reviewing) && (
          <div className="dateNotice">
            <CalendarDays size={16} />
            <span>
              {room.cancelled
                ? "ยกเลิกกิจกรรมแล้ว · หยุดคิวโทร"
                : now >= end
                  ? "กิจกรรมสิ้นสุดแล้ว"
                  : "เลื่อนกิจกรรม · หยุดตามนัดเดิม"}
            </span>
            <MantineAnchor
              component="button"
              type="button"
              className="link"
              onClick={() => showDateInfo(true)}
            >
              ดูรายละเอียดนัด
            </MantineAnchor>
          </div>
        )}
        {suspended ? (
          <div className="empty" role="status">
            <ContactRound />
            <h2>บัญชีถูกพักการใช้งาน</h2>
            <p>งานอยู่กับผู้รับช่วงแล้ว สลับบทบาทเพื่อทดลองต่อ</p>
          </div>
        ) : loadFailed || loading ? (
          <div className="empty">
            <Inbox />
            <h2>{loading ? "กำลังโหลดคิว…" : "โหลดคิวไม่ได้"}</h2>
            {!loading && (
              <MantineButton
                variant="default"
                className="secondary"
                onClick={reload}
              >
                ลองใหม่
              </MantineButton>
            )}
          </div>
        ) : view === "assign" && isLead ? (
          <Lead
            key={meeting + db.suspended}
            cohort={event.cohort}
            suspended={db.suspended}
            now={now}
            room={room}
            stopped={reviewing || room.cancelled}
            delegate={assign}
            open={(p) => {
              setView("members");
              choose(p);
            }}
          />
        ) : (
          <main className="panes">
            <section className="queue">
              <div className="queueTop">
                <div className="line">
                  <h1>
                    {nav[view].label}
                    <span>{rows.length}</span>
                  </h1>
                  <span className="demoTime">
                    <Clock3 size={14} />
                    เวลาไทย {now.slice(-5)}
                  </span>
                </div>
                <div className="inline">
                  <div className="search">
                    <Search size={17} />
                    <TextInput
                      variant="unstyled"
                      className="admin-field"
                      aria-label="ค้นหา"
                      value={term}
                      onChange={(e) => {
                        if (filterChanged()) setTerm(e.target.value);
                      }}
                      placeholder={
                        view === "tickets"
                          ? "ชื่อ เลขเคส หรือข้อความ"
                          : "ค้นหาชื่อ เบอร์โทร หรือรหัส"
                      }
                    />
                    {term && (
                      <MantineActionIcon
                        aria-label="ล้างคำค้น"
                        onClick={() => {
                          setTerm("");
                          filterChanged();
                        }}
                      >
                        <X size={16} />
                      </MantineActionIcon>
                    )}
                  </div>
                  <Menu position="bottom-end" width={155} shadow="md">
                    <Menu.Target>
                      <MantineActionIcon
                        aria-label="กรองภาษา"
                        className={
                          "secondary square " +
                          (language === "ทุกภาษา" ? "" : "selected")
                        }
                      >
                        <ListFilter size={18} />
                      </MantineActionIcon>
                    </Menu.Target>
                    <Menu.Dropdown>
                      <Menu.Label>ภาษา</Menu.Label>
                      {["ทุกภาษา", "จีน", "ไทย", "อังกฤษ"].map((l) => (
                        <Menu.Item
                          key={l}
                          onClick={() => {
                            if (filterChanged()) languageFilter(l);
                          }}
                          rightSection={
                            language === l ? <Check size={16} /> : null
                          }
                        >
                          {l}
                        </Menu.Item>
                      ))}
                    </Menu.Dropdown>
                  </Menu>
                </div>
                {language !== "ทุกภาษา" && (
                  <UnstyledButton
                    className="filterTag"
                    onClick={() => languageFilter("ทุกภาษา")}
                  >
                    ภาษา{language} <X size={14} />
                  </UnstyledButton>
                )}
                {view === "queue" && (
                  <MantineTabs
                    unstyled
                    value={tab}
                    onChange={(t) => {
                      if (t) changeView("queue", t as Tab);
                    }}
                  >
                    <MantineTabs.List className="tabs">
                      {(Object.keys(tabs) as Tab[]).map((t) => (
                        <MantineTabs.Tab key={t} value={t}>
                          {tabs[t]}{" "}
                          <span>
                            {(room.cancelled || reviewing) && t !== "done"
                              ? 0
                              : mine.filter((p) => bucket(p, now) === t).length}
                          </span>
                        </MantineTabs.Tab>
                      ))}
                    </MantineTabs.List>
                  </MantineTabs>
                )}
              </div>
              <div className="rowScroll" ref={queueRef}>
                {rows.map((p) => {
                  const overdue = p.due && p.due < now;
                  const time = p.due
                    ? format(p.due, now).replace("วันนี้ ", "")
                    : "";
                  const ticket = p.tickets[0];
                  return (
                    <UnstyledButton
                      type="button"
                      key={p.id}
                      className="personRowBtn"
                      aria-current={p.id === id}
                      onClick={() => choose(p)}
                    >
                      <Portrait p={p} />
                      <span className="rowName">
                        <strong>
                          {p.name}
                          {rows.some(
                            (r) => r.id !== p.id && r.name === p.name,
                          ) && " · " + p.member}
                          {db.drafts[draftKey(role, p.id)] && (
                            <FilePenLine size={13} />
                          )}
                        </strong>
                        <small>
                          {view === "tickets"
                            ? ticket?.title
                            : view === "history"
                              ? p.calls[0]?.text
                              : p.claim
                                ? "กำลังติดต่อ"
                                : p.review
                                  ? "รอหัวหน้าตรวจ"
                                  : p.due
                                    ? p.reason + " · " + p.lang
                                    : p.member + " · " + p.lang}
                        </small>
                      </span>
                      {view === "tickets" ? (
                        <small>{ticket?.status}</small>
                      ) : view === "history" ? (
                        <small>{format(p.calls[0].time, now)}</small>
                      ) : !p.due ? (
                        <Status answer={p.answer} />
                      ) : overdue ? (
                        <span className="late">
                          <Clock3 size={12} />
                          {time}
                        </span>
                      ) : p.due === now ? (
                        <span
                          className={"dotLabel " + (!p.sent ? "failed" : "")}
                        >
                          <i />
                          {p.sent ? "รอติดต่อ" : "ส่งไม่ถึง"}
                        </span>
                      ) : (
                        <small>{time}</small>
                      )}
                    </UnstyledButton>
                  );
                })}
                {!rows.length && (
                  <div className="empty">
                    <Inbox />
                    <h3>
                      {term || language !== "ทุกภาษา"
                        ? "ไม่มีผลลัพธ์"
                        : "ไม่มีงานในคิวนี้"}
                    </h3>
                    {term || language !== "ทุกภาษา" ? (
                      <MantineAnchor
                        component="button"
                        type="button"
                        className="link"
                        onClick={() => changeView(view, tab)}
                      >
                        ล้างตัวกรอง
                      </MantineAnchor>
                    ) : (
                      !room.cancelled &&
                      !reviewing &&
                      view === "queue" &&
                      ordered.find((p) => p.due > now) && (
                        <small>
                          นัดถัดไป{" "}
                          {format(ordered.find((p) => p.due > now)!.due, now)}
                        </small>
                      )
                    )}
                  </div>
                )}
              </div>
            </section>
            <section className="details">
              {member ? (
                <Details
                  suspended={db.suspended}
                  key={meeting + id + role + view}
                  p={member}
                  role={role}
                  now={now}
                  d={d}
                  modify={modify}
                  dirty={!!stored}
                  startCall={call}
                  active={active}
                  otherCall={!!member.claim && !active}
                  save={save}
                  clear={clear}
                  update={mutate}
                  busy={busy}
                  last={last}
                  onNext={moveNext}
                  completed={memberCompleted}
                  showCase={view === "tickets"}
                  onCases={() => {
                    if (canLeave()) {
                      caseOrigin.current = {
                        view,
                        term,
                        language,
                        id,
                        scroll: small
                          ? scroll.current
                          : queueRef.current?.scrollTop || 0,
                      };
                      setView("tickets");
                      setTerm("");
                      languageFilter("ทุกภาษา");
                      choose(member);
                    }
                  }}
                  storageError={error}
                  cancelled={room.cancelled}
                  scopeChanged={reviewing}
                  end={end}
                  goBack={leaveCase}
                />
              ) : (
                <div className="empty">
                  <ContactRound />
                  <h3>เลือกรายชื่อจากคิว</h3>
                </div>
              )}
            </section>
          </main>
        )}
      </div>

      <Modal
        opened={dateInfo}
        title="กำหนดการล่าสุด"
        onClose={() => showDateInfo(false)}
      >
        <div className="demoPanel">
          <strong>
            รุ่น {event.cohort} · {room.title}
          </strong>
          <p>
            {room.cancelled
              ? "ยกเลิกกิจกรรมแล้ว"
              : room.day + " · " + event.hours + " น. เวลาไทย"}
          </p>
          {!!room.changes && (
            <p>เลื่อนจาก {event.date} เนื่องจากเปลี่ยนรอบการจัดงาน</p>
          )}
          <p>
            เก็บประวัติและเคสบริการไว้ตามเดิม
            {reviewDate && !room.cancelled ? " ในเดโมนี้ตามต่อเฉพาะงานที่ยังค้าง" : ""}
          </p>
          <MantineButton
            className="primary"
            onClick={() => {
              confirmDate(meeting + room.day);
              showDateInfo(false);
            }}
          >
            {reviewDate && !room.cancelled && now < end
              ? "รับทราบและเปิดคิวตามนัดใหม่"
              : "ปิด"}
          </MantineButton>
        </div>
      </Modal>
      <Modal
        title="จำลองสถานการณ์"
        opened={dialog === "sim"}
        onClose={() => setDialog("")}
        size={476}
      >
        <div className="demoPanel">
          <p className="muted">
            ข้อมูลสมมติในเบราว์เซอร์นี้เท่านั้น ไม่มีการโทรหรือส่งข้อความออกไป
          </p>
          {!suspended && member && view !== "assign" && (
            <>
              <h3>มุมสมาชิก · {member.name}</h3>
              <p className="meta">RM หลัก · {people[member.owner]}</p>
              {member.ownerNotice && (
                <div className="notice info">{member.ownerNotice}</div>
              )}
              <div className="line">
                <span>{room.title}</span>
                <Status answer={member.answer} />
              </div>
              <div className="inline wrap">
                <MantineButton
                  className="primary"
                  disabled={room.cancelled || busy}
                  onClick={() => memberReply("yes")}
                >
                  <Check size={16} />
                  สมาชิกยืนยันมา
                </MantineButton>
                <MantineButton
                  variant="default"
                  className="secondary"
                  disabled={room.cancelled || busy}
                  onClick={() => memberReply("no")}
                >
                  แจ้งไม่มา
                </MantineButton>
              </div>
              {member.tickets.map((t) => (
                <MantineButton
                  variant="default"
                  className="secondary"
                  key={t.ref}
                  onClick={() => {
                    mutate((s, p) => {
                      const item = p.tickets.find((k) => k.ref === t.ref)!;
                      item.status = "รอทีมตอบ";
                      item.messages.unshift({
                        time: s.time,
                        by: p.name,
                        text: "ขอติดตามเรื่องนี้เพิ่มเติมครับ",
                      });
                    });
                    setDialog("");
                    tell("สมาชิกตอบกลับ · เคสกลับเข้าคิวแล้ว");
                  }}
                >
                  <Send size={16} />
                  ตอบกลับเคส {t.title}
                </MantineButton>
              ))}
              <MantineButton
                variant="default"
                className="secondary"
                disabled={busy || !!db.suspended || view === "tickets"}
                onClick={() => {
                  const name = member.assigned === "pim" ? "nan" : "pim";
                  mutate((_s, p) => transfer(p, name));
                  deselect();
                  setDialog("");
                  tell("โอนงานไปยัง " + people[name] + " แล้ว");
                }}
              >
                จำลองเปลี่ยนผู้ดูแลเป็น
                {member.assigned === "pim" ? people.nan : people.pim}
              </MantineButton>
            </>
          )}
          {isLead && (
            <>
              <h3>โอนงานและพักบัญชี</h3>
              {db.suspended ? (
                <MantineButton
                  variant="default"
                  className="secondary"
                  onClick={() => {
                    write((s) => {
                      delete s.suspended;
                    });
                    setDialog("");
                    tell("เปิดสิทธิ์อีกครั้ง งานที่ส่งต่อยังอยู่กับผู้รับช่วง");
                  }}
                >
                  คืนสิทธิ์ให้{people[db.suspended]}
                </MantineButton>
              ) : transferFrom ? (
                <div>
                  <p>
                    โอนงานทุกกิจกรรมและเคสของ{people[transferFrom]}ให้
                    {people[transferFrom === "pim" ? "nan" : "pim"]} แล้วพักบัญชีเดิม
                    ร่างส่วนตัวจะไม่ถูกส่งต่อ
                  </p>
                  <div className="inline wrap">
                    <MantineButton
                      variant="default"
                      className="secondary"
                      onClick={() => selectTransfer(null)}
                    >
                      ย้อนกลับ
                    </MantineButton>
                    <MantineButton
                      className="primary"
                      onClick={() => {
                        if (write((s) => handover(s, transferFrom))) {
                          setDialog("");
                          selectTransfer(null);
                          tell("โอนงานและพักบัญชีแล้ว");
                        }
                      }}
                    >
                      ยืนยันโอนงานและพักบัญชี
                    </MantineButton>
                  </div>
                </div>
              ) : (
                <div className="inline wrap">
                  {(["pim", "nan"] as Owner[]).map((o) => (
                    <MantineButton
                      variant="default"
                      key={o}
                      className="secondary"
                      onClick={() => selectTransfer(o)}
                    >
                      ส่งเวรแทน{people[o]}
                    </MantineButton>
                  ))}
                </div>
              )}
            </>
          )}
          <h3>ระบบจำลอง · {format(now, "2026-12-01T00:00")} น.</h3>
          <div className="inline wrap">
            {[30, 60, 1440].map((m) => (
              <MantineButton
                variant="default"
                key={m}
                className="secondary"
                onClick={() =>
                  write((s) => {
                    s.time = addMinutes(s.time, m);
                  })
                }
              >
                {m === 1440 ? "+ 1 วัน" : "+" + m + " นาที"}
              </MantineButton>
            ))}
          </div>
          <Select
            label="การบันทึกครั้งถัดไป"
            value={failure}
            onChange={(v) => fail(v as Failure)}
            allowDeselect={false}
            data={(Object.keys(failures) as Failure[]).map((f) => ({
              value: f,
              label: failures[f],
            }))}
          />
          <div className="inline wrap">
            <MantineButton
              variant="default"
              className="secondary"
              onClick={() => {
                loadFail(true);
                setDialog("");
              }}
            >
              จำลองโหลดไม่สำเร็จ
            </MantineButton>
            {!room.changes && (
              <MantineButton
                variant="default"
                className="secondary"
                disabled={room.cancelled || busy}
                onClick={() => {
                  write((s) => {
                    const current = s.rooms[meeting];
                    current.end = addMinutes(event.end, 1440);
                    current.day =
                      Number(current.end.slice(8, 10)) + " ธ.ค. 2026";
                    current.changes++;
                    current.members.forEach((p) => {
                      delete p.claim;
                    });
                  });
                  setDialog("");
                }}
              >
                เลื่อนกิจกรรม 1 วัน
              </MantineButton>
            )}
            <MantineButton
              variant="default"
              className="secondary"
              disabled={busy}
              onClick={() => {
                write((s) => {
                  const current = s.rooms[meeting];
                  current.cancelled = !current.cancelled;
                  current.members.forEach((p) => {
                    delete p.claim;
                  });
                });
                setDialog("");
              }}
            >
              {room.cancelled ? "เปิดกิจกรรมอีกครั้ง" : "ยกเลิกกิจกรรมจำลอง"}
            </MantineButton>
          </div>
          <div className="line">
            <MantineButton
              variant="default"
              className="textBtn"
              onClick={() => setDialog("reset")}
            >
              <RotateCcw size={15} />
              เริ่มเดโมใหม่
            </MantineButton>
            <MantineButton className="primary" onClick={() => setDialog("")}>
              กลับพื้นที่ทำงาน
            </MantineButton>
          </div>
        </div>
      </Modal>
      <Modal
        opened={dialog === "release"}
        onClose={() => setDialog("")}
        title="กำลังจำลองสายอยู่"
      >
        <p>สิ้นสุดสายก่อนเปลี่ยนงาน ร่างจะยังอยู่ในแบบร่างของคุณ</p>
        <MantineButton
          className="primary"
          onClick={() => {
            write((s) => {
              s.rooms[meeting].members.forEach((p) => {
                if (p.claim === claim) delete p.claim;
              });
            });
            setDialog("");
            if (myActive) choose(myActive);
          }}
        >
          สิ้นสุดสาย
        </MantineButton>
      </Modal>
      <Modal
        opened={dialog === "reset"}
        onClose={() => setDialog("")}
        title="เริ่มเดโมใหม่ทั้งหมด?"
      >
        <p>ล้างผลการทดลองและร่างของทุกบทบาทในเบราว์เซอร์นี้</p>
        <div className="line">
          <MantineButton
            variant="default"
            className="textBtn"
            onClick={() => setDialog("")}
          >
            ยกเลิก
          </MantineButton>
          <MantineButton
            className="primary"
            onClick={() => {
              localStorage.removeItem(storageKey);
              sessionStorage.removeItem(userKey);
              sessionStorage.removeItem(userKey + ".event");
              sessionStorage.removeItem(userKey + ".resume");
              location.reload();
            }}
          >
            ยืนยันเริ่มใหม่
          </MantineButton>
        </div>
      </Modal>
      <Modal
        opened={dialog === "summary"}
        onClose={() => setDialog("")}
        title="สรุปการติดตาม"
      >
        <div className="demoPanel">
          <h3>
            รุ่น {event.cohort} · {room.title}
          </h3>
          <p>
            {people[role]} · {mine.length} คน
          </p>
          {[
            ["ลงผลโทรในเดโมแล้ว", measured],
            ["ยังไม่ตอบเข้าร่วม", waitingCount],
            ["ต้องติดต่อ", due.length],
            ["นัดไว้ภายหลัง", mine.filter((p) => p.due > now).length],
            ["รอหัวหน้าตรวจ", mine.filter((p) => p.review).length],
            [
              "เคสที่ยังเปิดอยู่",
              caseOwners
                .flatMap((p) => p.tickets)
                .filter((t) => t.status !== "ปิดแล้ว").length,
            ],
          ].map(([label, count]) => (
            <div className="line" key={label}>
              {label}
              <strong>{count}</strong>
            </div>
          ))}
          <MantineButton
            className="primary"
            onClick={() => {
              setDialog("");
              changeView("queue");
            }}
          >
            กลับคิวติดตาม <ArrowRight size={16} />
          </MantineButton>
        </div>
      </Modal>
    </div>
  );
}
