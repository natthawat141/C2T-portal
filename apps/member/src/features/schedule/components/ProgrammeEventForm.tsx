import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { scheduleCopy } from "../lib/ScheduleCopy";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { communityApi } from "@/api/community";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { memberCopy } from "@/i18n/member";
import { communityCopy } from "@/i18n/community";
import { programmeCopy } from "@/i18n/programme";
import { CommunityPanel } from "@/components/common/CommunityPanel";

export function ProgrammeEventForm() {
  const { language } = useI18n();
  const t = programmeCopy[language];
  const copy = communityCopy[language];
  const navigate = useNavigate();
  const [state, setState] = useState<"ready" | "saving" | "invalid" | "error">(
    "ready",
  );
  const [dirty, setDirty] = useState(false);
  const allowNextNavigation = useUnsavedChanges(
    dirty,
    scheduleCopy[language].unsaved,
  );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === "saving") return;
    const data = new FormData(e.currentTarget);
    const read = (field: string) => String(data.get(field) ?? "").trim();
    const start = Date.parse(read("startsAt") + "+07:00");
    const end = Date.parse(read("endsAt") + "+07:00");
    if (!(start > Date.now() && end > start)) {
      setState("invalid");
      return;
    }
    setState("saving");
    try {
      const event = await communityApi.createEvent({
        title: read("title"),
        venue: read("venue"),
        description: read("description"),
        startsAt: new Date(start).toISOString(),
        endsAt: new Date(end).toISOString(),
      });
      allowNextNavigation();
      navigate("/events/" + encodeURIComponent(event.id), { replace: true });
    } catch {
      setState("error");
    }
  }
  return (
    <CommunityPanel>
      <h2 className="mb-4 text-xl font-semibold text-cuw-navy">{t.create}</h2>
      <form onSubmit={submit} onChange={() => setDirty(true)}>
        <fieldset
          disabled={state === "saving"}
          className="grid min-w-0 gap-4 text-sm font-medium text-cuw-navy sm:grid-cols-2"
        >
          <label className="min-w-0">
            {t.eventTitle}
            <Input
              name="title"
              className="mt-1 min-h-11"
              required
              maxLength={100}
            />
          </label>
          <label className="min-w-0">
            {memberCopy[language].venue}
            <Input
              name="venue"
              className="mt-1 min-h-11"
              required
              maxLength={160}
            />
          </label>
          <label className="min-w-0">
            {t.starts}
            <Input
              name="startsAt"
              type="datetime-local"
              className="mt-1 min-h-11 min-w-0"
              required
            />
          </label>
          <label className="min-w-0">
            {t.ends}
            <Input
              name="endsAt"
              type="datetime-local"
              className="mt-1 min-h-11 min-w-0"
              required
            />
          </label>
          <label className="min-w-0 sm:col-span-2">
            {t.description}
            <Textarea
              name="description"
              className="mt-1"
              rows={4}
              maxLength={1000}
              required
            />
          </label>
          {(state === "invalid" || state === "error") && (
            <p role="alert" className="text-cuw-red-text sm:col-span-2">
              {state === "invalid" ? t.badDate : copy.saveError}
            </p>
          )}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" className="min-h-11">
              {state === "saving" ? copy.saving : t.create}
            </Button>
            <Button asChild variant="ghost" className="min-h-11">
              <Link to="/events?category=group">{copy.backToEvents}</Link>
            </Button>
          </div>
        </fieldset>
      </form>
    </CommunityPanel>
  );
}
