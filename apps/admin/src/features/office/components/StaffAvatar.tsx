import { useEffect, useRef, useState } from "react";
import { FileButton, Group, Stack, Text } from "@mantine/core";
import { Camera, Trash2 } from "lucide-react";
import { officeFileBlob } from "@c2t/api-client/office";
import { Avatar, Button } from "./Controls";
import { useOffice } from "../lib/context";

export function StaffAvatar({
  name,
  avatar,
  size,
}: {
  name: string;
  avatar?: string;
  size?: number;
}) {
  const {
    d: {
      context: { cohort, grant, id },
    },
  } = useOffice();
  const [image, setImage] = useState<{ key: string; url: string }>();
  const key = [cohort, grant, id, avatar].join("/");
  useEffect(() => {
    if (!avatar) return;
    const controller = new AbortController();
    let url = "";
    void officeFileBlob(
      cohort,
      grant,
      avatar,
      controller.signal,
      "staff-avatars",
    )
      .then((blob) => {
        if (controller.signal.aborted || !blob.type.startsWith("image/"))
          return;
        url = URL.createObjectURL(blob);
        setImage({ key, url });
      })
      .catch(() => {
        /* Initials remain available when the photo cannot be loaded. */
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [avatar, cohort, grant, key]);
  return (
    <Avatar
      name={name}
      size={size}
      src={image?.key === key ? image.url : undefined}
    />
  );
}

// The preview is the actual square crop that is sent on Save. Re-encoding also
// removes camera metadata and keeps a full-size original out of the upload.
async function profilePicture(file: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    !file.size ||
    file.size > 12 * 1024 * 1024
  )
    throw Error();
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    canvas.width = canvas.height = Math.min(side, 448);
    const ctx = canvas.getContext("2d");
    if (!ctx || side < 1) throw Error();
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  } finally {
    bitmap.close();
  }
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.88),
  );
  if (!blob || blob.size > 524288) throw Error();
  return new File([blob], "profile.jpg", { type: blob.type });
}

export function ProfilePictureField({
  value,
  onChange,
  onProcessing,
}: {
  value?: File | null;
  onChange: (value?: File | null) => void;
  onProcessing: (active: boolean) => void;
}) {
  const {
    d: { context },
    busy,
  } = useOffice();
  const [src, preview] = useState("");
  const [error, warn] = useState(false);
  const [reading, read] = useState(false);
  const reset = useRef<() => void>(null);
  useEffect(() => {
    if (!value) return;
    const url = URL.createObjectURL(value);
    preview(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);
  const choose = async (file: File | null) => {
    reset.current?.();
    if (!file || busy) return;
    warn(false);
    read(true);
    onProcessing(true);
    try {
      onChange(await profilePicture(file));
    } catch {
      warn(true);
    } finally {
      read(false);
      onProcessing(false);
    }
  };
  return (
    <Stack gap="xs">
      <Group gap="md" wrap="nowrap">
        {value ? (
          <Avatar size={68} src={src} name={context.name} />
        ) : (
          <StaffAvatar
            size={68}
            name={context.name}
            avatar={value === null ? undefined : context.avatar}
          />
        )}
        <Stack gap={4} flex={1} miw={0}>
          <Group gap="xs">
            <FileButton
              resetRef={reset}
              accept="image/jpeg,image/png,image/webp"
              inputProps={{ "aria-label": "เลือกรูปโปรไฟล์" }}
              onChange={(file) => void choose(file)}
            >
              {(props) => (
                <Button {...props} icon={Camera} disabled={reading || busy}>
                  {reading
                    ? "กำลังเตรียมรูป"
                    : value || context.avatar
                      ? "เปลี่ยนรูป"
                      : "เพิ่มรูปโปรไฟล์"}
                </Button>
              )}
            </FileButton>
            {(value || context.avatar) && value !== null && (
              <Button
                icon={Trash2}
                kind="flat"
                disabled={reading || busy}
                onClick={() => {
                  warn(false);
                  onChange(null);
                }}
              >
                ลบรูป
              </Button>
            )}
            {value !== undefined && (
              <Button
                kind="quiet"
                disabled={reading || busy}
                onClick={() => {
                  warn(false);
                  onChange(undefined);
                }}
              >
                คืนค่าเดิม
              </Button>
            )}
          </Group>
          <Text size="xs" c="dimmed">
            รูปใช้ภายในทีม · JPG, PNG หรือ WebP ไม่เกิน 12 MB
          </Text>
        </Stack>
      </Group>
      {error && (
        <Text size="sm" role="alert" c="red">
          อ่านรูปไม่ได้ กรุณาเลือกรูปใหม่ตามชนิดและขนาดที่ระบุ
        </Text>
      )}
    </Stack>
  );
}
