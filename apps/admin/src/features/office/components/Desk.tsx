import { Disclosure } from "@/components/ui/Disclosure";
import {
  ActionIcon as MantineActionIcon,
  TextInput,
  Button as MantineButton,
  UnstyledButton,
} from "@mantine/core";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Layers,
  LogOut,
  Search,
  ChartNoAxesCombined,
  ListTodo,
} from "lucide-react";
import type {
  WorkSession,
  OfficeContext,
  DeskScope,
  PersonalTask,
} from "@c2t/types/office";
import { api } from "../services/http";
import { type Query, fullDate, dateTime, label } from "../lib/context";
import { LocalRoles } from "./LocalRoles";
import { AppearanceButton } from "./AppearanceButton";
import { Badge } from "./Controls";
import { Tour } from "@c2t/guide/tour";
import "./desk.css";

type Props = {
  session: WorkSession;
  choose: (c: OfficeContext, to?: Query) => void;
  logout: () => void;
  current?: OfficeContext;
  cancel?: () => void;
  startQueue: boolean;
  invalid: boolean;
};
type Entry = DeskScope & { ctx: OfficeContext };
type Job = PersonalTask & { course: Entry };
export function Desk({
  session,
  choose,
  logout,
  current,
  cancel,
  startQueue,
  invalid,
}: Props) {
  const [rows, setRows] = useState<Entry[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [query, setQuery] = useState("");
  const [loading, pending] = useState(true);
  const [failed, error] = useState(false);
  const [queue, setQueue] = useState(startQueue);
  const [refresh, retry] = useState(0);
  useEffect(() => {
    let stopped = false;
    async function read() {
      pending(true);
      error(false);
      try {
        const scopes = await api.desk();
        if (stopped) return;
        const entries = scopes.flatMap((row) => {
          const ctx = session.contexts.find(
            (c) => c.grant === row.grant && c.cohort === row.id,
          );
          return ctx ? [{ ...row, ctx }] : [];
        });
        setRows(entries);
        if (queue) {
          const tasks: Job[] = [];
          for (const course of entries.filter((e) => e.ctx.role === "R")) {
            const batch = await api.personal(course.ctx);
            if (stopped) return;
            tasks.push(...batch.map((j) => ({ ...j, course })));
          }
          setJobs(tasks.sort((a, b) => a.due.localeCompare(b.due)));
        }
      } catch {
        if (!stopped) error(true);
      } finally {
        if (!stopped) pending(false);
      }
    }
    void read();
    const timer = queue
      ? window.setInterval(() => retry((n) => n + 1), 60000)
      : undefined;
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [session, queue, refresh]);
  useEffect(() => {
    document.title = queue ? "งานของฉันทุกรุ่น · C2T" : "เลือกรุ่น · C2T Workspace";
  }, [queue]);
  const find = (text: string) =>
    text.toLowerCase().includes(query.trim().toLowerCase());
  const filtered = rows.filter((e) =>
    find(["รุ่น " + e.number, e.course, e.label, e.ctx.title].join(" ")),
  );
  const matches = jobs.filter((j) =>
    find(
      [j.name, j.subject, j.course.label, "รุ่น " + j.course.number].join(" "),
    ),
  );
  const compared = rows.find(
    (e) =>
      ["V", "X", "P", "D", "L"].includes(e.ctx.role) &&
      e.ctx.pages.includes("report") &&
      rows.some((r) => r.ctx.role === e.ctx.role && r.id !== e.id),
  );
  const multi = session.contexts.some((c) => c.role === "R");
  return (
    <main className="desk-start">
      <header>
        <span className="product-mark">C2T</span>
        <strong>C2T Workspace</strong>
        <span className="space" />
        <span>{session.name}</span>
        <span data-tour-dock="desk" />
        <AppearanceButton />
        <MantineActionIcon
          className="iconbtn"
          onClick={logout}
          title="ออกจากระบบ"
          aria-label="ออกจากระบบ"
        >
          <LogOut size={16} />
        </MantineActionIcon>
      </header>
      <section>
        {import.meta.env.C2T_LOCAL_PICKER && <LocalRoles current={current} />}
        <Tour
          auto={false}
          scope={"desk-" + session.user}
          page={queue ? "queue" : "desk"}
          title="เลือกพื้นที่ทำงาน"
          welcome="ค้นหาชื่อรุ่น แล้วตรวจวันเริ่มก่อนเปิดงาน"
          here={[
            {
              title: "ค้นหาก่อน",
              target: ".desk-tools input",
              text: "พิมพ์ชื่อรุ่นหรือชื่องานที่ต้องการ",
            },
          ]}
          intro={[
            {
              title: "ค้นหา",
              target: ".desk-tools input",
              text: "ค้นหาด้วยชื่อรุ่นหรือชื่องาน",
            },
            {
              title: "ตรวจรุ่นก่อนเปิด",
              target: ".desk-rows button:first-child, .desk-tools",
              text: "ตรวจชื่อรุ่น ช่วงวันที่และบทบาทของคุณ เลือกแถวที่ตรงกับงานเพื่อเข้าไปจัดการ",
            },
          ]}
          contact="หากไม่พบรุ่นที่รับผิดชอบ ให้ติดต่อหัวหน้าทีมเพื่อตรวจสิทธิ์"
        />
        <h1>{queue ? "งานของฉันทุกรุ่น" : "เลือกรุ่นที่ต้องการจัดการ"}</h1>
        <p>
          {queue
            ? "เฉพาะงานติดตามที่ยังเปิดอยู่ เลือกงานเพื่อเข้ารุ่นและดูรายละเอียด"
            : "เลือกรุ่นเพื่อเปิดงานตามสิทธิ์ของคุณ เปลี่ยนรุ่นได้จากแถบเมนู"}
        </p>
        <Disclosure className="desk-guide" summary={<> วิธีเลือกรุ่นและเปิดคู่มือ </>}>
          <ol>
            <li>ค้นหาชื่อรุ่นแล้วตรวจชื่อหลักสูตร วันเริ่ม และบทบาทก่อนเลือกแถว</li>
            <li>
              กด ? เพื่อให้ระบบชี้ตำแหน่งบนหน้าจอ หรือเปิด “คู่มือการใช้งาน” ในเมนูเพื่ออ่านขั้นตอน
            </li>
            <li>
              หากต้องเปลี่ยนรุ่น ให้กดชื่อรุ่นที่แถบเมนูแล้วเลือกใหม่ ถ้าไม่พบรุ่นที่ดูแล ให้แจ้งผู้ดูแลสิทธิ์
            </li>
          </ol>
        </Disclosure>
        {invalid && (
          <p className="error">ลิงก์เดิมระบุรุ่นหรือสิทธิ์ที่เปิดไม่ได้ กรุณาเลือกใหม่</p>
        )}
        <div className="desk-tools">
          <label>
            <Search size={16} />
            <TextInput
              variant="unstyled"
              className="admin-field"
              type="search"
              aria-label={queue ? "ค้นหางาน" : "ค้นหารุ่น"}
              placeholder={
                queue ? "ค้นหางาน สมาชิก หรือรุ่น" : "ค้นหาหลักสูตร รุ่น หรือบทบาท"
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {multi && (
            <MantineButton
              className="btn"
              onClick={() => {
                setQueue(!queue);
                setQuery("");
                pending(true);
              }}
            >
              <ListTodo size={16} />
              {queue ? "เลือกรุ่น" : "งานของฉันทุกรุ่น"}
            </MantineButton>
          )}
          {compared && !queue && (
            <MantineButton
              className="btn"
              onClick={() =>
                choose(compared.ctx, { view: "report", tab: "compare" })
              }
            >
              <ChartNoAxesCombined size={16} />
              เปรียบเทียบรุ่น
            </MantineButton>
          )}
        </div>
        {failed ? (
          <p role="alert" className="error">
            ยังโหลดรายการไม่ครบ{" "}
            <UnstyledButton onClick={() => retry((v) => v + 1)}>
              โหลดใหม่
            </UnstyledButton>
          </p>
        ) : loading ? (
          <p role="status">กำลังตรวจสิทธิ์…</p>
        ) : queue ? (
          <div className="desk-rows">
            {matches.map((j) => (
              <UnstyledButton
                key={j.course.grant + j.id}
                onClick={() =>
                  choose(j.course.ctx, {
                    view: "tasks",
                    id: j.id,
                    from: "personal",
                  })
                }
              >
                <span className="desk-name">
                  <strong>{j.name}</strong>
                  <small>{j.subject}</small>
                </span>
                <span>
                  รุ่น {j.course.number}
                  <small>{j.course.label}</small>
                </span>
                <span
                  className={Date.parse(j.due) < Date.now() ? "red-text" : ""}
                >
                  {dateTime(j.due)}
                  <small>
                    {j.offeredToMe
                      ? "รอรับช่วง"
                      : j.state === "pending"
                        ? "รอรับงาน"
                        : j.state === "active"
                          ? "กำลังติดตาม"
                          : j.waitingFor === "member"
                            ? "รอสมาชิก"
                            : j.waitingFor === "team"
                              ? "รอทีม"
                              : "นัดติดตาม"}
                  </small>
                </span>
                <ArrowRight size={16} />
              </UnstyledButton>
            ))}
            {!matches.length && (
              <p>{query ? "ไม่พบงานตามคำค้น" : "ไม่มีงานค้างในรุ่นที่คุณดูแล"}</p>
            )}
          </div>
        ) : (
          <div className="desk-rows">
            {filtered.map((r) => (
              <UnstyledButton key={r.grant} onClick={() => choose(r.ctx)}>
                <span className="desk-name">
                  <strong>
                    รุ่น {r.number} · {r.label}
                    {current?.grant === r.grant && (
                      <Check size={15} aria-label="รุ่นปัจจุบัน" />
                    )}
                  </strong>
                  <small>{r.course}</small>
                  <small>
                    <CalendarDays size={13} />
                    {fullDate(r.starts)} – {fullDate(r.ends)}
                  </small>
                </span>
                <span>
                  {r.count !== undefined
                    ? "สมาชิก " +
                      r.count.toLocaleString() +
                      (r.capacity ? " / " + r.capacity : "") +
                      " คน"
                    : r.ctx.title}
                  <small>
                    {r.events !== undefined
                      ? r.events + " กิจกรรม · " + r.ctx.title
                      : r.ctx.team || r.ctx.language || "ตามสิทธิ์ที่ได้รับ"}
                  </small>
                </span>
                <Badge value={r.state}>{label(r.state)}</Badge>
                <ArrowRight size={16} />
              </UnstyledButton>
            ))}
            {!filtered.length && <p>ไม่พบรุ่นที่เข้าถึงได้</p>}
          </div>
        )}
        {cancel && (
          <MantineButton className="btn" onClick={cancel}>
            <Layers size={15} />
            กลับไปทำงานเดิม
          </MantineButton>
        )}
      </section>
    </main>
  );
}
