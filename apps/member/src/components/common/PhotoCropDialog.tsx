import { useEffect, useRef, useState } from "react";
import { X, Minus, Plus, RotateCcw } from "lucide-react";
import Cropper, { type Area } from "react-easy-crop";
import "react-easy-crop/react-easy-crop.css";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";
import type { PhotoSelection, PhotoCrop } from "./photoCrop";

const labels = {
  th: {
    title: "ครอปรูป",
    avatar: "ปรับรูปโปรไฟล์",
    reset: "เริ่มใหม่",
    use: "ใช้รูปนี้",
    original: "ต้นฉบับ",
    hint: "ลากเพื่อเลื่อนรูป กางสองนิ้วเพื่อขยาย",
    zoom: "ซูมรูป",
    plus: "ขยายรูป",
    minus: "ย่อรูป",
    cancel: "ยกเลิก",
    invalid: "เปิดรูปไม่ได้ กรุณาเลือกรูปใหม่",
    error: "ปรับรูปไม่สำเร็จ ลองซูมหรือเลือกรูปใหม่",
  },
  en: {
    title: "Crop photo",
    avatar: "Profile photo",
    reset: "Reset",
    use: "Use photo",
    original: "Original",
    hint: "Drag to reposition. Pinch or use the slider to zoom.",
    zoom: "Zoom",
    plus: "Zoom in",
    minus: "Zoom out",
    cancel: "Cancel",
    invalid: "Cannot open this photo. Choose another one.",
    error: "Couldn't save this crop. Try zooming in or choose another photo.",
  },
  zh: {
    title: "裁剪图片",
    avatar: "调整头像",
    reset: "重置",
    use: "使用图片",
    original: "原图",
    hint: "拖动调整位置，双指缩放或使用滑块。",
    zoom: "缩放",
    plus: "放大图片",
    minus: "缩小图片",
    cancel: "取消",
    invalid: "无法打开图片，请重新选择。",
    error: "裁剪失败。请尝试放大或选择其他图片。",
  },
};

export function PhotoCropDialog({
  selection,
  avatar = false,
  onCancel,
  onApply,
}: {
  selection: PhotoSelection;
  avatar?: boolean;
  onCancel: () => void;
  onApply: (crop: PhotoCrop) => void | Promise<void>;
}) {
  const { language } = useI18n();
  const t = labels[language];
  const { source } = selection;
  const [image, setImage] = useState<HTMLImageElement>();
  const [ratio, setRatio] = useState(avatar ? 1 : (selection.ratio ?? 0));
  const [zoom, setZoom] = useState(1);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<"invalid" | "error">();
  const area = useRef<{ frame: Area; pixels: Area } | null>(null);
  const [restored, setRestored] = useState(selection.frame);

  useEffect(() => {
    const url =
      typeof source === "string" ? source : URL.createObjectURL(source);
    let alive = true;
    const img = new Image();
    img.src = url;
    img.decode().then(
      () => {
        if (alive) setImage(img);
      },
      () => {
        if (alive) setError("invalid");
      },
    );
    return () => {
      alive = false;
      if (typeof source !== "string") URL.revokeObjectURL(url);
    };
  }, [source]);

  const original = image ? image.naturalWidth / image.naturalHeight : 1;
  const aspect = ratio || original;
  const canAdjust = !!image && !saving;
  const reset = (next: number) => {
    setRestored(undefined);
    setRatio(next);
    setZoom(1);
    setCrop({ x: 0, y: 0 });
    setError(undefined);
  };
  async function confirm() {
    if (!area.current || !image || saving) return;
    setSaving(true);
    try {
      await onApply({
        image,
        pixels: area.current.pixels,
        selection: { source, ratio, frame: area.current.frame },
      });
    } catch {
      setError("error");
      setSaving(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onCancel();
      }}
    >
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.target as HTMLElement).focus();
        }}
        className="flex h-dvh max-w-none flex-col gap-0 overflow-y-auto rounded-none bg-white p-0 text-base text-cuw-navy data-open:animate-none sm:max-w-none md:h-[min(90dvh,760px)] md:max-w-[540px] md:rounded-3xl"
      >
        <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-1 px-2 pt-[max(.5rem,env(safe-area-inset-top))] pb-2">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={t.cancel}
            disabled={saving}
            onClick={onCancel}
          >
            <X className="size-6" aria-hidden />
          </Button>
          <DialogTitle className="text-lg font-semibold">
            {avatar ? t.avatar : t.title}
          </DialogTitle>
          <Button
            type="button"
            className="justify-self-end gap-1 px-1.5 text-[15px] text-cuw-blue"
            variant="ghost"
            disabled={!canAdjust}
            onClick={() => reset(avatar ? 1 : 0)}
          >
            <RotateCcw aria-hidden className="size-4 max-[360px]:hidden" />
            {t.reset}
          </Button>
        </header>
        <div className="relative grid min-h-44 flex-1 place-items-center overflow-hidden bg-[#101927] text-white [container-type:size]">
          {image && (
            <div
              className="relative"
              style={{
                width: "min(94cqw, " + 94 * aspect + "cqh)",
                height: "min(94cqh, " + 94 / aspect + "cqw)",
              }}
            >
              <Cropper
                image={image.src}
                disableAutomaticStylesInjection
                crop={crop}
                zoom={zoom}
                aspect={aspect}
                objectFit={
                  original > aspect ? "vertical-cover" : "horizontal-cover"
                }
                cropShape={avatar ? "round" : "rect"}
                showGrid={!avatar && (ratio !== 0 || zoom > 1)}
                style={{
                  cropAreaStyle: {
                    border: "2px solid white",
                    color: "rgba(5,12,24,.62)",
                  },
                }}
                maxZoom={4}
                initialCroppedAreaPercentages={restored}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropAreaChange={(frame, pixels) => {
                  area.current = { frame, pixels };
                  setReady(true);
                }}
                cropperProps={{ "aria-label": t.hint, role: "group" }}
              />
            </div>
          )}
          {!ready && !error && <Spinner className="absolute size-7" />}
          {error === "invalid" && (
            <p role="alert" className="px-5 text-center">
              {t.invalid}
            </p>
          )}
        </div>
        <div className="shrink-0 space-y-2 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          <DialogDescription className="text-center text-[15px] leading-6 text-cuw-secondary">
            {t.hint}
          </DialogDescription>
          {!avatar && (
            <div className="grid grid-cols-4 gap-1 rounded-2xl bg-cuw-surface p-1">
              {([0, 1, 4 / 5, 16 / 9] as const).map((value, index) => (
                <button
                  key={value}
                  type="button"
                  disabled={!canAdjust}
                  aria-pressed={ratio === value}
                  className="min-h-11 rounded-xl text-[15px] font-medium text-cuw-secondary aria-pressed:bg-white aria-pressed:text-cuw-blue aria-pressed:shadow-sm"
                  onClick={() => {
                    if (value !== ratio) reset(value);
                  }}
                >
                  {[t.original, "1:1", "4:5", "16:9"][index]}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="rounded-full"
              aria-label={t.minus}
              disabled={!canAdjust || zoom <= 1}
              onClick={() => setZoom(Math.max(1, zoom - 0.25))}
            >
              <Minus className="size-5" aria-hidden />
            </Button>
            <input
              className="h-11 min-w-0 flex-1 cursor-pointer accent-cuw-blue"
              type="range"
              min={1}
              max={4}
              step={0.01}
              value={zoom}
              aria-label={t.zoom}
              aria-valuetext={Math.round(zoom * 100) + "%"}
              disabled={!canAdjust}
              onChange={(e) => setZoom(e.target.valueAsNumber)}
            />
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="rounded-full"
              aria-label={t.plus}
              disabled={!canAdjust || zoom >= 4}
              onClick={() => setZoom(Math.min(4, zoom + 0.25))}
            >
              <Plus className="size-5" aria-hidden />
            </Button>
          </div>
          {error === "error" && (
            <p role="alert" className="text-sm text-cuw-red-text">
              {t.error}
            </p>
          )}
          {error === "invalid" ? (
            <Button
              type="button"
              size="lg"
              className="w-full"
              onClick={onCancel}
            >
              {t.cancel}
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              className="w-full"
              disabled={!ready || saving}
              onClick={confirm}
            >
              {saving && <Spinner />}
              {t.use}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
