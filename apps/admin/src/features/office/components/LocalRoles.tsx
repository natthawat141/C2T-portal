import { Divider, Menu, ScrollArea, Text, UnstyledButton } from "@mantine/core";
import { ArrowLeftRight, Check, ChevronRight, LogOut } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { OfficeContext, PageKey } from "@c2t/types/office";
import { api, Problem } from "../services/http";
import { Avatar } from "./Controls";
import { StaffAvatar } from "./StaffAvatar";

type Profile = Pick<OfficeContext, "name" | "title" | "role"> &
  Partial<Pick<OfficeContext, "id" | "grant" | "cohort">> & {
    contact: string;
    number?: number;
  };
type Props = {
  current?: OfficeContext;
  busy?: boolean;
  login?: boolean;
  logout?: () => void;
  inMenu?: boolean;
  profileAction?: ReactNode;
};
const endpoint = "/api/v1/office/local-profiles";
const label = "สลับสิทธิ์ทดสอบ";
const isLocal =
  location.protocol === "http:" &&
  ["127.0.0.1", "localhost"].includes(location.hostname);

async function choices(signal: AbortSignal): Promise<Profile[]> {
  const response = await fetch(endpoint, {
    signal,
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw new Error();
  const data: Profile[] = await response.json();
  return data.filter((p) => p.contact.endsWith("@c2t.test"));
}

// Never choose a role with a client-supplied permission. The OTP response is
// authoritative even if a grant was revoked while the menu was open.
async function enter(p: Profile) {
  const { localCode } = await api.requestCode("admin", p.contact);
  if (!localCode) throw new Error();
  const me = await api.verifyCode("admin", p.contact, localCode);
  if (!("contexts" in me)) throw new Error();
  const ctx = me.contexts.find((x) =>
    p.grant
      ? me.user === p.id && x.grant === p.grant && x.cohort === p.cohort
      : x.role === "X",
  );
  const url = new URL(location.pathname, location.origin);
  if (ctx) {
    const before = new URLSearchParams(location.search);
    const view = before.get("view") as PageKey;
    const page = ctx.pages.includes(view) ? view : ctx.pages[0];
    url.searchParams.set("cohort", ctx.cohort);
    url.searchParams.set("grant", ctx.grant);
    url.searchParams.set("view", page);
    if (page === "network" && before.get("tab") === "requests")
      url.searchParams.set("tab", "requests");
    if (page === "report" && before.get("tab") === "business")
      url.searchParams.set("tab", "business");
  }
  // Drop the previous account's view state. Its per-account drafts stay private.
  location.replace(url.href);
}

function Choices({ current, login, busy }: Props) {
  const [options, setOptions] = useState<Profile[]>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    choices(controller.signal)
      .then(setOptions)
      .catch(() => {
        if (!controller.signal.aborted) setError("โหลดบัญชีทดสอบไม่ได้");
      });
    return () => controller.abort();
  }, []);
  async function select(p: Profile) {
    if (lock.current || busy || !isLocal) return;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      await enter(p);
    } catch (e) {
      setError(
        e instanceof Problem && e.status === 429
          ? "รอ 30 วินาทีแล้วเลือกบัญชีอีกครั้ง"
          : "สลับบัญชีไม่ได้ กรุณาตรวจสิทธิ์แล้วลองอีกครั้ง",
      );
      setPending(false);
      lock.current = false;
    }
  }
  if (login && !options?.length) return null;
  const rows = options?.map((p) => {
    const active =
      !!current &&
      current.id === p.id &&
      current.grant === p.grant &&
      current.cohort === p.cohort;
    const role = p.role === "B" ? "BD" : p.role === "R" ? "RM" : p.title;
    const name = [role, p.name === role || p.name === p.contact ? "" : p.name]
      .filter(Boolean)
      .join(" · ");
    const detail = [p.number && "รุ่น " + p.number, p.contact]
      .filter(Boolean)
      .join(" · ");
    const key = p.contact + "/" + p.grant;
    const caption = (
      <span className="profile-option">
        {name}
        <small>{detail}</small>
      </span>
    );
    return login ? (
      <UnstyledButton
        key={key}
        type="button"
        disabled={pending || busy}
        onClick={() => void select(p)}
      >
        <Avatar name={p.name} size={30} />
        {caption}
        <ChevronRight size={16} />
      </UnstyledButton>
    ) : (
      <Menu.Item
        key={key}
        disabled={pending || busy}
        aria-current={active || undefined}
        bg={active ? "var(--tint)" : undefined}
        fw={active ? 600 : undefined}
        closeMenuOnClick={active}
        onClick={() => {
          if (!active) void select(p);
        }}
        leftSection={<Avatar name={p.name} size={26} />}
        rightSection={active ? <Check size={15} /> : undefined}
      >
        {caption}
      </Menu.Item>
    );
  });
  return (
    <>
      {login ? (
        <Text size="sm" fw={500}>
          เลือกบัญชีทดสอบในเครื่อง
        </Text>
      ) : (
        <Menu.Label>บัญชีทดสอบในเครื่อง</Menu.Label>
      )}
      {error && (
        <Text role="alert" size="sm" c="red" px="xs">
          {error}
        </Text>
      )}
      {pending && (
        <Text role="status" size="sm" px="xs">
          กำลังสลับบัญชี…
        </Text>
      )}
      {!options && !error && <Menu.Label>กำลังโหลด…</Menu.Label>}
      {options && !options.length && <Menu.Label>ยังไม่มีบัญชีทดสอบ</Menu.Label>}
      {login ? (
        <>
          <div className="account-list">{rows}</div>
          <Divider label="หรือใช้อีเมล" />
        </>
      ) : (
        <ScrollArea.Autosize mah="min(52dvh,420px)" type="auto">
          {rows}
        </ScrollArea.Autosize>
      )}
    </>
  );
}

export function LocalRoles(props: Props) {
  if (!isLocal) return null;
  if (props.login || props.inMenu) return <Choices {...props} />;
  return (
    <Menu position="top-start" shadow="md" width={286} offset={4} returnFocus>
      <Menu.Target>
        <UnstyledButton
          type="button"
          aria-label={label}
          title={label}
          disabled={props.busy}
          className="nav-row"
        >
          {props.current ? (
            <StaffAvatar
              name={props.current.name}
              avatar={props.current.avatar}
              size={25}
            />
          ) : (
            <ArrowLeftRight size={16} />
          )}
          <span>
            {props.current ? "สลับสิทธิ์ · " + props.current.name : label}
          </span>
          {props.current && <ArrowLeftRight size={14} />}
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown>
        {props.profileAction && (
          <>
            {props.profileAction}
            <Menu.Divider />
          </>
        )}
        <Choices {...props} />
        {props.logout && (
          <>
            <Menu.Divider />
            <Menu.Item
              leftSection={<LogOut size={15} />}
              onClick={props.logout}
            >
              ออกจากระบบ
            </Menu.Item>
          </>
        )}
      </Menu.Dropdown>
    </Menu>
  );
}
