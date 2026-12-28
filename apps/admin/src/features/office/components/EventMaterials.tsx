import { FileButton, Group, Stack, Text, UnstyledButton } from "@mantine/core";
import { Paperclip, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { saveOfficeFile } from "@c2t/api-client/office";
import {
  type Meeting,
  type OfficeAttachment,
  materialLimit,
  materialMaxBytes,
  materialTypes,
} from "@c2t/types/office";
import { type Data, useOffice } from "../lib/context";
import { Button, IconButton } from "./Controls";

import { type Item, selection } from "../lib/eventMaterials";
const accept = Object.keys(materialTypes)
  .map((ext) => "." + ext)
  .join(",");
const fileInfo = (file: Item) =>
  file.name +
  " · " +
  (file.size < 1048576
    ? Math.max(1, Math.round(file.size / 1024)) + " KB"
    : (file.size / 1048576).toFixed(1) + " MB");

export function MaterialPicker({
  items,
  change,
  disabled,
}: {
  items: Item[];
  change: (files: Item[]) => void;
  disabled: boolean;
}) {
  const reset = useRef<() => void>(null);
  function add(next: File[]) {
    reset.current?.();
    if (!next.length) return;
    if (items.length + next.length > materialLimit) {
      toast.error("แนบได้ไม่เกิน " + materialLimit + " ไฟล์ต่อกิจกรรม");
      return;
    }
    for (const file of next) {
      const ext = file.name.split(".").at(-1)?.toLowerCase() ?? "";
      if (
        !Object.hasOwn(materialTypes, ext) ||
        file.name.length > 150 ||
        !file.size ||
        file.size >
          materialMaxBytes(materialTypes[ext as keyof typeof materialTypes])
      ) {
        toast.error(
          "ตรวจประเภท ขนาด และชื่อไฟล์ (ไม่เกิน 150 ตัวอักษร) · " + file.name,
        );
        return;
      }
    }
    change([...items, ...next]);
  }
  return (
    <Stack gap="xs">
      <FileButton
        multiple
        resetRef={reset}
        accept={accept}
        onChange={add}
        inputProps={{ "aria-label": "เลือกไฟล์ประกอบกิจกรรม" }}
      >
        {(props) => (
          <Button
            {...props}
            icon={Paperclip}
            disabled={disabled || items.length >= materialLimit}
          >
            แนบไฟล์จากเครื่อง
          </Button>
        )}
      </FileButton>
      <Text size="xs">
        สูงสุด {materialLimit} ไฟล์ · PDF, DOCX, XLSX, PPTX, JPG, PNG, WebP ไม่เกิน
        20 MB ต่อไฟล์ · MP4, MOV, WebM ไม่เกิน 50 MB ต่อไฟล์
      </Text>
      {items.map((file, index) => (
        <Group key={index} wrap="nowrap" gap="xs">
          <Text size="sm" flex={1} style={{ overflowWrap: "anywhere" }}>
            {fileInfo(file)}
          </Text>
          <IconButton
            icon={X}
            title={"เอา " + file.name + " ออก"}
            aria-label={"เอา " + file.name + " ออก"}
            disabled={disabled}
            onClick={() => change(items.filter((_, i) => i !== index))}
          />
        </Group>
      ))}
    </Stack>
  );
}

export function MaterialReview({ values }: { values: Data }) {
  return (
    <Stack gap="xs">
      <Text size="sm" style={{ overflowWrap: "anywhere" }}>
        {String(values.material || "ไม่มีลิงก์เอกสาร")}
      </Text>
      {selection(values).map((item, index) => (
        <Text key={index} size="sm" style={{ overflowWrap: "anywhere" }}>
          {fileInfo(item)}
        </Text>
      ))}
      {!selection(values).length && <Text size="sm">ไม่มีไฟล์แนบ</Text>}
    </Stack>
  );
}

export function MaterialFiles({ meeting }: { meeting: Meeting }) {
  const { d } = useOffice();
  const [busy, setBusy] = useState("");
  if (!meeting.materialFiles?.length) return null;
  async function download(file: OfficeAttachment) {
    setBusy(file.id);
    try {
      await saveOfficeFile(d.context, file, meeting.id);
    } catch {
      toast.error("ดาวน์โหลดไม่สำเร็จ กรุณาตรวจสิทธิ์หรือโหลดข้อมูลล่าสุด");
    } finally {
      setBusy("");
    }
  }
  return (
    <Stack gap="xs">
      {meeting.materialFiles.map((file) => (
        <UnstyledButton
          key={file.id}
          type="button"
          className="case-download"
          disabled={!!busy}
          onClick={() => download(file)}
        >
          <Paperclip size={14} />
          <Text component="span" size="sm" style={{ overflowWrap: "anywhere" }}>
            {busy === file.id ? "กำลังดาวน์โหลด…" : fileInfo(file)}
          </Text>
        </UnstyledButton>
      ))}
    </Stack>
  );
}
