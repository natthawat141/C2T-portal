import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { X, ZoomIn, ZoomOut } from "lucide-react";
import { communityApi } from "@/api/community";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { memberCopy } from "@/i18n/member";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { ResourceBody } from "@/components/common/ResourceBody";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

const zoomText = {
  en: { enlarge: "Zoom in", fit: "Fit to screen" },
  th: { enlarge: "ขยายรูป", fit: "ดูรูปพอดีจอ" },
  zh: { enlarge: "放大图片", fit: "适应屏幕" },
};

function PhotoViewer({ photo, alt }: { photo: string; alt: string }) {
  const { language } = useI18n();
  const labels = zoomText[language];
  const [zoomed, setZoomed] = useState(false);
  const [ratio, setRatio] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const scale = zoomed ? 200 : 100;
  const ZoomIcon = zoomed ? ZoomOut : ZoomIn;

  useLayoutEffect(() => {
    const box = viewport.current;
    if (!box || !zoomed || !imageRef.current) return;
    const observer = new ResizeObserver(() => {
      box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
      box.scrollTop = (box.scrollHeight - box.clientHeight) / 2;
    });
    observer.observe(imageRef.current);
    return () => observer.disconnect();
  }, [zoomed]);

  return (
    <>
      <div
        ref={viewport}
        role="region"
        aria-label={alt}
        tabIndex={zoomed ? 0 : -1}
        className="flex size-full touch-auto overflow-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
      >
        <img
          ref={imageRef}
          alt={alt}
          src={photo}
          onLoad={({ currentTarget: image }) =>
            setRatio(image.naturalWidth / image.naturalHeight)
          }
          className="m-auto h-auto max-w-none shrink-0"
          style={{ width: "min(" + scale + "vw," + scale * ratio + "dvh)" }}
        />
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={zoomed ? labels.fit : labels.enlarge}
        title={zoomed ? labels.fit : labels.enlarge}
        onClick={() => setZoomed(!zoomed)}
        className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-[max(0.75rem,env(safe-area-inset-left))] size-12 rounded-full bg-white shadow-sm"
      >
        <ZoomIcon aria-hidden className="size-6" />
      </Button>
    </>
  );
}

export function FeedPhoto({ id, author }: { id: string; author: string }) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const load = useCallback(
    (signal: AbortSignal) => communityApi.getPostPhoto(id, signal),
    [id],
  );
  const resource = useProgrammeResource(load);
  const alt = copy.photoBy.replace("{name}", author);

  return (
    <ResourceBody
      resource={resource}
      loadingPreview={
        <Skeleton
          className="aspect-[3/2] w-full rounded-none"
          role="status"
          aria-label={memberCopy[language].loading}
        />
      }
    >
      {({ photo }) => (
        <Dialog>
          <DialogTrigger asChild>
            <button
              type="button"
              className="block w-full cursor-zoom-in bg-cuw-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cuw-blue"
              aria-label={copy.openPhoto}
            >
              <img
                alt={alt}
                src={photo}
                className="max-h-[520px] w-full object-contain"
              />
            </button>
          </DialogTrigger>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            className="block h-dvh max-w-none overflow-hidden rounded-none bg-cuw-navy p-0 sm:max-w-none"
          >
            <DialogTitle className="sr-only">{alt}</DialogTitle>
            <PhotoViewer photo={photo} alt={alt} />
            <DialogClose asChild>
              <Button
                variant="outline"
                size="icon"
                className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] size-12 rounded-full bg-white shadow-sm"
                aria-label={copy.closePhoto}
              >
                <X aria-hidden className="size-6" />
              </Button>
            </DialogClose>
          </DialogContent>
        </Dialog>
      )}
    </ResourceBody>
  );
}
