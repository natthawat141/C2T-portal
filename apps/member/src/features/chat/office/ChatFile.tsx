import { useEffect, useEffectEvent, useState, useRef } from "react";
import { Paperclip, X, Download, Play, LoaderCircle } from "lucide-react";
import { watchOfficePreview, saveOfficeFile } from "@c2t/api-client/office";
import { type OfficeAttachment, type OfficeContext } from "@c2t/types/office";
import { useChatLabels } from "./labels";

export function ChatFile({
  context,
  file,
  onError,
}: {
  context: OfficeContext;
  file: OfficeAttachment;
  onError: (reason?: string) => void;
}) {
  const { l } = useChatLabels();
  const warn = useEffectEvent(onError);
  const { cohort, grant } = context;
  const { id, mime } = file;
  const picture = ["image/png", "image/jpeg", "image/webp"].includes(mime);
  const video = mime.startsWith("video/");
  const [playing, play] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const [image, show] = useState("");
  const [broken, failed] = useState(false);
  const [busy, working] = useState(false);
  useEffect(() => {
    const target = anchor.current;
    if ((!picture && !playing) || !target) return;
    return watchOfficePreview(
      target,
      { cohort, grant },
      { id, mime },
      show,
      () => {
        failed(true);
        viewer.current?.close();
        warn();
      },
    );
  }, [cohort, grant, id, mime, picture, playing]);
  async function save() {
    if (busy) return;
    working(true);
    try {
      await saveOfficeFile(context, file);
    } catch {
      onError();
    } finally {
      working(false);
    }
  }
  if ((!picture && !video) || broken)
    return (
      <button
        className="club-file"
        type="button"
        onClick={save}
        disabled={busy}
      >
        <Paperclip size={15} />
        {file.name}{" "}
        <small>{Math.max(1, Math.round(file.size / 1024))} KB</small>
      </button>
    );
  return (
    <>
      <button
        ref={anchor}
        type="button"
        aria-label={(video ? l.video : l.image) + " · " + file.name}
        className={video ? "club-file" : "club-preview"}
        disabled={!image && !video}
        onClick={() => {
          if (video) play(true);
          viewer.current?.showModal();
        }}
      >
        {video ? (
          <>
            <Play size={18} />
            <span>
              {l.video} ·{" "}
              {file.size < 1024 * 1024
                ? Math.max(1, Math.round(file.size / 1024)) + " KB"
                : (file.size / 1024 / 1024).toFixed(1) + " MB"}
            </span>
          </>
        ) : image ? (
          <img src={image} alt={file.name} onError={() => failed(true)} />
        ) : (
          <LoaderCircle size={19} />
        )}
      </button>
      <dialog
        className="club-picture"
        ref={viewer}
        aria-label={file.name}
        onClose={() => {
          if (video) {
            play(false);
            show("");
          }
        }}
      >
        <div>
          <button type="button" onClick={save} disabled={busy}>
            <Download size={20} />
            {l.download}
          </button>
          <button
            type="button"
            aria-label={l.close}
            onClick={() => viewer.current?.close()}
          >
            <X size={22} />
          </button>
        </div>
        {video ? (
          image ? (
            <video
              controls
              playsInline
              src={image}
              onError={() => {
                viewer.current?.close();
                failed(true);
                onError(l.videoError);
              }}
            />
          ) : (
            <LoaderCircle className="mx-auto my-6" size={24} />
          )
        ) : (
          image && <img src={image} alt={file.name} />
        )}
      </dialog>
    </>
  );
}
