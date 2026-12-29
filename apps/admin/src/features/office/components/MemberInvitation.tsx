import { useEffect, useState } from "react";
import { Checkbox, Group, Stack, Text, TextInput } from "@mantine/core";
import { useClipboard } from "@mantine/hooks";
import { Copy } from "lucide-react";
import type { InvitationStatus } from "@c2t/api-client/office";
import type { Person } from "@c2t/types/office";
import { api, Problem } from "../services/http";
import { dateTime, useOffice } from "../lib/context";
import { Button } from "./Controls";

function problemMessage(e: unknown) {
  if (!(e instanceof Problem)) return "กรุณาตรวจสถานะคำเชิญอีกครั้ง";
  if (e.status === 422) return "ตรวจรูปแบบอีเมลและยืนยันอีกครั้ง";
  if (e.status === 401) return "กรุณาเข้าสู่ระบบใหม่";
  if (e.status === 403 || e.status === 404)
    return "ไม่พบทะเบียนที่อนุมัติแล้วในสิทธิ์ของคุณ กรุณาตรวจรุ่นและสิทธิ์อีกครั้ง";
  return e.message;
}

const progress = {
  none: "ยังไม่ได้ออกลิงก์",
  pending: "รอผู้เรียนยืนยัน",
  expired: "ลิงก์หมดอายุแล้ว",
  revoked: "ยกเลิกลิงก์แล้ว",
  accepted: "ผู้เรียนรับคำเชิญแล้ว",
};

export function InvitationForm({
  person,
  saving,
  setSaving,
}: {
  person: Person;
  saving: boolean;
  setSaving: (saving: boolean) => void;
}) {
  const { d, session } = useOffice();
  // A workspace refresh replaces the snapshot while this form is open.
  const [scope] = useState(d.context);
  const [invitation, show] = useState<InvitationStatus>();
  const [email, setEmail] = useState("");
  const [personal, confirm] = useState(false);
  const [revoking, revoke] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [retry, reload] = useState(0);
  const clipboard = useClipboard();
  const pending = invitation?.status === "pending";
  const { id } = person;

  useEffect(() => {
    let active = true;
    api.invitation(scope, id).then(
      (data) => {
        if (active) show(data);
      },
      (e) => {
        if (active) setError(problemMessage(e));
      },
    );
    return () => {
      active = false;
    };
  }, [scope, id, retry]);

  async function save() {
    if (saving || !invitation || (!revoking && (!personal || !email.trim())))
      return;
    setSaving(true);
    setError("");
    try {
      if (revoking) {
        show(await api.revokeInvitation(scope, id));
        setLink("");
      } else {
        const { path, ...state } = await api.issueInvitation(
          scope,
          id,
          email.trim(),
        );
        const url = new URL(path, location.origin);
        if (url.origin !== location.origin || !url.hash) throw new Error();
        if (
          session.review &&
          ["127.0.0.1", "localhost"].includes(location.hostname) &&
          ["8917", "8918"].includes(location.port)
        ) {
          url.port = location.port === "8918" ? "8920" : "8919";
        }
        show(state);
        setLink(url.href);
      }
      setEmail("");
      clipboard.reset();
    } catch (e) {
      setError(problemMessage(e));
      if (!(e instanceof Problem && e.status === 422)) {
        show(undefined);
        setLink("");
      }
    } finally {
      revoke(false);
      confirm(false);
      setSaving(false);
    }
  }

  return (
    <Stack gap="md" style={{ overflowWrap: "anywhere" }}>
      <Text size="sm">
        <strong>{person.name}</strong> · รุ่น {d.cohort.number} ·{" "}
        {person.student || person.code}
      </Text>
      {session.review && (
        <Text size="sm" c="var(--muted)">
          โหมดสาธิต ใช้รหัสจำลอง ไม่มีการส่งอีเมลจริง
        </Text>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!invitation ? (
        error ? (
          <Button
            onClick={() => {
              setError("");
              reload((n) => n + 1);
            }}
          >
            ตรวจสถานะอีกครั้ง
          </Button>
        ) : (
          <Text role="status" size="sm">
            กำลังตรวจคำเชิญ…
          </Text>
        )
      ) : (
        <>
          <Text size="sm" role="status">
            {progress[invitation.status]}
            {invitation.emailHint && " · " + invitation.emailHint}
            {pending && invitation.expiresAt && (
              <>
                <br />
                ใช้ได้ถึง {dateTime(invitation.expiresAt)} น. เวลาไทย
              </>
            )}
            {invitation.acceptedAt &&
              " · " + dateTime(invitation.acceptedAt) + " น."}
          </Text>
          {revoking ? (
            <>
              <Text size="sm">
                ผู้เรียนจะใช้ลิงก์นี้ไม่ได้อีก ต้องออกลิงก์ใหม่หากต้องการเชิญอีกครั้ง
              </Text>
              <Group justify="flex-end">
                <Button disabled={saving} onClick={() => revoke(false)}>
                  กลับ
                </Button>
                <Button disabled={saving} kind="danger" onClick={save}>
                  ยืนยันยกเลิกลิงก์
                </Button>
              </Group>
            </>
          ) : link ? (
            <>
              <TextInput
                readOnly
                label="ลิงก์เฉพาะผู้เรียน"
                value={link}
                onFocus={(e) => e.currentTarget.select()}
              />
              <Text size="sm">
                ลิงก์จะแสดงครั้งนี้เท่านั้น คัดลอกส่งให้ผู้เรียนโดยตรงก่อนปิดหน้าต่าง
                ระบบไม่ส่งลิงก์ให้อัตโนมัติ
              </Text>
              {clipboard.error && (
                <p role="alert" className="error">
                  คัดลอกอัตโนมัติไม่ได้ กรุณาเลือกและคัดลอกลิงก์จากช่องด้านบน
                </p>
              )}
              <Group justify="space-between">
                <Button kind="flat" onClick={() => revoke(true)}>
                  ยกเลิกลิงก์
                </Button>
                <Button
                  kind="primary"
                  icon={Copy}
                  onClick={() => clipboard.copy(link)}
                >
                  {clipboard.copied ? "คัดลอกแล้ว" : "คัดลอกลิงก์"}
                </Button>
              </Group>
            </>
          ) : (
            invitation.status !== "accepted" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void save();
                }}
              >
                <Stack gap="md">
                  <TextInput
                    required
                    type="email"
                    autoComplete="off"
                    maxLength={254}
                    label="อีเมลส่วนตัวของผู้เรียน"
                    styles={{ description: { color: "var(--muted)" } }}
                    description={
                      scope.role === "P"
                        ? "ใช้บัญชีเดิมของผู้เรียน หากเป็นผู้เรียนใหม่ให้ใช้อีเมลที่ลงทะเบียนไว้"
                        : "หากมีบัญชีแล้ว ให้ใช้อีเมลเดิมที่ผูกไว้"
                    }
                    disabled={saving}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.currentTarget.value);
                      confirm(false);
                      setError("");
                    }}
                  />
                  <Checkbox
                    required
                    checked={personal}
                    disabled={saving}
                    onChange={(e) => confirm(e.currentTarget.checked)}
                    label="ตรวจสอบกับผู้เรียนแล้วว่าอีเมลนี้ใช้ส่วนตัว ไม่ใช้ร่วมกับผู้ช่วยหรือทีม"
                  />
                  <Text size="sm">
                    {pending && <strong>ลิงก์เดิมจะใช้ไม่ได้ทันทีที่ออกลิงก์ใหม่ </strong>}
                    ลิงก์มีอายุ 72 ชั่วโมง คัดลอกส่งให้ผู้เรียนเอง
                  </Text>
                  <Group justify={pending ? "space-between" : "flex-end"}>
                    {pending && (
                      <Button
                        disabled={saving}
                        kind="flat"
                        onClick={() => revoke(true)}
                      >
                        ยกเลิกลิงก์
                      </Button>
                    )}
                    <Button
                      type="submit"
                      kind="primary"
                      disabled={saving || !email.trim() || !personal}
                    >
                      {invitation.status === "none" ? "ออกลิงก์เชิญ" : "ออกลิงก์ใหม่"}
                    </Button>
                  </Group>
                </Stack>
              </form>
            )
          )}
        </>
      )}
    </Stack>
  );
}
