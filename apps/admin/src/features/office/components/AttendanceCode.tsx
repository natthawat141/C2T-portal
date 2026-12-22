import { useCallback, useRef, useState } from "react";
import { Modal } from "@mantine/core";
import { QrScanner, RollingQr } from "@c2t/qr";
import { QrCode, ScanLine } from "lucide-react";
import type { AttendancePreview, Meeting } from "@c2t/types/office";
import { useOffice, fullDate, time, label } from "../lib/context";
import { api } from "../services/http";
import { Button, DetailLine, Empty } from "./Controls";

export function AttendanceCode({
  meeting: e,
  member = false,
}: {
  meeting: Meeting;
  member?: boolean;
}) {
  const { d, can, busy, run } = useOffice();
  const [mode, show] = useState<"display" | "scan">();
  const [preview, inspect] = useState<AttendancePreview>();
  const [warning, warn] = useState(""),
    [received, read] = useState("");
  const [done, finish] = useState("");
  const serial = useRef(0);
  const scope = useRef(d.context);
  scope.current = d.context;
  const issue = useCallback(() => api.issue(scope.current, e.id), [e.id]);
  const revoke = useCallback((code: string) => {
    void api.revoke(scope.current, code).catch(() => {});
  }, []);
  const now = Date.now();
  const opens = Date.parse(e.starts) - 3600000;
  if (
    e.checkin !== "open" ||
    e.state !== "published" ||
    Date.parse(e.ends) <= now
  )
    return null;
  if (!member && !can("attendance.scan")) return null;
  if (now < opens)
    return (
      <small>
        QR เปิด {fullDate(new Date(opens).toISOString())}{" "}
        {time(new Date(opens).toISOString())} น.
      </small>
    );
  function clear() {
    serial.current++;
    inspect(undefined);
    read("");
    warn("");
    finish("");
  }
  function close() {
    if (!busy) {
      show(undefined);
      clear();
    }
  }
  async function scan(code: string) {
    if (received) return;
    const n = ++serial.current;
    read(code);
    try {
      const data = await api.inspect(scope.current, e.id, code);
      if (n === serial.current) inspect(data);
    } catch (err) {
      if (n === serial.current)
        warn(err instanceof Error ? err.message : "QR ใช้งานไม่ได้");
    }
  }
  async function confirm() {
    if (!preview) return;
    const result = await run(member ? "member.checkin" : "attendance.scan", {
      person: preview.person,
      event: e.id,
      code: received,
    });
    if (result) finish(result.message);
    else warn("ยังไม่บันทึก กรุณาตรวจรายการล่าสุดแล้วสแกนอีกครั้ง");
  }
  const presenting = mode === "display";
  const title = presenting
    ? member
      ? "QR เข้าเรียนของฉัน"
      : "QR คาบเรียน"
    : member
      ? "สแกน QR ห้องเรียน"
      : "สแกน QR ผู้เรียน";
  return (
    <>
      {(member || can("attendance.open")) && (
        <Button icon={QrCode} onClick={() => show("display")}>
          {member ? "แสดง QR ของฉัน" : "QR คาบเรียน"}
        </Button>
      )}
      <Button icon={ScanLine} onClick={() => show("scan")}>
        {member ? "สแกนเข้าเรียน" : "สแกนผู้เรียน"}
      </Button>
      <Modal
        opened={!!mode}
        onClose={close}
        centered
        fullScreen={presenting && !member}
        size={434}
        title={title}
        closeButtonProps={{ "aria-label": "ปิด QR" }}
      >
        <div
          className={
            "roll-screen" + (presenting && !member ? " projection" : "")
          }
        >
          <h2>{e.title}</h2>
          <p>
            รุ่น {d.cohort.number} · {fullDate(e.starts)} · {time(e.starts)}–
            {time(e.ends)} น.
          </p>
          <p>{e.venue}</p>
          {mode &&
            (presenting ? (
              <RollingQr
                language="th"
                alt={title}
                issue={issue}
                revoke={revoke}
              />
            ) : done ? (
              <>
                <p role="status">{done}</p>
                <Button kind="primary" onClick={member ? close : clear}>
                  {member ? "ปิด" : "สแกนคนถัดไป"}
                </Button>
              </>
            ) : warning ? (
              <>
                <p role="alert">{warning}</p>
                <Button onClick={clear}>สแกนใหม่</Button>
              </>
            ) : preview ? (
              <div className="scan-person">
                <DetailLine name="ชื่อ" value={preview.name} />
                <DetailLine name="รหัสผู้เรียน" value={preview.student} />
                {preview.status ? (
                  <p>ลงชื่อแล้ว · {label(preview.status)}</p>
                ) : (
                  <p>ตรวจชื่อและคาบเรียนให้ตรงก่อนยืนยัน</p>
                )}
                <div className="inline-actions">
                  <Button disabled={busy} onClick={clear}>
                    สแกนใหม่
                  </Button>
                  {!preview.status && (
                    <Button kind="primary" disabled={busy} onClick={confirm}>
                      ยืนยันมาเรียน
                    </Button>
                  )}
                </div>
              </div>
            ) : received ? (
              <Empty title="กำลังตรวจรหัส…" />
            ) : (
              <QrScanner language="th" onRead={(code) => void scan(code)} />
            ))}
        </div>
      </Modal>
    </>
  );
}
