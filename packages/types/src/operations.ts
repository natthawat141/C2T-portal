/** Per-grant projection. Private details never travel with the executive summary. */
export type FollowUpSource =
  "attendance" | "missed" | "survey" | "callback" | "care";
export type TaskChange = {
  at: string;
  by: string;
  action: string;
  owner: string;
  reason: string;
};
export type FollowUp = {
  id: string;
  person: string;
  event: string;
  source: FollowUpSource;
  ref: string;
  subject: string;
  instructions: string;
  owner: string;
  team: string;
  state: "pending" | "active" | "waiting" | "returned" | "done" | "cancelled";
  offered?: string;
  offeredDue?: string;
  waitingFor?: "member" | "team" | "call";
  due: string;
  firstDue: string;
  created: string;
  accepted?: string;
  ended?: string;
  updated: string;
  version: number;
  history: TaskChange[];
};
export type TaskRow = FollowUp & {
  name: string;
  contact: string;
  language: string;
  hours: string;
  assignee: string;
  mine: boolean;
  offeredToMe?: boolean;
  offeredName?: string;
  canContact: boolean;
};
export type Scale = {
  count: number;
  base: number;
};
export type Dimension = {
  id: string;
  name: string;
  value: number;
  total?: number;
  unit?: string;
  note?: string;
};
export type LessonResult = {
  id: string;
  title: string;
  starts: string;
  type: string;
  required: boolean;
  state: string;
  eligible: number;
  present: number;
  late: number;
  leave: number;
  absent: number;
  unknown: number;
  confirmed: number;
  kept: number;
  missed: number;
  survey: Scale;
  rounds: number;
  closedRounds: number;
};
export type Pulse = {
  id: string;
  event: string;
  title: string;
  state: string;
  until: string;
  sent: number;
  completed: number;
  callback: number;
  ratings: {
    name: string;
    sum: number;
    count: number;
    max: number;
    shown: number;
    distribution: number[];
  }[];
};
export type ServiceHours = {
  start: string;
  end: string;
  days: string[];
  dates: string[];
  since: string;
};
export type OutcomeRow = {
  name: string;
  people: number;
  requests: number;
  callback: number;
  confirmed: number;
  consent: number;
  referred: number;
  pickedUp: number;
  won: number;
  lost: number;
  withdrawn: number;
};
export type Journey = {
  months: OutcomeRow[];
  channels: OutcomeRow[];
  waiting: {
    key: string;
    records?: string[];
    name: string;
    count: number;
    timed: number;
    oldest?: number;
    median?: number;
  }[];
  speed: Dimension[];
  limited: boolean;
};
export type Insight = {
  journey?: Journey;
  service?: { hours?: ServiceHours; rows: Dimension[] };
  lessons: LessonResult[];
  learnerCount: number;
  attended: number;
  noVisits: number;
  repeat: number;
  absentTwice: number;
  responses: Pulse[];
  answered: number;
  tasks: Dimension[];
  business: Dimension[];
  engagement: Dimension[];
  community: Dimension[];
  groups: {
    id: string;
    name: string;
    size: number;
    presence: Scale;
    visitors: number;
    hosts: number;
    external: number;
  }[];
  losses: { label: string; count: number }[];
  stages: { label: string; count: number }[];
  alumni: { month: number; people: number; returned: number }[];
  history: {
    id: string;
    name: string;
    started: string;
    approved: number;
    lessons: number;
    returns: Scale;
    answers: Scale;
  }[];
};
export type Answer = {
  person: string;
  text: string;
  callback: boolean;
  at: string;
  values?: Record<string, string[]>;
};
export type Question = {
  id: string;
  title: string;
  type:
    "text" | "short" | "date" | "datetime" | "single" | "multiple" | "rating";
  translations?: { en: string; zh: string };
  optionLabels?: { en: string[]; zh: string[] };
  condition?: { id: string; value: string };
  required: boolean;
  options: string[];
};
export type Poll = {
  id: string;
  event: string;
  title: string;
  question: string;
  deadline: string;
  status: string;
  recipients: number;
  completed: number;
  callback: number;
  answers: Answer[];
  questions?: Question[];
  eligible?: string[];
  starts?: string;
  audience?: "all" | "present" | "group" | "invited";
  group?: string;
  credit?: number;
  purpose?: string;
  publishedAt?: string;
  plannedCount?: number;
  edits?: { at: string; actor: string; change: string }[];
  lastReminder?: string;
  owner?: string;
  submitted?: boolean;
  improvement?: {
    text: string;
    by: string;
    due: string;
    owner: string;
    result: string;
  };
  version?: number;
  confidential?: boolean;
  legacy?: boolean;
};
