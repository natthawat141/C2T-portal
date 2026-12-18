import { useCallback } from "react";
import { X } from "lucide-react";
import { communityApi } from "@/api/community";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { ResourceBody } from "./ProgrammeContent";
import { useProgrammeResource } from "./useProgrammeResource";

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
    <ResourceBody resource={resource}>
      {({ photo }) => (
        <Dialog>
          <DialogTrigger asChild>
            <button
              type="button"
              className="block w-full cursor-zoom-in bg-cuw-surface"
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
            className="w-fit max-w-[96vw] overflow-hidden bg-cuw-navy p-0 sm:max-w-[96vw]"
          >
            <DialogTitle className="sr-only">{alt}</DialogTitle>
            <img
              alt={alt}
              src={photo}
              className="max-h-[90dvh] max-w-[96vw] object-contain"
            />
            <DialogClose asChild>
              <Button
                variant="outline"
                size="icon"
                className="absolute top-2 right-2 size-11 rounded-full bg-white"
                aria-label={copy.closePhoto}
              >
                <X className="size-5" />
              </Button>
            </DialogClose>
          </DialogContent>
        </Dialog>
      )}
    </ResourceBody>
  );
}
