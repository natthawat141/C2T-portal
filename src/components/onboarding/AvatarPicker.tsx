import { useId, useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";
import { initials } from "@/lib/initials";

const accepted = ["image/jpeg", "image/png", "image/webp"];

async function thumbnail(file: File) {
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const side = Math.min(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.min(side, 320);
    const ctx = canvas.getContext("2d");
    if (!ctx || !side) throw new Error("Invalid image");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      image,
      (width - side) / 2,
      (height - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    for (const quality of [0.9, 0.78, 0.6, 0.4]) {
      const result = canvas.toDataURL("image/jpeg", quality);
      if (
        result.length <= 96000 &&
        result.startsWith("data:image/jpeg;base64,")
      )
        return result;
    }
    throw new Error("Could not compress image");
  } finally {
    URL.revokeObjectURL(source);
  }
}

export function AvatarPicker({
  value,
  name,
  onChange,
  onBusyChange,
  disabled = false,
}: {
  value: string;
  name: string;
  onChange: (avatarUrl: string) => void;
  onBusyChange?: (busy: boolean) => void;
  disabled?: boolean;
}) {
  const {
    t: { photo },
  } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const hint = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"invalid" | "large" | null>(null);

  async function choose(file?: File) {
    if (!file) return;
    if (!accepted.includes(file.type)) return setError("invalid");
    if (file.size > 8 * 1024 * 1024) return setError("large");
    setError(null);
    setBusy(true);
    onBusyChange?.(true);
    try {
      const photo = await thumbnail(file);
      if (input.current) onChange(photo);
    } catch {
      setError("invalid");
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return (
    <div aria-busy={busy} className="flex items-center gap-3 sm:gap-4">
      <input
        ref={input}
        hidden
        type="file"
        aria-label={photo.add}
        accept={accepted.join(",")}
        disabled={disabled || busy}
        onChange={(event) => {
          void choose(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <Avatar className="size-[76px] border-[3px] border-white shadow-[0_0_0_1px_#cad8e6] sm:size-[88px]">
        <AvatarImage src={value || undefined} alt={name} />
        <AvatarFallback className="bg-cuw-blue-soft text-2xl font-medium text-cuw-blue">
          {initials(name) || <Camera />}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            disabled={disabled || busy}
            onClick={() => input.current?.click()}
            variant="outline"
            aria-describedby={hint}
            className="max-w-full min-h-11 gap-2 px-3 py-2 text-base [overflow-wrap:anywhere]"
          >
            {busy ? <Spinner /> : <Camera aria-hidden="true" />}
            {value ? photo.change : photo.add}
          </Button>
          {value && (
            <Button
              type="button"
              variant="ghost"
              className="size-11 p-0"
              aria-label={photo.remove}
              title={photo.remove}
              disabled={disabled || busy}
              onClick={() => {
                setError(null);
                onChange("");
              }}
            >
              <Trash2 aria-hidden="true" className="size-[18px]" />
            </Button>
          )}
        </div>
        <p id={hint} className="mt-1.5 text-sm text-cuw-secondary">
          {photo.hint}
        </p>
        {error && (
          <p role="alert" className="mt-1 text-sm text-cuw-red-text">
            {photo[error]}
          </p>
        )}
      </div>
    </div>
  );
}
