import {
  FileButton,
  UnstyledButton,
  ActionIcon as MantineActionIcon,
} from "@mantine/core";
import { saveOfficeFile } from "@c2t/api-client/office";
import { useRef, useState } from "react";
import { Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import type { OfficeAttachment } from "@c2t/types/office";
import { useOffice } from "../lib/context";

export function FileChoice({
  file,
  choose,
}: {
  file: File | null;
  choose: (file: File | null) => void;
}) {
  const reset = useRef<() => void>(null);
  return (
    <div className="case-file">
      <FileButton
        resetRef={reset}
        inputProps={{ "aria-label": "เลือกไฟล์แนบ" }}
        accept="image/png,image/jpeg,application/pdf"
        onChange={(next) => {
          reset.current?.();
          if (!next) return;
          if (
            !["image/png", "image/jpeg", "application/pdf"].includes(
              next.type,
            ) ||
            !next.size ||
            next.size > 1572864 ||
            next.name.length > 150
          ) {
            toast.error("แนบ JPG, PNG หรือ PDF ขนาดไม่เกิน 1.5 MB");
            return;
          }
          choose(next);
        }}
      >
        {(props) => (
          <UnstyledButton
            {...props}
            type="button"
            title="แนบ JPG, PNG หรือ PDF ไม่เกิน 1.5 MB"
          >
            <Paperclip size={15} />
            <span>{file ? file.name : "แนบไฟล์"}</span>
          </UnstyledButton>
        )}
      </FileButton>
      {file && (
        <MantineActionIcon
          type="button"
          aria-label="เอาไฟล์ออก"
          onClick={() => choose(null)}
        >
          <X size={15} />
        </MantineActionIcon>
      )}
    </div>
  );
}
export function CaseFile({ file }: { file: OfficeAttachment }) {
  const { d } = useOffice();
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await saveOfficeFile(d.context, file);
    } catch {
      toast.error("เปิดไฟล์ไม่สำเร็จ โปรดตรวจสิทธิ์ในเคสนี้อีกครั้ง");
    } finally {
      setBusy(false);
    }
  };
  return (
    <UnstyledButton
      type="button"
      className="case-download"
      disabled={busy}
      onClick={save}
    >
      <Paperclip size={14} />
      {file.name} · {Math.max(1, Math.round(file.size / 1024))} KB
    </UnstyledButton>
  );
}
