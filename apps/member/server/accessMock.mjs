import {
  contactDraftSchema,
  contactDetailsSchema,
} from "@c2t/types/contact-details";
import { Buffer, randomUUID } from "./fixture-runtime.mjs";
import { socialDirectory } from "./social.mjs";

const cookieName = "cuw-demo-access";
const apiPath = "/api/v1";
const oneHour = 60 * 60 * 1000;
const accessStatuses = ["pending", "not_invited", "suspended"];

function json(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(body));
}

function problem(response, status, code) {
  response.writeHead(status, {
    "Content-Type": "application/problem+json",
    "Cache-Control": "no-store",
  });
  response.end(
    JSON.stringify({ type: "about:blank", status, title: code, code }),
  );
}

function cookie(response, value, maxAge = 3600) {
  response.setHeader(
    "Set-Cookie",
    `${cookieName}=${value}; Path=${apiPath}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`,
  );
}

function sessionKey(request) {
  return request.headers.cookie
    ?.split(";")
    .map((piece) => piece.trim())
    .find((piece) => piece.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
}

async function readBody(request, limit = 32768) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > limit) throw new Error("Request too large");
  }
  const data = JSON.parse(body);
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new Error("JSON object expected");
  }
  return data;
}

function accountStatus(contact) {
  if (contact.includes("pending")) return "pending";
  if (contact.includes("none")) return "not_invited";
  if (contact.includes("suspended")) return "suspended";
  return "approved";
}

function publicContact(contact) {
  const email = contact.match(/^(.).*?(@.+)$/u);
  if (email) return `${email[1]}•••${email[2]}`;
  return contact.length > 4
    ? `${contact.slice(0, 2)}••••${contact.slice(-2)}`
    : "••••";
}

function memberProfile(account) {
  return {
    memberId: account.id,
    registeredName: "Alex Chen",
    displayName: account.profile?.displayName?.trim(),
    cohortLabel: "01",
    tierLabel: "Founding Edition",
    avatarUrl: account?.profile?.avatarUrl ?? "",
  };
}

function accessDetails(session, account) {
  return {
    status: session.status,
    ...(session.status === "approved" && {
      profile: memberProfile(account),
      existingDraft: account.draft ?? null,
      onboardingCompleted: Boolean(account.completedAt),
    }),
  };
}

const privateTextFields = [
  "displayName",
  "genderSelfText",
  "location",
  "organization",
  "position",
  "industry",
  "interestsTopics",
  "networkingGoals",
  "profileBio",
];
const profileSteps = ["basic", "work", "interests", "privacy", "review"];

// The picker encodes only square JPEG thumbnails. Never accept arbitrary URLs.
export function validAvatar(value) {
  if (value === "") return true;
  if (
    typeof value !== "string" ||
    value.length > 96000 ||
    !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(value)
  )
    return false;
  const encoded = value.slice("data:image/jpeg;base64,".length);
  const bytes = Buffer.from(encoded, "base64");
  return (
    bytes.length > 32 &&
    bytes.toString("base64") === encoded &&
    bytes.at(-2) === 0xff &&
    bytes.at(-1) === 0xd9
  );
}

function validDraft(draft) {
  const validDate =
    draft.birthDate === undefined ||
    (typeof draft.birthDate === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(draft.birthDate) &&
      Number.isFinite(Date.parse(draft.birthDate)) &&
      new Date(draft.birthDate).toISOString().slice(0, 10) ===
        draft.birthDate &&
      draft.birthDate <= new Date().toISOString().slice(0, 10));
  return (
    (draft.avatarUrl === undefined || validAvatar(draft.avatarUrl)) &&
    (draft.contactDetails === undefined ||
      contactDraftSchema.safeParse(draft.contactDetails).success) &&
    privateTextFields.every(
      (key) => typeof draft[key] === "string" && draft[key].length <= 2048,
    ) &&
    profileSteps.includes(draft.step) &&
    (draft.pausedAtStep === undefined ||
      profileSteps.includes(draft.pausedAtStep)) &&
    ["th", "en", "zh"].includes(draft.preferredLanguage) &&
    ["unspecified", "male", "female", "self"].includes(draft.gender) &&
    [
      "owner",
      "executive",
      "government",
      "military",
      "police",
      "professional",
      "other",
    ].includes(draft.career) &&
    ["members_only", "hidden"].includes(draft.visibility) &&
    typeof draft.updatedAt === "string" &&
    Number.isFinite(Date.parse(draft.updatedAt)) &&
    validDate
  );
}

export function createAccessMockMiddleware() {
  const sessions = new Map();
  const accounts = new Map();
  const students = new Map();
  const cohortCounts = new Map();

  // The preview has no registrar. Seed earlier enrolments, then issue numbers
  // synchronously at first successful onboarding, never on sign-in or card view.
  function registerStudent(id, cohortLabel, account) {
    if (students.has(id)) return;
    const sequence = (cohortCounts.get(cohortLabel) ?? 0) + 1;
    cohortCounts.set(cohortLabel, sequence);
    students.set(id, {
      studentId: `${cohortLabel}-${String(sequence).padStart(4, "0")}`,
      account,
    });
  }
  for (const { id, cohortLabel } of socialDirectory)
    registerStudent(id, cohortLabel);

  function getStudentId(viewerId, targetId = viewerId) {
    const student = students.get(targetId);
    if (!student || !students.has(viewerId)) return;
    // Use the current profile so switching to hidden revokes sharing immediately.
    if (
      viewerId !== targetId &&
      student.account &&
      student.account.profile?.visibility !== "members_only"
    )
      return;
    return student.studentId;
  }

  function currentSession(request, now = Date.now()) {
    const key = sessionKey(request);
    const session = sessions.get(key);
    if (session && session.expiresAt <= now) {
      sessions.delete(key);
      return undefined;
    }
    return session;
  }

  function resolveMembership(request) {
    const session = currentSession(request);
    if (!session?.status) return null;
    const account = accounts.get(session.contact);
    return {
      status: session.status,
      memberId: account?.id,
      registeredName: account
        ? memberProfile(account).registeredName
        : undefined,
      displayName: account?.profile?.displayName,
      cohortLabel: "01",
      role: session.contact === "care@demo.test" ? "care" : "member",
      profile: account?.profile,
      avatarUrl: account?.profile?.avatarUrl ?? "",
    };
  }

  function saveMemberProfile(request, patch) {
    const session = currentSession(request);
    if (session?.status !== "approved") return null;
    const account = accounts.get(session.contact);
    if (!account) return null;

    const fields = [
      "cover",
      "coverPosition",
      "contactDetails",
      "career",
      "gender",
      "genderSelfText",
      "locationAudience",
      "bioAudience",
      "socialAudience",
      "socialLinks",
      "interestsTopics",
      "networkingGoals",
      "avatarUrl",
      "displayName",
      "location",
      "organization",
      "position",
      "industry",
      "profileBio",
      "birthDate",
      "visibility",
      "preferredLanguage",
    ];
    const allowed = Object.fromEntries(
      fields
        .filter((key) => Object.hasOwn(patch, key))
        .map((key) => [key, patch[key]]),
    );
    account.profile = { ...account.profile, ...allowed };
    return account.profile;
  }

  async function handle(request, response, next) {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    if (
      pathname !== `${apiPath}/session` &&
      !pathname.startsWith(`${apiPath}/auth/`) &&
      !pathname.startsWith(`${apiPath}/onboarding/`)
    )
      return next();

    const now = Date.now();
    const key = sessionKey(request);
    const session = currentSession(request, now);
    const route = `${request.method} ${pathname.slice(apiPath.length)}`;

    if (route === "DELETE /session") {
      sessions.delete(key);
      cookie(response, "", 0);
      response.writeHead(204).end();
      return;
    }

    if (route === "POST /auth/otp/request") {
      const { contact } = await readBody(request);
      if (
        typeof contact !== "string" ||
        !contact.trim() ||
        contact.length > 254
      ) {
        return problem(response, 422, "invalid_contact");
      }
      const normalized = contact.trim().toLowerCase();
      const contactMasked = publicContact(normalized);
      const accessKey = randomUUID();
      sessions.delete(key);
      sessions.set(accessKey, {
        contact: normalized,
        contactMasked,
        expiresAt: now + 5 * 60 * 1000,
      });
      cookie(response, accessKey);
      return json(response, 200, {
        contact: normalized,
        contactMasked,
        resendCooldownSeconds: 30,
      });
    }

    if (route === "POST /auth/otp/verify") {
      const { contact, code } = await readBody(request);
      if (
        !session ||
        session.status ||
        contact !== session.contact ||
        code !== "123456"
      ) {
        return json(response, 200, { ok: false, reason: "invalid_otp" });
      }
      const accessKey = randomUUID();
      sessions.delete(key);
      session.status = accountStatus(contact);
      session.expiresAt = now + oneHour;
      sessions.set(accessKey, session);
      cookie(response, accessKey);
      if (!accounts.has(contact)) accounts.set(contact, { id: randomUUID() });
      return json(response, 200, {
        ok: true,
        ...accessDetails(session, accounts.get(contact)),
      });
    }

    if (!session?.status) return problem(response, 401, "session_required");
    const account = accounts.get(session.contact);

    if (route === "GET /session") {
      return json(response, 200, {
        contact: session.contact,
        contactMasked: session.contactMasked,
        ...accessDetails(session, account),
      });
    }

    if (route === "GET /auth/access-status") {
      return json(response, 200, accessDetails(session, account));
    }

    if (accessStatuses.includes(session.status)) {
      return problem(response, 403, "membership_required");
    }

    if (
      route === "GET /onboarding/guide" ||
      route === "POST /onboarding/guide"
    ) {
      const entries = (account.guide ??= new Map());
      if (request.method === "GET")
        return json(response, 200, { rows: [...entries.values()] });
      const { topic, step, state } = (await readBody(request, 512)) ?? {};
      if (
        typeof topic !== "string" ||
        !/^(start|page|practice|lesson)-[a-z0-9_-]{1,60}$/.test(topic) ||
        !Number.isInteger(step) ||
        step < 0 ||
        step > 50 ||
        !["active", "skipped", "stuck", "done"].includes(state)
      )
        return problem(response, 422, "invalid_guide_step");
      entries.set(topic, {
        topic,
        step,
        state,
        completed: state === "done" || !!entries.get(topic)?.completed,
      });
      return json(response, 200, { ok: true });
    }
    if (route === "GET /onboarding/draft") {
      return json(response, 200, account.draft ?? null);
    }

    if (
      route === "PUT /onboarding/draft" ||
      route === "POST /onboarding/complete"
    ) {
      const draft = await readBody(request, 128 * 1024);
      if (!validDraft(draft)) return problem(response, 422, "invalid_draft");

      if (route === "PUT /onboarding/draft") {
        if (
          !account.completedAt &&
          (!account.draft || draft.updatedAt >= account.draft.updatedAt)
        ) {
          account.draft = draft;
        }
        return response.writeHead(204).end();
      }

      if (draft.contactDetails !== undefined) {
        const result = contactDetailsSchema.safeParse(draft.contactDetails);
        if (!result.success)
          return problem(response, 422, "invalid_contact_details");
        draft.contactDetails = result.data;
      }
      if (!draft.displayName.trim())
        return problem(response, 422, "display_name_required");
      if (
        !account.completedAt &&
        !account.failedOnce &&
        session.contact.includes("savefail")
      ) {
        account.failedOnce = true;
        return json(response, 200, { ok: false, reason: "save_failed" });
      }
      if (!account.completedAt) {
        account.completedAt = new Date().toISOString();
        account.profile = {
          ...draft,
          socialAudience: "members_only",
          socialLinks: [],
          cover: "bridge",
          coverPosition: 50,
          bioAudience: "members_only",
          locationAudience: "members_only",
        };
        account.draft = undefined;
        if (session.contact !== "care@demo.test")
          registerStudent(
            account.id,
            memberProfile(account).cohortLabel,
            account,
          );
      }
      return json(response, 200, {
        ok: true,
        completedAt: account.completedAt,
      });
    }

    return problem(response, 404, "unknown_access_endpoint");
  }

  function middleware(request, response, next) {
    void handle(request, response, next).catch(() => {
      if (!response.headersSent) problem(response, 400, "invalid_request");
      else response.end();
    });
  }

  function listApprovedMembers() {
    return [...accounts.entries()]
      .filter(
        ([contact]) =>
          contact !== "care@demo.test" && accountStatus(contact) === "approved",
      )
      .map(([, account]) => ({
        id: account.id,
        avatarUrl:
          account.profile?.visibility === "members_only"
            ? account.profile.avatarUrl || undefined
            : undefined,
        displayName:
          account.profile?.displayName?.trim() ||
          `Member ${account.id.slice(0, 6)}`,
      }));
  }

  function listMemberProfiles(request) {
    const requester = resolveMembership(request);
    if (requester?.status !== "approved") return [];
    return [...accounts.entries()]
      .filter(
        ([contact, account]) =>
          accountStatus(contact) === "approved" &&
          contact !== "care@demo.test" &&
          account.id !== requester.memberId &&
          account.profile?.visibility === "members_only",
      )
      .map(([, account]) => ({
        id: account.id,
        displayName: account.profile.displayName || "Member",
        groupIds: ["group-a"],
        avatarUrl: account.profile.avatarUrl ?? "",
        cohortLabel: "01",
        memberNumber: `CUW-01-${account.id.slice(0, 8).toUpperCase()}`,
        location: account.profile.location ?? "",
        profileBio: account.profile.profileBio ?? "",
        industry: account.profile.industry ?? "",
        career: account.profile.career ?? "",
        bioAudience: account.profile.bioAudience ?? "hidden",
        cover: account.profile.cover,
        coverPosition: account.profile.coverPosition,
        socialLinks: account.profile.socialLinks,
        socialAudience: account.profile.socialAudience ?? "friends",
        locationAudience: account.profile.locationAudience ?? "hidden",
        organization: account.profile.organization || "",
        position: account.profile.position || "",
      }));
  }

  return {
    middleware,
    resolveMembership,
    getStudentId,
    listApprovedMembers,
    listMemberProfiles,
    saveMemberProfile,
  };
}
