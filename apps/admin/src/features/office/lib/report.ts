import type {
  OfficeData,
  LessonResult,
  Person,
  Scale,
  Invite,
} from "@c2t/types/office";
import type { Query } from "./context";
export const thaiDate = (s: string) =>
  new Date(Date.parse(s) + 25200000).toISOString().slice(0, 10);
export const percent = (n: number, d: number) =>
  d ? Number(((100 * n) / d).toFixed(1)).toLocaleString("th-TH") + "%" : "—";
export const totals = <T>(items: T[], f: (v: T) => number) =>
  items.reduce((sum, x) => sum + f(x), 0);
export const here = (r: Invite) => ["late", "present"].includes(r.attendance);
export type LearnerRow = {
  id: string;
  person: Person;
  marks: Record<string, string>;
  count: number;
  total: number;
  streak: number;
  answered: Scale;
  last: string;
  event: string;
  unconfirmed: boolean;
};
export function breakdown(d: OfficeData, q: Query) {
  const a = d.insights!;
  const scope = a.lessons.filter(
    (x) =>
      (!q.start || thaiDate(x.starts) >= q.start) &&
      (!q.end || thaiDate(x.starts) <= q.end) &&
      (!q.kind || (q.kind === "required" ? x.required : x.type === q.kind)),
  );
  const personal = !!(q.owner || q.group);
  const people = new Map(d.people.map((x) => [x.id, x]));
  const rows = d.invites.filter(
    (i) =>
      (!q.owner || people.get(i.person)?.owner === q.owner) &&
      (!q.group || i.cohortGroup === q.group),
  );
  const lessons = scope
    .map((x): LessonResult => {
      if (!personal) return x;
      const invited = rows.filter((i) => i.event === x.id);
      const taken = invited.filter(here);
      return {
        ...x,
        eligible: invited.length,
        present: taken.length,
        late: taken.filter((i) => i.attendance === "late").length,
        leave: invited.filter((i) => i.attendance === "excused").length,
        absent: invited.filter((i) => i.attendance === "absent").length,
        unknown: invited.filter((i) => !i.attendance).length,
        confirmed: invited.filter((i) => i.rsvp === "yes").length,
        missed: invited.filter(
          (i) => i.rsvp === "yes" && i.attendance === "absent",
        ).length,
        kept: taken.filter((i) => i.rsvp === "yes").length,
      };
    })
    .filter((e) => !personal || e.eligible);
  const closed = lessons.filter((e) => e.state === "closed");
  const sample = closed.filter(
    (x) => (q.kind && q.kind !== "required") || x.required,
  );
  const responses = a.responses.filter((r) =>
    lessons.some((x) => x.id === r.event),
  );
  const polls = responses.filter((r) => r.state === "closed");
  const members: LearnerRow[] = [];
  const byPair = new Map(rows.map((i) => [i.id, i]));
  for (const person of d.people) {
    const marks: Record<string, string> = {};
    let count = 0,
      total = 0,
      streak = 0,
      last = "",
      event = "",
      unconfirmed = false;
    for (const e of sample) {
      const i = byPair.get(e.id + ":" + person.id);
      if (!i) continue;
      marks[e.id] = i.attendance;
      total++;
      if (here(i)) {
        count++;
        last = e.starts;
      }
      if (i.attendance === "absent") {
        streak++;
        event = e.id;
      } else streak = 0;
      if (i.rsvp === "yes" && !here(i)) unconfirmed = true;
    }
    if (!total) continue;
    const forms = d.surveys.filter(
      (r) =>
        polls.some((p) => p.id === r.id) &&
        !r.confidential &&
        r.eligible?.includes(person.id),
    );
    members.push({
      id: person.id,
      person,
      marks,
      count,
      total,
      streak,
      last,
      event,
      unconfirmed,
      answered: {
        base: forms.length,
        count: forms.filter((p) =>
          p.answers.some((y) => y.person === person.id),
        ).length,
      },
    });
  }
  return {
    scope,
    rows,
    lessons,
    closed,
    sample,
    personal,
    responses,
    polls,
    members,
    attended: totals(sample, (e) => e.present),
    eligible: totals(sample, (e) => e.eligible),
    submitted: totals(polls, (p) => p.completed),
    received: totals(polls, (p) => p.sent),
  };
}
export type Breakdown = ReturnType<typeof breakdown>;
