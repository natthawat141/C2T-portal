import { lazy, useEffect, useState } from "react";
import { FileButton, Group, Image, Text } from "@mantine/core";
import { ImagePlus, X } from "lucide-react";
import { chatFileType } from "@c2t/types/office";
import { Button, IconButton } from "./Controls";
import "../pages/knowledge.css";
import "./request-document.css";

const ChapterEditor = lazy(() =>
  import("./ChapterEditor").then(({ ChapterEditor }) => ({
    default: ChapterEditor,
  })),
);

export type RequestDraft = { text: string; image?: File };

export function RequestDocument({
  handoff,
  value,
  change,
  disabled,
}: {
  handoff: boolean;
  value: RequestDraft;
  change: (next: RequestDraft) => void;
  disabled: boolean;
}) {
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const { image, text } = value;
  useEffect(() => {
    if (!image) return;
    const src = URL.createObjectURL(image);
    setPreview(src);
    return () => URL.revokeObjectURL(src);
  }, [image]);
  function attach(file: File | null) {
    if (disabled || !handoff) return;
    if (file && !chatFileType(file.name, file.size)?.startsWith("image/")) {
      setError("แนบรูป JPG, PNG หรือ WebP ไม่เกิน 20 MB");
      return;
    }
    setError("");
    change({ ...value, image: file ?? undefined });
  }
  return (
    <section
      className="rm-brief"
      onPasteCapture={(event) => {
        const file = event.clipboardData.files[0];
        if (file && handoff) {
          event.preventDefault();
          event.stopPropagation();
          attach(file);
        }
      }}
      inert={disabled}
    >
      <Text component="h3" size="md" fw={600} mb="xs">
        {handoff ? "อยากให้หัวหน้าช่วยอะไร" : "สิ่งที่ต้องตามต่อ"}
      </Text>
      <ChapterEditor
        section={handoff ? "request" : "followUp"}
        role=""
        value={text}
        onChange={(text) => change({ ...value, text })}
      />
      {text.length > 5400 && (
        <Text c={text.length > 6000 ? "red" : "dimmed"} size="xs" ta="end">
          {text.length} / 6,000
        </Text>
      )}
      {handoff && (
        <Group mt="xs" gap="sm">
          <FileButton
            accept="image/jpeg,image/png,image/webp"
            onChange={attach}
          >
            {(props) => (
              <Button {...props} icon={ImagePlus}>
                {image ? "เปลี่ยนรูป" : "แนบรูป"}
              </Button>
            )}
          </FileButton>
          {image && (
            <IconButton title="ลบรูปออก" icon={X} onClick={() => attach(null)} />
          )}
          {!image && (
            <Text size="xs" c="dimmed">
              วางรูปได้ในหน้านี้
            </Text>
          )}
        </Group>
      )}
      {error && (
        <Text c="red" size="sm" role="alert">
          {error}
        </Text>
      )}
      {image && preview && (
        <Image
          src={preview}
          alt="รูปแนบก่อนส่ง"
          fit="contain"
          w="auto"
          maw="100%"
          mah={300}
          mt="sm"
          radius="md"
        />
      )}
    </section>
  );
}
