import { useEffect, useState } from "react";
import {
  Divider,
  Group,
  Modal,
  Stack,
  Text,
  TextInput,
  Textarea,
} from "@mantine/core";
import { useClipboard } from "@mantine/hooks";
import {
  Copy,
  Layers,
  Link2,
  ListChecks,
  RefreshCw,
  Search,
  UserPlus,
} from "lucide-react";
import type { NamedInvite } from "@c2t/api-client/office";
import { api, Problem } from "../services/http";
import { dateTime, useOffice } from "../lib/context";
import { memberInvitationUrl } from "../lib/invitation";
import { Badge, Button, DetailLine, IconButton } from "./Controls";

const state = {
  review: { label: "รอตรวจสอบ", tone: "review", priority: 0 },
  pending: { label: "รอยืนยันอีเมล", tone: "sent", priority: 1 },
  expired: { label: "หมดอายุ", tone: "expired", priority: 2 },
  revoked: { label: "ยกเลิกแล้ว", tone: "revoked", priority: 3 },
  accepted: { label: "อนุมัติเข้ารุ่นแล้ว", tone: "approved", priority: 4 },
};
type Screen =
  | { page: "create" }
  | { page: "link"; invite: NamedInvite; url: string }
  | { page: "list"; rows: NamedInvite[] }
  | { page: "detail" | "revoke" | "reissue"; invite: NamedInvite };

function Status({ invite }: { invite: NamedInvite }) {
  const { tone, label } = state[invite.status];
  return <Badge value={tone}>{label}</Badge>;
}

function ShareLink({
  invite,
  url,
  cohort,
}: {
  invite: NamedInvite;
  url: string;
  cohort: string;
}) {
  const link = useClipboard();
  const message = useClipboard();
  const greeting = [
    "เรียน คุณ" + invite.name,
    "ขอต้อนรับสู่ C2T " + cohort,
    "โปรดเปิดลิงก์ส่วนตัวเพื่อกรอกข้อมูลและยืนยันอีเมลภายใน " +
      dateTime(invite.expiresAt) +
      " น. เวลาไทย",
    url,
  ].join("\n");
  return (
    <>
      <Text size="sm" role="status">
        สร้างลิงก์สำหรับ <strong>{invite.name}</strong> แล้ว
      </Text>
      <Textarea
        readOnly
        autosize
        label="ข้อความเชิญ"
        value={greeting}
        onFocus={(e) => e.currentTarget.select()}
      />
      <TextInput
        readOnly
        label="ลิงก์เฉพาะผู้เรียน"
        value={url}
        onFocus={(e) => e.currentTarget.select()}
      />
      <Text size="sm" c="var(--muted)">
        คัดลอกส่งให้ผู้เรียนโดยตรงก่อนปิดหน้าต่าง ลิงก์แสดงครั้งเดียวและใช้ได้ครั้งเดียว
      </Text>
      {(link.error || message.error) && (
        <p role="alert" className="error">
          คัดลอกอัตโนมัติไม่ได้ เลือกข้อความจากช่องด้านบนเพื่อคัดลอกเอง
        </p>
      )}
      <Group gap="xs" grow preventGrowOverflow={false}>
        <Button
          icon={Link2}
          onClick={() => {
            message.reset();
            link.copy(url);
          }}
        >
          {link.copied ? "คัดลอกลิงก์แล้ว" : "คัดลอกลิงก์"}
        </Button>
        <Button
          kind="primary"
          icon={Copy}
          onClick={() => {
            link.reset();
            message.copy(greeting);
          }}
        >
          {message.copied ? "คัดลอกข้อความแล้ว" : "คัดลอกข้อความเชิญ"}
        </Button>
      </Group>
    </>
  );
}

function InvitationList({
  rows,
  select,
  refresh,
  loading,
}: {
  rows: NamedInvite[];
  select: (row: NamedInvite) => void;
  refresh: () => void;
  loading: boolean;
}) {
  const [filter, search] = useState("");
  const term = filter.trim().toLowerCase();
  const matches = rows.filter((row) =>
    [row.name, row.email, row.phone, state[row.status].label]
      .join(" ")
      .toLowerCase()
      .includes(term),
  );
  return (
    <>
      <Group justify="space-between" gap="xs">
        <Text fw={550} size="sm">
          คำเชิญ {rows.length} รายการ · รอตรวจสอบ{" "}
          {rows.filter((x) => x.status === "review").length}
        </Text>
        <IconButton
          icon={RefreshCw}
          title="โหลดคำเชิญใหม่"
          disabled={loading}
          onClick={refresh}
        />
      </Group>
      {rows.length > 0 && (
        <TextInput
          data-autofocus
          aria-label="ค้นหาคำเชิญ"
          placeholder="ค้นหาชื่อ อีเมล หรือสถานะ"
          leftSection={<Search size={15} />}
          value={filter}
          onChange={(e) => search(e.currentTarget.value)}
        />
      )}
      {!matches.length && !loading && (
        <Text size="sm" c="var(--muted)">
          {rows.length ? "ไม่พบคำเชิญตามคำค้น" : "ยังไม่มีคำเชิญในรุ่นนี้"}
        </Text>
      )}
      {matches.map((invite) => (
        <Stack gap="xs" key={invite.id}>
          <Divider />
          <Group gap="xs" wrap="nowrap">
            <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
              <Text fw={550} size="sm">
                {invite.name}
              </Text>
              <Status invite={invite} />
              <Text size="xs" c="var(--muted)">
                {invite.status === "review"
                  ? invite.email
                  : "สร้างเมื่อ " + dateTime(invite.issuedAt) + " น."}
              </Text>
            </Stack>
            <Button
              kind={invite.status === "review" ? "primary" : ""}
              aria-label={"ตรวจสอบ " + invite.name}
              disabled={loading}
              onClick={() => select(invite)}
            >
              {invite.status === "review" ? "ตรวจสอบ" : "ดูรายละเอียด"}
            </Button>
          </Group>
        </Stack>
      ))}
    </>
  );
}

export function NamedInvitations({ direct = false }: { direct?: boolean }) {
  const { d, q, session, refreshQuietly, go } = useOffice();
  const { cohort } = d;
  // The parent keys this dialog by account, grant and cohort. Snapshot refreshes
  // shouldn't reload the invitation queue or redirect a pending action.
  const [context] = useState(d.context);
  const course = "รุ่น " + cohort.number + " · " + cohort.label;
  const [selected, show] = useState<Screen>();
  const [name, rename] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const waiting = d.namedReviews?.length ?? 0;
  const match =
    direct &&
    d.namedReviews?.find(
      (item) => item.id === q.id && item.version === q.section,
    );
  const id = match ? match.id : undefined;
  const version = match ? match.version : undefined;
  // The work item can be resolved or replaced while another reviewer has it open.
  // Hide the contact details immediately when that version leaves the queue.
  const finished =
    selected?.page === "detail" &&
    ["accepted", "revoked"].includes(selected.invite.status);
  const stale = direct && !id && !finished;
  const screen = stale ? undefined : selected;
  const invite = screen && "invite" in screen ? screen.invite : undefined;
  useEffect(() => {
    if (!id || !version) return;
    let active = true;
    api.namedReview(context, id, version).then(
      (row) => {
        if (active) show({ page: "detail", invite: row });
      },
      () => {
        if (active) setError("เปิดคำเชิญไม่ได้ กรุณาอัปเดตรายการรอตรวจ");
      },
    );
    return () => {
      active = false;
    };
  }, [context, id, version]);

  function navigate(to?: Screen) {
    setError("");
    if (!to || to.page === "link") rename("");
    show(to);
  }
  async function execute(work: () => Promise<Screen>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      navigate(await work());
    } catch (e) {
      if (!(e instanceof Problem)) setError("ตรวจข้อมูลคำเชิญอีกครั้งก่อนดำเนินการ");
      else if (e.status === 403) setError("บัญชีนี้ไม่มีสิทธิ์จัดการคำเชิญของรุ่นนี้");
      else if (e.status === 422 && screen?.page === "create")
        setError("กรอกชื่อผู้รับเชิญ โดยไม่ใส่อีเมลหรือเบอร์โทรศัพท์");
      else setError(e.message);
      if (e instanceof Problem && [403, 404, 409].includes(e.status))
        refreshQuietly();
    } finally {
      setBusy(false);
    }
  }
  const list = () =>
    execute(async () => {
      const rows = await api.namedInvites(context);
      rows.sort(
        (a, b) =>
          state[a.status].priority - state[b.status].priority ||
          b.issuedAt.localeCompare(a.issuedAt),
      );
      return { page: "list", rows };
    });
  const issue = (current?: NamedInvite) =>
    execute(async () => {
      const { path, ...next } = current
        ? await api.reissueNamedInvite(context, current)
        : await api.createNamedInvite(context, name.trim());
      return {
        page: "link",
        invite: next,
        url: memberInvitationUrl(path, session.review),
      };
    });
  const approve = (current: NamedInvite) =>
    execute(async () => {
      const next = await api.approveNamedInvite(context, current);
      refreshQuietly();
      return { page: "detail", invite: next };
    });
  const close = () => {
    if (direct) {
      refreshQuietly();
      go({ view: "work" }, true);
    } else navigate();
  };

  return (
    <>
      {!direct && waiting > 0 && (
        <Button
          aria-haspopup="dialog"
          onClick={() => {
            navigate({ page: "list", rows: [] });
            void list();
          }}
        >
          คำเชิญรอตรวจ {waiting}
        </Button>
      )}
      {!direct && (
        <Button
          kind="primary"
          icon={UserPlus}
          aria-haspopup="dialog"
          onClick={() => navigate({ page: "create" })}
        >
          เชิญสมาชิก
        </Button>
      )}
      <Modal
        title={direct ? "ตรวจคำเชิญ" : "เชิญสมาชิก"}
        opened={direct || !!screen}
        onClose={close}
        size={496}
        closeOnClickOutside={false}
        closeOnEscape={!busy}
        closeButtonProps={{ "aria-label": "ปิด", disabled: busy }}
        classNames={{ header: "edit-head" }}
      >
        <Stack gap="md" style={{ overflowWrap: "anywhere" }} aria-busy={busy}>
          <Group gap="xs" wrap="nowrap">
            <Layers size={16} style={{ flexShrink: 0 }} aria-hidden />
            <Text size="sm">{course}</Text>
          </Group>
          {stale && (
            <Text role="status">
              คำเชิญนี้ไม่อยู่ในคิวรอตรวจแล้ว อาจได้รับการอนุมัติหรือยกเลิกแล้ว
            </Text>
          )}
          {direct && !screen && !stale && !error && (
            <Text role="status">กำลังตรวจสอบคำเชิญ…</Text>
          )}
          {direct && (stale || error) && (
            <Button onClick={close}>กลับไปดูงานวันนี้</Button>
          )}
          {error && !stale && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {screen?.page === "create" && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (name.trim()) void issue();
                }}
              >
                <Stack gap="md">
                  <TextInput
                    data-autofocus
                    label="ชื่อผู้รับเชิญ"
                    aria-label="ชื่อผู้รับเชิญ"
                    placeholder="ชื่อและนามสกุล"
                    autoComplete="off"
                    required
                    maxLength={120}
                    value={name}
                    disabled={busy}
                    onChange={(e) => {
                      rename(e.currentTarget.value);
                      setError("");
                    }}
                  />
                  <Text size="sm" c="var(--muted)">
                    ลิงก์ใช้ได้ 72 ชั่วโมง ผู้รับกรอกข้อมูลและยืนยันอีเมลด้วย OTP เอง
                    จากนั้นทีมจึงตรวจสอบและอนุมัติเข้ารุ่น
                  </Text>
                  <Button
                    kind="primary"
                    type="submit"
                    icon={Link2}
                    disabled={busy || !name.trim()}
                  >
                    สร้างลิงก์เชิญ
                  </Button>
                </Stack>
              </form>
              <Divider />
              <Button
                kind="flat"
                icon={ListChecks}
                onClick={list}
                disabled={busy}
              >
                คำเชิญในรุ่นนี้
              </Button>
            </>
          )}
          {screen?.page === "link" && (
            <>
              <ShareLink
                invite={screen.invite}
                url={screen.url}
                cohort={course}
              />
              <Button kind="flat" onClick={close}>
                เสร็จสิ้น
              </Button>
            </>
          )}
          {screen?.page === "list" && (
            <>
              <Button
                onClick={() => navigate({ page: "create" })}
                disabled={busy}
                icon={UserPlus}
              >
                สร้างคำเชิญใหม่
              </Button>
              <InvitationList
                rows={screen.rows}
                select={(row) => navigate({ page: "detail", invite: row })}
                refresh={list}
                loading={busy}
              />
            </>
          )}
          {invite && screen?.page !== "link" && (
            <>
              <Stack gap={4}>
                <Text size="md" fw={600}>
                  {invite.name}
                </Text>
                <Status invite={invite} />
                <DetailLine
                  name="สร้างเมื่อ"
                  value={dateTime(invite.issuedAt) + " น."}
                />
                {invite.status === "pending" && (
                  <DetailLine
                    name="ใช้ได้ถึง"
                    value={dateTime(invite.expiresAt) + " น."}
                  />
                )}
                {invite.verifiedAt && (
                  <DetailLine
                    name="ยืนยันเมื่อ"
                    value={dateTime(invite.verifiedAt) + " น."}
                  />
                )}
                {invite.email && (
                  <DetailLine name="อีเมลที่ยืนยันแล้ว" value={invite.email} />
                )}
                {invite.phone && (
                  <DetailLine
                    name="เบอร์โทรศัพท์"
                    value={invite.phone + " (ยังไม่ยืนยัน)"}
                  />
                )}
              </Stack>
              {screen?.page === "detail" && (
                <>
                  {invite.status === "review" && (
                    <>
                      <Text size="sm">
                        ตรวจว่าผู้รับคือคนที่เชิญและเป็นเจ้าของอีเมลนี้ก่อนอนุมัติ
                        ระบบจะสร้างทะเบียนและให้เข้าถึงข้อมูลของรุ่น {cohort.number}
                      </Text>
                      <Button
                        kind="primary"
                        disabled={busy}
                        onClick={() => approve(invite)}
                      >
                        อนุมัติเข้ารุ่น
                      </Button>
                    </>
                  )}
                  {invite.status === "accepted" && (
                    <>
                      <Text size="sm">แจ้งผู้เรียนให้เข้าสู่ระบบด้วยอีเมลที่ยืนยันไว้</Text>
                      {invite.enrollment &&
                        d.context.pages.includes("members") && (
                          <Button
                            kind="primary"
                            onClick={() => {
                              close();
                              go({ view: "members", id: invite.enrollment });
                            }}
                          >
                            เปิดทะเบียนและตรวจผู้ดูแล
                          </Button>
                        )}
                      <Button onClick={close}>เสร็จสิ้น</Button>
                    </>
                  )}
                  {!direct &&
                    ["expired", "revoked", "pending"].includes(
                      invite.status,
                    ) && (
                      <Button
                        kind="primary"
                        disabled={busy}
                        onClick={() => navigate({ page: "reissue", invite })}
                      >
                        ออกลิงก์ใหม่
                      </Button>
                    )}
                  <Group gap="xs" justify="space-between">
                    {direct ? (
                      <Button kind="flat" onClick={close} disabled={busy}>
                        กลับไปดูงานวันนี้
                      </Button>
                    ) : (
                      <Button kind="flat" onClick={list} disabled={busy}>
                        คำเชิญในรุ่นนี้
                      </Button>
                    )}
                    {["pending", "review"].includes(invite.status) && (
                      <Button
                        kind="flat"
                        disabled={busy}
                        onClick={() => navigate({ page: "revoke", invite })}
                      >
                        ยกเลิกคำเชิญ
                      </Button>
                    )}
                  </Group>
                </>
              )}
              {(screen?.page === "reissue" || screen?.page === "revoke") && (
                <>
                  <Text size="sm">
                    {screen.page === "reissue"
                      ? "ลิงก์เดิมจะใช้ไม่ได้ทันที ให้ส่งลิงก์ใหม่ให้ผู้เรียนอีกครั้ง"
                      : "ผู้รับจะใช้คำเชิญนี้ไม่ได้ และจะไม่มีการเพิ่มชื่อเข้ารุ่น"}
                  </Text>
                  <Group justify="space-between" gap="xs">
                    <Button
                      disabled={busy}
                      onClick={() => navigate({ page: "detail", invite })}
                    >
                      กลับ
                    </Button>
                    {screen.page === "reissue" ? (
                      <Button
                        kind="primary"
                        disabled={busy}
                        onClick={() => issue(invite)}
                      >
                        ยืนยันออกลิงก์ใหม่
                      </Button>
                    ) : (
                      <Button
                        kind="danger"
                        disabled={busy}
                        onClick={() =>
                          execute(async () => {
                            const next = await api.revokeNamedInvite(
                              context,
                              invite,
                            );
                            refreshQuietly();
                            return { page: "detail", invite: next };
                          })
                        }
                      >
                        ยืนยันยกเลิกคำเชิญ
                      </Button>
                    )}
                  </Group>
                </>
              )}
            </>
          )}
          {busy && (
            <Text size="sm" role="status">
              กำลังดำเนินการ…
            </Text>
          )}
        </Stack>
      </Modal>
    </>
  );
}
