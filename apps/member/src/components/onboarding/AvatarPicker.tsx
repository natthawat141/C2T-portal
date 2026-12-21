import { useId, useRef, useState } from "react";
import { Camera, Crop, Trash2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { PhotoCropDialog } from "@/components/common/PhotoCropDialog";
import {
  cropTypes,
  profileOrPostPhoto,
  type PhotoSelection,
} from "@/components/common/photoCrop";
import { useI18n } from "@/i18n";
import { initials } from "@/lib/initials";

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
  const [selection, setSelection] = useState<PhotoSelection>();
  const [previous, setPrevious] = useState<PhotoSelection>();
  const busy = !!selection;
  const [error, setError] = useState<"invalid" | "large" | null>(null);

  function edit(next?: PhotoSelection) {
    setError(null);
    setSelection(next);
    onBusyChange?.(!!next);
  }
  function choose(file?: File) {
    if (!file) return;
    if (!cropTypes.includes(file.type) || !file.size)
      return setError("invalid");
    if (file.size > 8 * 1024 * 1024) return setError("large");
    edit({ source: file });
  }
  return (
    <div aria-busy={busy} className="flex items-center gap-3 sm:gap-4">
      <input
        ref={input}
        hidden
        type="file"
        aria-label={photo.add}
        accept={cropTypes.join(",")}
        disabled={disabled || busy}
        onChange={(event) => {
          choose(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {selection && (
        <PhotoCropDialog
          avatar
          selection={selection}
          onCancel={() => edit()}
          onApply={(crop) => {
            const result = profileOrPostPhoto(crop, "avatar");
            setPrevious(crop.selection);
            onChange(result);
            edit();
          }}
        />
      )}
      <div className="relative shrink-0">
        <Avatar className="size-[76px] border-[3px] border-white shadow-[0_0_0_1px_#cad8e6] sm:size-[88px]">
          <AvatarImage src={value || undefined} alt={name} />
          <AvatarFallback className="bg-cuw-blue-soft text-2xl font-medium text-cuw-blue">
            {initials(name) || <Camera />}
          </AvatarFallback>
        </Avatar>
        {value && (
          <button
            type="button"
            className="absolute -inset-1 flex items-end justify-end rounded-full"
            title={photo.crop}
            aria-label={photo.crop}
            disabled={disabled || busy}
            onClick={() => edit(previous ?? { source: value })}
          >
            <span className="grid size-8 place-items-center rounded-full border-2 border-white bg-cuw-blue text-white">
              <Crop className="size-4" aria-hidden />
            </span>
          </button>
        )}
      </div>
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
            <Camera aria-hidden="true" />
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
                setPrevious(undefined);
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
