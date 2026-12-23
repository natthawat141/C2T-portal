import { Guide, GuideDialog } from "@c2t/guide";
import { useOffice } from "../lib/context";
import { officeLessons } from "../lib/lessons";

export default function OfficeGuide({ close }: { close: () => void }) {
  const env = useOffice();
  const { d, session } = env;
  const { title, grant, cohort, role } = d.context;
  return (
    <GuideDialog close={close} member={role === "M"}>
      <Guide
        scope={JSON.stringify(["office", session.user, cohort, grant])}
        context={title + " · รุ่น " + d.cohort.number + " " + d.cohort.label}
        lessons={officeLessons(env, close)}
      />
    </GuideDialog>
  );
}
