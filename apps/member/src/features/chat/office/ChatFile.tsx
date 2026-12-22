import { useEffect, useState, useRef } from "react";
import { Paperclip, X, Download } from "lucide-react";
import { officeFileBlob, saveOfficeFile } from "@c2t/api-client/office";
import type { OfficeAttachment, OfficeContext } from "@c2t/types/office";
import { useChatLabels } from "./labels";

export function ChatFile({
  context,
  file,
  onError,
}: {
  context: OfficeContext;
  file: OfficeAttachment;
  onError: () => void;
}) {
  const { l } = useChatLabels();
  const { cohort, grant } = context;
  const { id, mime } = file;
  const picture = mime === "image/png" || mime === "image/jpeg";
  const anchor = useRef<HTMLButtonElement>(null);
  const viewer = useRef<HTMLDialogElement>(null);
  const [image, show] = useState("");
  const [broken, failed] = useState(false);
  const [busy, working] = useState(false);
  useEffect(() => {
    const target = anchor.current;
    if (!picture || !target) return;
    const controller = new AbortController();
    let local = "";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void officeFileBlob(cohort, grant, id, controller.signal)
          .then((blob) => {
            if (controller.signal.aborted) return;
            if (blob.type !== mime || blob.size > 1572864) throw Error();
            local = URL.createObjectURL(blob);
            show(local);
          })
          .catch(() => {
            if (!controller.signal.aborted) failed(true);
          });
      },
      { rootMargin: "100px" },
    );
    observer.observe(target);
    return () => {
      observer.disconnect();
      controller.abort();
      if (local) URL.revokeObjectURL(local);
    };
  }, [cohort, grant, id, mime, picture]);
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
  if (!picture || broken)
    return (
      <button
        className="club-file"
        type="button"
        onClick={save}
        disabled={busy}
      >
        <Paperclip size={15} />
        {file.name}
      </button>
    );
  return (
    <>
      <button
        ref={anchor}
        type="button"
        aria-label={l.image + " · " + file.name}
        className="club-preview"
        disabled={!image}
        onClick={() => viewer.current?.showModal()}
      >
        {image ? (
          <img src={image} alt={file.name} onError={() => failed(true)} />
        ) : (
          <span>{file.name}</span>
        )}
      </button>
      <dialog className="club-picture" ref={viewer} aria-label={file.name}>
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
        {image && <img src={image} alt={file.name} />}
      </dialog>
    </>
  );
}
