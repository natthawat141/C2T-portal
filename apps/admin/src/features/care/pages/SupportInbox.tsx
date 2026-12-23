import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@c2t/api-client";
import { AdminDate } from "@/components/ui/AdminDate";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { useState } from "react";
import {
  Alert,
  Button,
  Group,
  Pagination,
  TextInput,
  UnstyledButton,
} from "@mantine/core";

import { useDebouncedValue, useMediaQuery } from "@mantine/hooks";
import {
  ArrowRightLeft,
  CheckCheck,
  ChevronRight,
  Clock3,
  Inbox,
  LockKeyhole,
  Reply,
  Search,
  UserRoundCheck,
} from "lucide-react";
import { useSearchParams } from "react-router";
import type { Detail } from "@/api/cohortTypes";
import type { Dialog } from "@/shared/editing";
import { dates } from "@/shared/dates";
import "./inbox.css";

type Ticket = Detail["requests"][number];
type InboxProps = {
  data: Detail;
  scope: string[];
  busy: boolean;
  patch: (to: string, body: unknown) => void;
  show: (editor?: undefined, dialog?: Dialog) => void;
};
const categories: Record<string, string> = {
  programme: "หลักสูตร",
  membership: "สมาชิก",
  account: "บัญชี",
  other: "ทั่วไป",
};
const languages: Record<string, string> = { th: "ไทย", zh: "จีน", en: "อังกฤษ" };
const labels = {
  received: "เรื่องใหม่",
  in_progress: "กำลังดูแล",
  resolved: "ปิดแล้ว",
};
const tabs = {
  open: "เปิดอยู่",
  received: "รอรับ",
  in_progress: "กำลังดูแล",
  resolved: "ปิดแล้ว",
};
type Tab = keyof typeof tabs;
const keys = Object.keys(tabs) as Tab[];
const options = (items: Record<string, string>) =>
  Object.entries(items).map(([value, label]) => ({ value, label }));
const categoryOf = (t: Ticket) => categories[t.category] ?? t.category;
const languageOf = (t: Ticket) =>
  languages[t.language] ?? t.language.toUpperCase();

function age(t: Ticket) {
  const minutes = Math.floor((Date.now() - Date.parse(t.createdAt)) / 60000);
  if (minutes < 1) return "ส่งเมื่อสักครู่";
  const prefix = t.status === "received" ? "รอ " : "ส่งมา ";
  if (minutes < 60) return prefix + minutes + " นาที";
  if (minutes < 1440)
    return (
      prefix + Math.floor(minutes / 60) + " ชม. " + (minutes % 60) + " นาที"
    );
  return (
    prefix +
    Math.floor(minutes / 1440) +
    " วัน " +
    Math.floor((minutes % 1440) / 60) +
    " ชม."
  );
}

function TicketDetails({
  ticket: t,
  busy,
  patch,
  show,
  onClaim,
}: Omit<InboxProps, "data" | "scope"> & {
  ticket: Ticket;
  onClaim: () => void;
}) {
  const path = "/requests/" + t.id;
  const newCase = t.status === "received";
  const closed = t.status === "resolved";
  const owned = !newCase && !!t.subject;
  const transfer = (target: "rm" | "self") =>
    show(undefined, {
      title: target === "rm" ? "ส่งให้ผู้ดูแลหลัก" : "รับช่วง",
      target: t.reference,
      path,
      body: {
        status: "transfer",
        target,
        expectedOwner: t.expectedOwner ?? "",
      },
    });
  return (
    <section className="inbox-reading" aria-label={"รายละเอียด " + t.reference}>
      <header>
        <h2>{owned ? t.subject : "คำขอเรื่อง" + categoryOf(t)}</h2>
        <p>
          {t.reference} · {categoryOf(t)} · {languageOf(t)}
        </p>
        <p>
          ส่งเมื่อ{" "}
          <time dateTime={t.createdAt}>
            {dates.format(new Date(t.createdAt))}
          </time>
          {t.resolvedAt && (
            <>
              {" "}
              · ปิดเมื่อ{" "}
              <time dateTime={t.resolvedAt}>
                {dates.format(new Date(t.resolvedAt))}
              </time>
            </>
          )}
        </p>
      </header>
      {owned ? (
        <div className="inbox-content">
          <div>
            <b>{t.name || "ผู้เรียน"}</b>
            <p>{t.description}</p>
          </div>
          {t.messages?.map((m) => (
            <div className="inbox-answer" key={m.id}>
              <b>
                {m.author === "member" ? "ผู้เรียน" : "ทีมดูแล"} ·{" "}
                {dates.format(new Date(m.createdAt))}
              </b>
              <p>{m.text}</p>
            </div>
          ))}
          {closed && t.answer && !t.messages?.length && (
            <div className="inbox-answer">
              <b>
                <CheckCheck size={16} aria-hidden /> คำตอบที่ส่งแล้ว
              </b>
              <p>{t.answer}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="inbox-lock">
          <LockKeyhole size={18} aria-hidden />
          <p>
            {newCase
              ? "รับเรื่องเพื่อดูชื่อผู้เรียนและข้อความ แล้วตอบกลับในหน้านี้"
              : t.canTake
                ? "เรื่องนี้มีผู้รับผิดชอบแล้ว ระบุเหตุผลเพื่อรับช่วงและอ่านรายละเอียด"
                : "เฉพาะผู้รับผิดชอบจึงจะอ่านรายละเอียดได้"}
          </p>
        </div>
      )}
      {!closed && (
        <Group className="inbox-actions" gap={8}>
          {newCase && (
            <Button
              disabled={busy}
              leftSection={<UserRoundCheck size={16} aria-hidden />}
              onClick={() => {
                onClaim();
                patch(path, { status: "in_progress" });
              }}
            >
              รับเรื่อง
            </Button>
          )}
          {owned && (
            <Button
              disabled={busy}
              variant="light"
              onClick={() =>
                show(undefined, {
                  title: "ตอบและรอติดตาม",
                  target: t.subject!,
                  path,
                  body: {
                    status: "reply",
                    expectedLatest: t.messages?.at(-1)?.id ?? "",
                  },
                  answer: true,
                })
              }
            >
              ตอบและรอติดตาม
            </Button>
          )}
          {owned && (
            <Button
              disabled={busy}
              leftSection={<Reply size={16} aria-hidden />}
              onClick={() =>
                show(undefined, {
                  title: "ตอบและปิดเรื่อง",
                  target: t.subject!,
                  path,
                  body: {
                    status: "resolved",
                    expectedLatest: t.messages?.at(-1)?.id ?? "",
                  },
                  answer: true,
                })
              }
            >
              ตอบและปิดเรื่อง
            </Button>
          )}
          {t.canTake && (
            <Button disabled={busy} onClick={() => transfer("self")}>
              รับช่วง
            </Button>
          )}
          {t.canAssign && (
            <Button
              disabled={busy}
              variant="default"
              leftSection={<ArrowRightLeft size={15} aria-hidden />}
              onClick={() => transfer("rm")}
            >
              ส่งให้ผู้ดูแลหลัก
            </Button>
          )}
        </Group>
      )}
    </section>
  );
}

export function SupportInbox({ data, scope, busy, patch, show }: InboxProps) {
  const compact = useMediaQuery("(max-width: 760px)");
  const [params] = useSearchParams();
  const [tab, switchTab] = useState<Tab>(
    keys.find((k) => k === params.get("filter")) ?? "open",
  );
  const [query, search] = useState(params.get("reference") ?? "");
  const [category, chooseCategory] = useState("");
  const [language, chooseLanguage] = useState("");
  const [selected, select] = useState<string>();
  const [openedOn, setOpened] = useState("");
  const [resolvedOn, setResolved] = useState("");
  const [page, setPage] = useState(1);
  const keyword = query.trim().toLowerCase();
  const [term] = useDebouncedValue(keyword, 250);
  const size = 30;
  const archive = useQuery({
    queryKey: [
      "cohorts",
      ...scope,
      data.id,
      "tickets",
      term,
      category,
      language,
      openedOn,
      resolvedOn,
      page,
    ],
    enabled: tab === "resolved" && keyword === term,
    gcTime: 0,
    refetchInterval: 20000,
    retry: false,
    queryFn: ({ signal }) => {
      const search = new URLSearchParams({
        status: "resolved",
        search: term,
        offset: String((page - 1) * size),
        limit: String(size),
        ...(category && { category }),
        ...(language && { language }),
        ...(openedOn && { openedOn }),
        ...(resolvedOn && { resolvedOn }),
      });
      return apiRequest<{ items: Ticket[]; total: number }>(
        "/admin/cohorts/" +
          encodeURIComponent(data.id) +
          "/requests?" +
          search.toString(),
        { signal },
      );
    },
  });
  const closed = tab === "resolved";
  const loading = closed && (keyword !== term || archive.isPending);
  const total = !loading && !archive.isError ? archive.data?.total : undefined;
  const pages = Math.ceil((total ?? 0) / size);
  const filter = (t: Ticket) =>
    (!category || t.category === category) &&
    (!language || t.language === language) &&
    [
      t.reference,
      categoryOf(t),
      languageOf(t),
      ...(t.status === "received"
        ? []
        : [
            t.name,
            t.subject,
            t.description,
            t.answer,
            ...(t.messages ?? []).map((m) => m.text),
          ]),
    ]
      .join(" ")
      .toLowerCase()
      .includes(keyword);
  const open = data.requests.filter(filter);
  const queue = {
    open,
    received: open.filter((t) => t.status === "received"),
    in_progress: open.filter((t) => t.status === "in_progress"),
    resolved: loading || archive.isError ? [] : (archive.data?.items ?? []),
  };
  const rows = queue[tab];
  const active = rows.find((t) => t.id === selected) ?? rows[0];
  const filtered = !!(
    category ||
    language ||
    keyword ||
    (closed && (openedOn || resolvedOn))
  );
  const details = active && (
    <TicketDetails
      ticket={active}
      busy={busy}
      patch={patch}
      show={show}
      onClaim={() => {
        select(active.id);
        if (tab === "received") switchTab("open");
      }}
    />
  );
  return (
    <div className="support-inbox">
      <div className="inbox-tabs" role="group" aria-label="สถานะคำขอ">
        {keys.map((key) => (
          <UnstyledButton
            type="button"
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              switchTab(key);
              setPage(1);
              select(undefined);
            }}
          >
            {tabs[key]}{" "}
            {key !== "resolved" ? (
              <span>{queue[key].length}</span>
            ) : closed ? (
              <span>{total ?? "…"}</span>
            ) : !filtered ? (
              <span>{data.resolvedCount}</span>
            ) : null}
          </UnstyledButton>
        ))}
      </div>
      <div className="inbox-tools">
        <TextInput
          aria-label="ค้นหาคำขอ"
          type="search"
          leftSection={<Search size={16} aria-hidden />}
          placeholder="ค้นหาเลขเรื่อง ชื่อ หรือข้อความ"
          value={query}
          maxLength={200}
          onChange={(e) => {
            setPage(1);
            search(e.currentTarget.value);
          }}
        />
        <AdminSelect
          aria-label="หมวดคำขอ"
          value={category}
          data={options({ "": "ทุกหมวด", ...categories })}
          onChange={(nextValue) => {
            setPage(1);
            chooseCategory(nextValue);
          }}
        />
        <AdminSelect
          aria-label="ภาษาคำขอ"
          value={language}
          data={options({ "": "ทุกภาษา", ...languages })}
          onChange={(nextValue) => {
            setPage(1);
            chooseLanguage(nextValue);
          }}
        />
      </div>
      {closed && (
        <Group gap="xs" mt="xs">
          <AdminDate
            aria-label="วันที่เปิดเรื่อง"
            placeholder="วันที่เปิดเรื่อง"
            value={openedOn}
            onChange={(v) => {
              setPage(1);
              setOpened(v);
            }}
          />
          <AdminDate
            aria-label="วันที่ปิดเรื่อง"
            placeholder="วันที่ปิดเรื่อง"
            value={resolvedOn}
            onChange={(v) => {
              setPage(1);
              setResolved(v);
            }}
          />
        </Group>
      )}
      <div className="inbox-count" role="status">
        {loading ? (
          "กำลังค้นหาเรื่องที่ปิดแล้ว…"
        ) : closed && archive.isError ? null : (
          <>
            <b>{closed ? total : rows.length} เรื่อง</b>
            {closed
              ? "เฉพาะเรื่องที่คุณรับผิดชอบ เรียงตามวันที่ปิดล่าสุด (เวลาไทย)"
              : "เรียงตามวันส่ง เก่าที่สุดก่อน"}
            {closed && pages > 1 && (
              <Pagination
                size="xs"
                total={pages}
                value={page}
                onChange={(next) => {
                  select(undefined);
                  setPage(next);
                }}
              />
            )}
          </>
        )}
      </div>
      {loading ? null : closed && archive.isError ? (
        <Alert color="red" title="โหลดประวัติคำขอไม่สำเร็จ">
          <Button
            size="xs"
            variant="default"
            onClick={() => void archive.refetch()}
          >
            ลองอีกครั้ง
          </Button>
        </Alert>
      ) : active ? (
        <div className="inbox-desk">
          <div className="inbox-list" role="group" aria-label="รายการคำขอ">
            {rows.map((t) => {
              const current = t.id === active.id;
              return (
                <div className="inbox-item" key={t.id}>
                  <UnstyledButton
                    type="button"
                    aria-current={current ? "true" : undefined}
                    className="inbox-row"
                    onClick={() => select(t.id)}
                  >
                    <span className="inbox-meta">
                      <b>{t.reference}</b>
                      <span className="inbox-state" data-state={t.status}>
                        {labels[t.status]}
                      </span>
                    </span>
                    <span className="inbox-topic">
                      {(t.status !== "received" && t.subject) || categoryOf(t)}
                    </span>
                    <span className="inbox-meta">
                      <span>
                        {languageOf(t)}
                        {t.status === "in_progress" && t.subject && " · ฉันรับไว้"}
                      </span>
                      <span className="inbox-age">
                        <Clock3 size={13} aria-hidden />
                        {t.status === "resolved"
                          ? t.resolvedAt
                            ? "ปิด " + dates.format(new Date(t.resolvedAt))
                            : "ส่ง " + dates.format(new Date(t.createdAt))
                          : age(t)}
                      </span>
                    </span>
                    <ChevronRight
                      className="inbox-arrow"
                      size={15}
                      aria-hidden
                    />
                  </UnstyledButton>
                  {compact && current && details}
                </div>
              );
            })}
          </div>
          {!compact && details}
        </div>
      ) : (
        <div className="inbox-empty">
          <Inbox size={26} aria-hidden />
          <p>
            {filtered
              ? "ไม่พบคำขอที่ตรงกับตัวกรอง"
              : tab === "resolved"
                ? "ยังไม่มีเรื่องที่คุณปิด"
                : !data.requests.length
                  ? "ไม่มีคำขอที่ต้องดูแล"
                  : tab === "received"
                    ? "ไม่มีเรื่องใหม่รอรับ"
                    : "ไม่มีเรื่องที่กำลังดูแล"}
          </p>
          {filtered && (
            <Button
              variant="default"
              size="xs"
              onClick={() => {
                setPage(1);
                setOpened("");
                setResolved("");
                search("");
                chooseCategory("");
                chooseLanguage("");
              }}
            >
              ล้างตัวกรอง
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
