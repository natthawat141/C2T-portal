import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { useProgrammeResource } from "@/hooks/useProgrammeResource";
import { useI18n } from "@/i18n";
import { memberCopy } from "@/i18n/member";

export function ResourceBody<T>({
  resource,
  children,
  missingMessage,
  loadingPreview,
}: {
  resource: ReturnType<typeof useProgrammeResource<T>>;
  children: (value: T) => ReactNode;
  missingMessage?: string;
  loadingPreview?: ReactNode;
}) {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const { result, retry } = resource;

  if (!result && loadingPreview) return loadingPreview;
  if (!result)
    return (
      <p
        role="status"
        className="flex items-center gap-2 py-4 text-sm text-cuw-secondary"
      >
        <Spinner aria-hidden="true" />
        {copy.loading}
      </p>
    );
  if ("error" in result) {
    const missing =
      result.error instanceof Error &&
      "status" in result.error &&
      result.error.status === 404;
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
        <p role="alert" className="text-sm text-cuw-red-text">
          {missing && missingMessage ? missingMessage : copy.loadError}
        </p>
        {!(missing && missingMessage) && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={retry}
            className="min-h-11"
          >
            {copy.retry}
          </Button>
        )}
      </div>
    );
  }
  return children(result.value);
}
