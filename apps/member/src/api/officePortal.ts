// The regular member pages consume the same role-filtered projection as Office.
// Never use the preview fixtures or the legacy API as a fallback on this route.
import { PortalApiError } from "@c2t/api-client";
import type {
  CaseItem,
  OfficeData,
  Meeting,
  Person,
  RoomPerson,
} from "@c2t/types/office";
import type {
  AccountProfile,
  AttendanceRecord,
  DirectoryMember,
  MemberGroup,
  MembershipCard,
} from "./community";
import type { FeedPost, MemberEvent, ProgrammeDocument } from "@/shared/models";
import type { SessionResponse } from "./types";
import type { SupportRequest } from "@/features/support/services/support";
import { loadOfficeMember, postOfficeMember } from "./officeSession";

function self(data: OfficeData) {
  const person = data.people.find((p) => p.id === data.context.id);
  if (
    !person ||
    data.context.role !== "M" ||
    data.context.cohort !== data.cohort.id
  )
    throw new PortalApiError(403);
  return person;
}

function identity(data: OfficeData, me: Person): SessionResponse {
  return {
    status: me.status,
    contact: me.contact,
    contactMasked: me.contact ? "•••• " + me.contact.slice(-4) : "",
    onboardingCompleted: true,
    profile: {
      preferredLanguage:
        me.language === "zh" || me.language === "en" ? me.language : "th",
      enrollmentId: me.id,
      memberId: me.memberId,
      registeredName: me.name,
      displayName: me.name,
      cohortLabel: data.cohort.label,
      tierLabel: data.cohort.course,
      avatarUrl: "",
    },
  };
}

function profile(data: OfficeData, me: Person): AccountProfile {
  return {
    registeredName: me.name,
    displayName: me.name,
    organization: me.company,
    cohortLabel: data.cohort.label,
    tierLabel: data.cohort.course,
    avatarUrl: "",
    position: "",
    location: "",
    profileBio: "",
    birthDate: null,
    preferredLanguage:
      me.language === "en" || me.language === "zh" ? me.language : "th",
    visibility: "hidden",
  };
}

function card(data: OfficeData, me: Person): MembershipCard {
  if (me.card === "revoked") return { status: "revoked" };
  if (
    !data.cohort.features.includes("cards") ||
    me.card !== "issued" ||
    !me.student ||
    me.status !== "approved"
  )
    return { status: "not_eligible" };
  return {
    status: "active",
    displayName: me.name,
    studentId: me.student,
    membershipNumber: me.code,
    cardNumber: me.student,
    cardAudience: "hidden",
    position: "",
    avatarUrl: "",
    cohortLabel: data.cohort.label,
    tierLabel: data.cohort.course,
  };
}

// Every Office lesson is an invitation. Emit it once as a MemberEvent so the
// schedule and the event page use the same answer, deadline and revision.
function invitations(data: OfficeData, me: Person) {
  const mine = new Map(
    data.invites.filter((r) => r.person === me.id).map((r) => [r.event, r]),
  );
  return data.meetings.flatMap((meeting) => {
    const invite = mine.get(meeting.id);
    if (!invite || meeting.state === "draft" || meeting.state === "cancelled")
      return [];
    return [{ meeting, invite }];
  });
}

function documentsFor(meeting: Meeting): ProgrammeDocument[] {
  const { id, publishedAt } = meeting;
  if (!publishedAt) return [];
  const files = (meeting.materialFiles ?? []).map((file) => ({
    id: id + "/" + file.id,
    sessionId: id,
    title: file.name,
    description: meeting.title,
    fileName: file.name,
    mimeType: file.mime,
    publishedAt,
  }));
  const href = meeting.material;
  if (!href || !/^https:\/\//i.test(href)) return files;
  return [
    ...files,
    {
      id,
      sessionId: id,
      title: meeting.title,
      description: new URL(href).hostname,
      href,
      fileName: "",
      mimeType: "text/uri-list",
      publishedAt,
    },
  ];
}

function events(data: OfficeData, me: Person): MemberEvent[] {
  const polls = new Set(data.surveys.map((x) => x.event));
  const scores = new Map(
    data.marks
      .filter((x) => x.person === me.id && x.state === "released")
      .map((x) => [x.event, x.points]),
  );
  return invitations(data, me).map(({ meeting, invite }) => ({
    id: meeting.id,
    title: meeting.title,
    description: meeting.description,
    venue: meeting.venue,
    startsAt: meeting.starts,
    endsAt: meeting.ends,
    required: meeting.required,
    category:
      me.liveGroup &&
      (meeting.target === me.liveGroup || meeting.hostGroup === me.liveGroup)
        ? "group"
        : meeting.type === "network"
          ? "networking"
          : "programme",
    points: scores.get(meeting.id),
    rsvp:
      invite.rsvp === "yes"
        ? "going"
        : invite.rsvp === "no"
          ? "not_going"
          : null,
    invitation: {
      version: invite.version,
      state:
        invite.rsvp === "info" || meeting.respond === false
          ? "info"
          : invite.rsvp === "waitlist"
            ? "waitlist"
            : meeting.state === "done" ||
                Date.parse(meeting.replyBy || meeting.ends) <=
                  Date.parse(data.now)
              ? "closed"
              : "response",
      closesAt:
        meeting.state === "done" ? null : meeting.replyBy || meeting.ends,
      checkin:
        meeting.checkin === "open" &&
        !invite.attendance &&
        meeting.state === "published",
      survey: polls.has(meeting.id),
      map: meeting.map,
      documents: documentsFor(meeting),
    },
  }));
}

function attendance(data: OfficeData, me: Person): AttendanceRecord[] {
  return invitations(data, me).map(({ meeting, invite }) => {
    const status = invite.attendance;
    return {
      sessionId: meeting.id,
      title: meeting.title,
      startsAt: meeting.starts,
      status:
        status === "present" ||
        status === "late" ||
        status === "absent" ||
        status === "excused"
          ? status
          : Date.parse(meeting.starts) > Date.parse(data.now)
            ? "upcoming"
            : "pending",
    };
  });
}

function contact(p: RoomPerson): DirectoryMember {
  return {
    id: p.id,
    displayName: p.name,
    relationship: "none",
    canMessage: false,
  };
}

function contacts(list: RoomPerson[] | undefined, me: Person) {
  return (list ?? [])
    .filter((p) => !p.removed && !p.staff && p.id !== me.id)
    .map(contact);
}

function group(data: OfficeData, me: Person): MemberGroup | null {
  const team = data.teams.find((x) => x.id === me.liveGroup);
  if (
    !data.cohort.features.includes("groups") ||
    !data.cohort.published ||
    !team
  )
    return null;
  const room = data.chat?.threads.find(
    (t) => t.kind === "class" && t.id === "class." + team.id && !t.invited,
  );
  const board = data.gradebook?.board;
  const leaderboard =
    board?.rows.flatMap((row) =>
      row.points === undefined
        ? []
        : [
            {
              groupId: row.group,
              title: row.name,
              score: row.points,
            },
          ],
    ) ?? [];
  return {
    id: team.id,
    title: team.name,
    description: "",
    cohortLabel: data.cohort.label,
    memberCount: team.published,
    chatThreadId: room?.id ?? "",
    members: contacts(room?.members, me),
    rankingStatus: leaderboard.some((row) => row.groupId === team.id)
      ? "published"
      : "pending",
    rankingUpdatedAt: board?.released,
    leaderboard,
    history: [],
  };
}

function directory(data: OfficeData, me: Person) {
  const roster = new Map(
    contacts(data.chat?.contacts, me).map((m) => [m.id, m]),
  );
  for (const p of group(data, me)?.members ?? []) roster.set(p.id, p);
  return [...roster.values()].map((m) => ({
    ...m,
    cohortLabel: data.cohort.label,
  }));
}

export interface OfficeFeedScope {
  enabled: boolean;
  canPost: boolean;
  cohortLabel: string;
  team?: { id: string; title: string };
}

function feedScope(data: OfficeData, me: Person): OfficeFeedScope {
  const enabled =
    import.meta.env.MODE !== "portal" &&
    data.cohort.features.includes("community");
  const team = group(data, me);
  return {
    enabled,
    canPost: enabled && data.context.actions.includes("member.post"),
    cohortLabel: data.cohort.label,
    team: team ? { id: team.id, title: team.title } : undefined,
  };
}

function posts(
  data: OfficeData,
  me: Person,
  scope = feedScope(data, me),
): FeedPost[] {
  if (!scope.enabled) return [];
  const visibleAuthors = new Set(directory(data, me).map((p) => p.id));
  return data.posts
    .filter(
      (p) =>
        p.status === "published" &&
        (p.audience === "cohort" ||
          p.audience === "global" ||
          p.audience === scope.team?.id),
    )
    .map((p) => ({
      id: p.id,
      author: p.author,
      authorId: p.member && visibleAuthors.has(p.member) ? p.member : undefined,
      officeGroup:
        p.audience === scope.team?.id ? scope.team?.title : undefined,
      mine: p.member === me.id,
      createdAt: p.at,
      text: p.title && p.title !== p.text ? p.title + "\n" + p.text : p.text,
      cohortLabel: p.audience === "global" ? undefined : data.cohort.label,
      audience: "club",
      hasPhoto: false,
      liked: false,
      likeCount: 0,
      comments: [],
      reactionCounts: { like: 0, love: 0, applause: 0 },
    }));
}

function ticket(item: CaseItem, grant: string): SupportRequest {
  const { category, state } = item;
  return {
    id: item.id,
    reference: item.ref,
    clientRequestId: item.clientRequestId,
    subject: item.subject,
    description: item.description,
    category:
      category === "programme" ||
      category === "account" ||
      category === "membership"
        ? category
        : "other",
    status:
      state === "resolved" || state === "in_progress" ? state : "received",
    createdAt: item.at,
    language: item.language,
    messages: item.messages
      .filter((m) => m.visible)
      .map((m) => ({
        id: m.id,
        author: m.owner === grant ? "member" : "staff",
        clientMessageId: m.owner === grant ? m.request : undefined,
        text: m.text,
        createdAt: m.at,
      })),
  };
}

function tickets(data: OfficeData, me: Person) {
  return data.cases
    .filter((x) => x.person === me.id && x.canOpen)
    .map((x) => ticket(x, data.context.grant));
}

function requireRecord<T>(record: T | undefined) {
  if (!record) throw new PortalApiError(404);
  return record;
}

function record(path: string, prefix: string) {
  const id = path.slice(prefix.length);
  return path.startsWith(prefix) && id && !id.includes("/")
    ? decodeURIComponent(id)
    : undefined;
}

function read(path: string, data: OfficeData, me: Person) {
  switch (path) {
    case "/session":
    case "/auth/access-status":
      return identity(data, me);
    case "/onboarding/draft":
      return null;
    case "/programme/sessions":
      return [];
    case "/programme/documents":
      return invitations(data, me).flatMap(({ meeting }) =>
        documentsFor(meeting),
      );
    case "/community/events":
      return events(data, me);
    case "/community/attendance":
      return attendance(data, me);
    case "/community/group":
      return group(data, me);
    case "/community/profile":
      return profile(data, me);
    case "/community/membership-card":
      return card(data, me);
    case "/community/members":
      return directory(data, me);
    case "/community/office-feed": {
      const scope = feedScope(data, me);
      return { scope, posts: posts(data, me, scope) };
    }
    case "/community/feed":
      return posts(data, me);
    case "/support/requests":
      return {
        items: tickets(data, me),
        canManage: false,
        serviceLanguage: me.language,
        rmRoomId: data.chat?.threads.find((t) => t.kind === "direct")?.id,
      };
  }
  const event = record(path, "/community/events/");
  if (event) return requireRecord(events(data, me).find((e) => e.id === event));
  const member = record(path, "/community/members/");
  if (member)
    return {
      ...requireRecord(directory(data, me).find((m) => m.id === member)),
      recent: posts(data, me).filter((p) => p.authorId === member),
    };
  throw new PortalApiError(404);
}

async function write(
  path: string,
  method: string,
  raw: RequestInit["body"],
  data: OfficeData,
  me: Person,
) {
  if (typeof raw !== "string") throw new PortalApiError(400);
  const body = JSON.parse(raw);
  const event =
    path.endsWith("/rsvp") && record(path.slice(0, -5), "/community/events/");
  if (method === "PUT" && event) {
    const current = requireRecord(
      events(data, me).find((row) => row.id === event),
    );
    if (current.invitation?.version !== body.version)
      throw new PortalApiError(409);
    if (body.status !== "going" && body.status !== "not_going")
      throw new PortalApiError(400);
    await postOfficeMember(data, "member.rsvp", {
      event,
      version: body.version,
      choice: body.status === "going" ? "yes" : "no",
    });
    const updated = await loadOfficeMember();
    return requireRecord(
      events(updated, self(updated)).find((e) => e.id === event),
    );
  }
  if (method === "POST" && path === "/community/office-feed") {
    const scope = feedScope(data, me);
    if (
      !scope.canPost ||
      !body.audience ||
      (body.audience !== "cohort" && body.audience !== scope.team?.id)
    )
      throw new PortalApiError(403);
    return postOfficeMember(data, "member.post", {
      audience: body.audience,
      title: body.title,
      text: body.text,
    });
  }
  if (method === "POST" && path === "/support/requests") {
    const result = await postOfficeMember(
      data,
      "member.ask",
      {
        type: "general",
        category: body.category,
        subject: body.subject,
        text: body.description,
        language: body.language,
      },
      body.clientRequestId,
    );
    const updated = await loadOfficeMember();
    return requireRecord(
      tickets(updated, self(updated)).find((x) => x.id === result.id),
    );
  }
  const id =
    path.endsWith("/messages") &&
    record(path.slice(0, -9), "/support/requests/");
  if (method === "POST" && id) {
    requireRecord(tickets(data, me).find((t) => t.id === id));
    await postOfficeMember(
      data,
      "member.respond",
      { id, text: body.text },
      body.clientMessageId,
    );
    const updated = await loadOfficeMember();
    return requireRecord(
      tickets(updated, self(updated)).find((x) => x.id === id),
    );
  }
  throw new PortalApiError(405);
}

export async function officePortalRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  options.signal?.throwIfAborted();
  const data = await loadOfficeMember();
  options.signal?.throwIfAborted();
  const me = self(data);
  const method = options.method ?? "GET";
  return (
    method === "GET"
      ? read(path, data, me)
      : await write(path, method, options.body, data, me)
  ) as T;
}
