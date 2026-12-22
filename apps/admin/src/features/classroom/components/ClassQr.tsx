import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Group, Modal, Stack, Text, Title } from "@mantine/core";
import { QrCode, ScanLine } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { PortalApiError } from "@c2t/api-client";
import { QrScanner, RollingQr, type Pass, type RollResult } from "@c2t/qr";
import { dates } from "@/shared/dates";
import { message, submit } from "@/api/staffApi";

type Props = {
  cohortId: string;
  meeting: { id: string; title: string; startsAt: string };
  canDisplay: boolean;
  count: number;
  total: number;
};
const states = {
  present: "มาเรียน",
  absent: "ขาด",
  late: "มาสาย",
  excused: "ลา",
};

export function ClassQr({
  cohortId,
  meeting,
  canDisplay,
  count,
  total,
}: Props) {
  const [mode, show] = useState<"display" | "scan">();
  const cache = useQueryClient();
  const url = "/cohorts/" + cohortId + "/classroom/qr";
  const refresh = useCallback(() => {
    void cache.invalidateQueries({ queryKey: ["classroom", cohortId] });
  }, [cache, cohortId]);
  const display = mode === "display" && canDisplay;
  useEffect(() => {
    if (!display) return;
    const timer = window.setInterval(refresh, 6000);
    return () => {
      window.clearInterval(timer);
      refresh();
    };
  }, [display, refresh]);
  const issue = useCallback(
    () => submit<Pass>(url + "/class", { sessionId: meeting.id }),
    [url, meeting.id],
  );
  const revoke = useCallback(
    (code: string) => {
      void submit(url + "/close", { code, sessionId: meeting.id }).catch(() => {
        // On loss of connectivity the original server expiry still applies.
      });
    },
    [url, meeting.id],
  );
  const [busy, working] = useState(false);
  const [pass, setPass] = useState("");
  const [result, set] = useState<RollResult>();
  const [error, warn] = useState("");
  function reset() {
    set(undefined);
    warn("");
    setPass("");
  }
  function close() {
    if (!busy) {
      show(undefined);
      reset();
    }
  }
  async function read(code: string, confirm = false) {
    if (!code.startsWith("C2T:1:student:")) {
      warn("ให้ผู้เรียนเปิด QR ของฉัน แล้วเลือกเข้าเรียน");
      return;
    }
    working(true);
    try {
      const data = await submit<RollResult>(url + "/student", {
        code,
        confirm,
        sessionId: meeting.id,
      });
      setPass(code);
      set(data);
      if (data.status) {
        refresh();
        void cache.invalidateQueries({ queryKey: ["cohorts"] });
      }
    } catch (e) {
      warn(
        e instanceof PortalApiError && e.status === 404
          ? "QR หมดอายุหรือใช้กับรุ่นนี้ไม่ได้ ให้ผู้เรียนเปิดรหัสใหม่"
          : e instanceof PortalApiError && e.status === 409
            ? "ไม่สามารถลงชื่อได้ ตรวจสอบเวลา รายชื่อ และรหัสที่ใช้ไปแล้ว"
            : message(e),
      );
    } finally {
      working(false);
    }
  }
  return (
    <Group gap={8}>
      {canDisplay && (
        <Button
          variant="light"
          leftSection={<QrCode size={18} />}
          onClick={() => show("display")}
        >
          แสดง QR คาบเรียน
        </Button>
      )}
      <Button leftSection={<ScanLine size={18} />} onClick={() => show("scan")}>
        สแกน QR ผู้เรียน
      </Button>
      <Modal
        opened={!!mode}
        onClose={close}
        fullScreen={display}
        centered
        title={display ? "เช็กชื่อเข้าเรียน" : "สแกน QR ผู้เรียน"}
        closeButtonProps={{ "aria-label": "ปิด" }}
      >
        {display ? (
          <Stack
            align="center"
            justify="center"
            ta="center"
            mih="80dvh"
            gap="sm"
            style={{ "--qr-width": "min(82vw, 52dvh, 620px)" }}
          >
            <Title order={2}>{meeting.title}</Title>
            <Text>{dates.format(new Date(meeting.startsAt))}</Text>
            <RollingQr
              language="th"
              alt="QR คาบเรียน"
              issue={issue}
              revoke={revoke}
            />
            <Text fw={600} size="lg">
              เปิด QR ของฉัน แล้วเลือก “สแกน QR ห้องเรียน”
            </Text>
            <Text c="dimmed">
              บันทึกแล้ว {count} / {total} คน
            </Text>
            <Button variant="default" onClick={close}>
              ปิดหน้าจอ QR
            </Button>
          </Stack>
        ) : (
          mode === "scan" && (
            <Stack>
              <div>
                <Text fw={600}>{meeting.title}</Text>
                <Text c="dimmed" size="sm">
                  {dates.format(new Date(meeting.startsAt))}
                </Text>
              </div>
              {error ? (
                <>
                  <Alert color="red" role="alert">
                    {error}
                  </Alert>
                  <Button onClick={reset}>สแกนอีกครั้ง</Button>
                </>
              ) : busy ? (
                <Text role="status">กำลังตรวจสอบ…</Text>
              ) : result ? (
                <Stack>
                  <Title order={3}>{result.displayName}</Title>
                  {result.studentId && <Text>รหัสผู้เรียน {result.studentId}</Text>}
                  {result.status ? (
                    <>
                      <Alert
                        role="status"
                        color={result.recorded ? "teal" : "blue"}
                      >
                        {result.recorded
                          ? "เช็กชื่อสำเร็จ"
                          : "มีผลเดิมอยู่แล้ว · " + states[result.status]}
                      </Alert>
                      <Button onClick={reset}>สแกนคนถัดไป</Button>
                    </>
                  ) : (
                    <Button onClick={() => void read(pass, true)}>
                      ยืนยันมาเรียน
                    </Button>
                  )}
                </Stack>
              ) : (
                <QrScanner language="th" onRead={(code) => void read(code)} />
              )}
              <Button variant="subtle" disabled={busy} onClick={close}>
                ปิด
              </Button>
            </Stack>
          )
        )}
      </Modal>
    </Group>
  );
}
