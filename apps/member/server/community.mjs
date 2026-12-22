import { contactDetailsSchema } from "@c2t/types/contact-details";
import { parseSocialLinks } from "@c2t/types/social-links";
import { getSocialNetwork, socialDirectory as directory } from "./social.mjs";
import { feedbackInput } from "./programme-feedback.mjs";
import { validAvatar } from "./accessMock.mjs";
import { readFileSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { createProgrammeFixtures } from "./mock-fixtures.mjs";

const root = "/api/v1/community";
const day = 86_400_000;
const maximumBodyBytes = 16_384;
const approvedLanguages = new Set(["en", "th", "zh"]);
const visibilityValues = new Set(["hidden", "members_only"]);

class CommunityProblem extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function fail(status, code) {
  throw new CommunityProblem(status, code);
}

function send(response, status, value, contentType = "application/json") {
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": contentType,
  });
  response.end(JSON.stringify(value));
}

async function readObject(request, limit = maximumBodyBytes) {
  if (!request.headers["content-type"]?.startsWith("application/json")) {
    fail(415, "invalid_content_type");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= limit) chunks.push(chunk);
  }
  if (size > limit) fail(413, "body_too_large");

  let payload;
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    fail(400, "invalid_json");
  }
  if (!payload || Array.isArray(payload) || typeof payload !== "object") {
    fail(400, "invalid_json");
  }
  return payload;
}

function findRecord(records, id) {
  const record = records.find((item) => item.id === id);
  if (!record) fail(404, "resource_not_found");
  return record;
}

function allowedMethod(request, response, methods) {
  if (methods.includes(request.method)) return;
  response.setHeader("Allow", methods.join(", "));
  fail(405, "method_not_allowed");
}

function validatedText(value, maximum, required = false) {
  if (typeof value !== "string") fail(422, "invalid_text");
  const text = value.trim();
  if ((required && !text) || text.length > maximum) fail(422, "invalid_text");
  return text;
}

function validDate(value, today) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value &&
    value <= today
  );
}

const choices = {
  cover: ["bridge", "garden", "roundtable", "river"],
  gender: ["unspecified", "male", "female", "self"],
  career: [
    "other",
    "owner",
    "executive",
    "government",
    "military",
    "police",
    "professional",
  ],
  locationAudience: ["hidden", "members_only", "friends"],
  bioAudience: ["hidden", "members_only", "friends"],
  socialAudience: ["friends", "hidden", "members_only"],
};
const profileText = {
  industry: 150,
  interestsTopics: 2048,
  networkingGoals: 2048,
  genderSelfText: 120,
};
function profileExtras(input, defaults = false) {
  const patch = {};
  for (const [field, options] of Object.entries(choices)) {
    if (input[field] === undefined && !defaults) continue;
    const value = input[field] ?? options[0];
    if (!options.includes(value)) fail(422, "invalid_profile");
    patch[field] = value;
  }
  for (const [field, max] of Object.entries(profileText)) {
    if (input[field] !== undefined || defaults)
      patch[field] = defaults
        ? String(input[field] ?? "")
        : validatedText(input[field] ?? "", max);
  }
  if (input.contactDetails !== undefined) {
    const result = contactDetailsSchema.safeParse(input.contactDetails);
    if (!result.success) fail(422, "invalid_contact_details");
    patch.contactDetails = result.data;
  }
  if (defaults || input.socialLinks !== undefined) {
    const links = parseSocialLinks(input.socialLinks === undefined ? [] : input.socialLinks);
    if (!links) fail(422, "invalid_profile");
    patch.socialLinks = links;
  }
  if (defaults || input.coverPosition !== undefined) {
    const position = input.coverPosition ?? 50;
    if (!Number.isInteger(position) || position < 0 || position > 100)
      fail(422, "invalid_profile");
    patch.coverPosition = position;
  }
  return patch;
}

function getProfile(member, savedProfile) {
  const profile = savedProfile ?? member.profile ?? {};
  return {
    ...profileExtras(profile, true),
    avatarUrl: profile.avatarUrl ?? member.avatarUrl ?? "",
    registeredName: member.registeredName ?? "Alex Chen",
    displayName:
      profile.displayName?.trim() || member.registeredName || "Alex Chen",
    cohortLabel: member.cohortLabel ?? "01",
    tierLabel: "Founding Edition",
    organization: profile.organization ?? "",
    position: profile.position ?? "",
    location: profile.location ?? "",
    profileBio: profile.profileBio ?? "",
    birthDate: profile.birthDate ?? null,
    preferredLanguage: profile.preferredLanguage ?? "en",
    visibility: profile.visibility ?? "hidden",
  };
}

function validatedProfile(input, now) {
  if (
    (input.avatarUrl !== undefined && !validAvatar(input.avatarUrl)) ||
    !approvedLanguages.has(input.preferredLanguage) ||
    !visibilityValues.has(input.visibility) ||
    (input.birthDate !== null &&
      !validDate(input.birthDate, new Date(now()).toISOString().slice(0, 10)))
  ) {
    fail(422, "invalid_profile");
  }

  return {
    ...profileExtras(input),
    ...(input.avatarUrl !== undefined && { avatarUrl: input.avatarUrl }),
    displayName: validatedText(input.displayName, 100, true),
    organization: validatedText(input.organization, 150),
    position: validatedText(input.position, 150),
    location: validatedText(input.location, 150),
    profileBio: validatedText(input.profileBio, 800),
    birthDate: input.birthDate ?? undefined,
    preferredLanguage: input.preferredLanguage,
    visibility: input.visibility,
  };
}

function fixtures(now) {
  const dates = (offset, hour) => {
    const date = new Date(now + offset * day + 7 * 3_600_000);
    date.setUTCHours(hour - 7, 0, 0, 0);
    return date.toISOString();
  };
  return {
    events: [
      {
        id: "member-roundtable",
        category: "networking",
        required: false,
        title: "Founding Member Roundtable",
        description:
          "An evening discussion for cohort members on operating across the Sino–Thai corridor.",
        startsAt: dates(4, 18),
        endsAt: dates(4, 20),
        venue: "Member lounge · Bangkok",
        coverStyle: "city",
      },
      {
        id: "site-visit",
        category: "programme",
        required: true,
        agenda: [
          "09:00 Welcome",
          "09:30 Company visit",
          "11:00 Member discussion",
        ],
        title: "Business Site Visit",
        description:
          "A guided visit and conversation with local operators working across the region.",
        startsAt: dates(12, 9),
        endsAt: dates(12, 12),
        venue: "Bangkok · Meeting point shared by the programme team",
        coverStyle: "river",
      },
      {
        id: "group-dinner",
        category: "group",
        required: false,
        title: "Executive Dinner",
        description:
          "A dinner for Group A to share experiences from the programme.",
        startsAt: dates(15, 18),
        endsAt: dates(15, 20),
        venue: "Member lounge · Bangkok",
        coverStyle: "river",
      },
      {
        id: "executive-networking",
        category: "networking",
        required: false,
        title: "Executive Networking",
        description:
          "Introductions and discussion with members of the founding cohort.",
        startsAt: dates(-3, 18),
        endsAt: dates(-3, 20),
        venue: "Member lounge · Bangkok",
        coverStyle: "city",
      },
    ],
    attendance: [
      ...createProgrammeFixtures(now).sessions.map(
        ({ id, title, startsAt }) => ({
          sessionId: id,
          title,
          startsAt,
          status: id === "founding-briefing" ? "present" : "upcoming",
        }),
      ),
    ],
    initialPosts: [
      {
        id: "programme-news",
        author: "Programme Office",
        text: "A favourite moment from a past programme. Who’s up for a group selfie after our roundtable?",
        photo:
          "data:image/webp;base64," +
          readFileSync(
            new URL("./feed-activity.webp", import.meta.url),
            "base64",
          ),
        createdAt: new Date(now - 90 * 60_000).toISOString(),
        reactions: new Map([
          ["wang-li", "love"],
          ["narin-s", "like"],
          ["lin-mei", "applause"],
        ]),
        comments: [
          {
            id: "roundtable-question-sample",
            author: "Wang Li",
            authorId: "wang-li",
            text: "Count me in! I’ll bring the selfie stick.",
            createdAt: new Date(now - 50 * 60_000).toISOString(),
          },
          {
            id: "roundtable-coffee-sample",
            author: "Lin Mei",
            authorId: "lin-mei",
            text: "Let’s meet by the coffee bar. See you there!",
            createdAt: new Date(now - 20 * 60_000).toISOString(),
          },
        ],
      },
      {
        id: "cohort-introductions",
        author: "Narin S.",
        authorId: "narin-s",
        cohortLabel: "02",
        text: "Great to meet everyone. I’m interested in healthcare partnerships between China and Thailand.",
        createdAt: dates(-2, 15),
        reactions: new Map([
          ["lin-mei", "like"],
          ["wang-li", "like"],
        ]),
        comments: [],
      },
      {
        id: "wang-trade",
        author: "Wang Li",
        authorId: "wang-li",
        cohortLabel: "01",
        text: "Thank you for sharing your perspectives on doing business together.",
        createdAt: dates(-3, 14),
        reactions: new Map(),
        comments: [],
      },
    ],
  };
}

const feedReactions = new Set(["like", "love", "applause"]);

function validatedPhoto(value) {
  if (value === undefined) return;
  const prefix = "data:image/jpeg;base64,";
  if (
    typeof value !== "string" ||
    value.length > 2_000_000 ||
    !value.startsWith(prefix)
  )
    fail(422, "invalid_photo");
  const encoded = value.slice(prefix.length);
  const bytes = Buffer.from(encoded, "base64");
  if (
    bytes.length < 16 ||
    bytes.toString("base64") !== encoded ||
    bytes[0] !== 0xff ||
    bytes[1] !== 0xd8 ||
    bytes[2] !== 0xff ||
    bytes.at(-2) !== 0xff ||
    bytes.at(-1) !== 0xd9
  )
    fail(422, "invalid_photo");
  return value;
}

function responsePost(post, memberId, profiles, network) {
  const { reactions, photo, authorId, comments, ...content } = post;
  const reactionCounts = { like: 0, love: 0, applause: 0 };
  let likeCount = 0;
  for (const [actor, value] of reactions) {
    if (network.isBlocked(memberId, actor)) continue;
    reactionCounts[value]++;
    likeCount++;
  }
  const authorInfo = (id) => ({
    authorId: id === memberId || profiles.has(id) ? id : undefined,
    avatarUrl: profiles.get(id)?.avatarUrl,
  });
  return {
    ...content,
    audience: post.audience ?? "club",
    mine: authorId === memberId,
    ...authorInfo(authorId),
    hasPhoto: Boolean(photo),
    comments: comments
      .filter((item) => !network.isBlocked(memberId, item.authorId))
      .map(({ authorId, ...comment }) => ({
        ...comment,
        mine: authorId === memberId,
        ...authorInfo(authorId),
      })),
    reaction: reactions.get(memberId),
    reactionCounts,
    liked: reactions.has(memberId),
    likeCount,
  };
}

export function createCommunityMockMiddleware({
  resolveMembership,
  getStudentId,
  saveMemberProfile,
  listMemberProfiles,
  listApprovedMembers,
  now = Date.now,
}) {
  const created = now();
  const { events, attendance, initialPosts } = fixtures(created);
  const rsvps = new Map();
  const eventFeedback = new Map();
  const groupEvents = new Map();
  const posts = initialPosts;
  const network = getSocialNetwork(resolveMembership);
  const passes = new Map();
  const reports = new Map();
  function visiblePosts(viewer) {
    return posts.filter(
      (post) =>
        !network.isBlocked(viewer, post.authorId) &&
        (post.authorId === viewer ||
          post.audience !== "friends" ||
          network.isFriend(viewer, post.authorId)),
    );
  }
  function members(request, viewer, cohortLabel, groupId, detailId) {
    const shared = listMemberProfiles?.(request) ?? [];
    // A request explicitly shares only the sender's chat identity, never a private profile.
    const known = (listApprovedMembers?.() ?? [])
      .filter(
        (item) =>
          !shared.some((other) => other.id === item.id) &&
          network.relationship(viewer, item.id) !== "none",
      )
      .map(({ id, displayName }) => ({ id, displayName }));
    return [...directory, ...shared, ...known]
      .filter((item) => !groupId || item.groupIds?.includes(groupId))
      .map((item) => network.project(viewer, item, cohortLabel, detailId === item.id))
      .filter(Boolean);
  }
  async function report(request, response, viewer, kind, target) {
    allowedMethod(request, response, ["POST"]);
    const { reason } = await readObject(request);
    if (!["spam", "harassment", "privacy", "other"].includes(reason))
      fail(422, "invalid_reason");
    const id = randomUUID();
    reports.set(id, {
      viewer,
      kind,
      target,
      reason,
      createdAt: new Date(now()).toISOString(),
    });
    return send(response, 201, { id });
  }
  const fallbackProfiles = new Map();

  async function feed(request, response, rest, member, profile) {
    const [id, action] = rest;
    const viewer = member.memberId;
    const profiles = new Map(
      members(request, viewer, profile.cohortLabel).map((item) => [
        item.id,
        item,
      ]),
    );
    const present = (post) => responsePost(post, viewer, profiles, network);
    if (rest.length === 0) {
      allowedMethod(request, response, ["GET", "POST"]);
      if (request.method === "GET") {
        return send(response, 200, visiblePosts(viewer).map(present));
      }

      const input = await readObject(request, 2_016_384);
      const photo = validatedPhoto(input.photo);
      const { audience = "club" } = input;
      if (!["club", "friends"].includes(audience))
        fail(422, "invalid_audience");
      const post = {
        audience,
        cohortLabel: profile.cohortLabel,
        id: randomUUID(),
        author: profile.displayName,
        authorId: member.memberId,
        text: validatedText(input.text, 1000, !photo),
        photo,
        createdAt: new Date(now()).toISOString(),
        reactions: new Map(),
        comments: [],
      };
      posts.unshift(post);
      return send(response, 201, present(post));
    }
    const post = findRecord(visiblePosts(viewer), id);
    if (rest.length === 1) {
      allowedMethod(request, response, ["PUT", "DELETE"]);
      if (post.authorId !== viewer) fail(403, "author_required");
      if (request.method === "DELETE") {
        posts.splice(posts.indexOf(post), 1);
        return send(response, 204);
      }
      const { text } = await readObject(request);
      post.text = validatedText(text, 1000, !post.photo);
      post.editedAt = new Date(now()).toISOString();
      return send(response, 200, present(post));
    }
    if (rest.length === 2 && action === "reports") {
      if (post.authorId === viewer) fail(403, "cannot_report_self");
      return report(request, response, viewer, "post", id);
    }
    if (rest.length !== 2 || !["like", "comments", "photo"].includes(action)) {
      fail(404, "resource_not_found");
    }

    if (action === "photo") {
      allowedMethod(request, response, ["GET"]);
      if (!post.photo) fail(404, "resource_not_found");
      return send(response, 200, { photo: post.photo });
    }
    if (action === "like") {
      allowedMethod(request, response, ["PUT"]);
      const { liked, reaction = "like" } = await readObject(request);
      if (typeof liked !== "boolean" || !feedReactions.has(reaction))
        fail(422, "invalid_like");
      if (liked) post.reactions.set(member.memberId, reaction);
      else post.reactions.delete(member.memberId);
    } else {
      allowedMethod(request, response, ["POST"]);
      const input = await readObject(request);
      post.comments.push({
        id: randomUUID(),
        author: profile.displayName,
        authorId: member.memberId,
        text: validatedText(input.text, 600, true),
        createdAt: new Date(now()).toISOString(),
      });
    }
    return send(response, 200, present(post));
  }

  async function handle(request, response, path, member) {
    const [feature, ...rest] = path;
    if (!member) fail(401, "session_required");
    if (member.status !== "approved" || !member.memberId)
      fail(403, "membership_required");
    const memberId = member.memberId;
    const profile = getProfile(member, fallbackProfiles.get(memberId));

    switch (feature) {
      case "qr": {
        allowedMethod(request, response, ["POST"]);
        const { purpose, code } = await readObject(request);
        for (const [key, pass] of passes)
          if (pass.expiresAt <= now()) passes.delete(key);
        if (rest[0] === "issue" && ["student", "friend"].includes(purpose)) {
          if (purpose === "friend" && profile.visibility !== "members_only")
            return send(response, 200, { hidden: true });
          const value = "C2T:1:" + purpose + ":" + randomBytes(24).toString("base64url");
          const expiresAt = now() + 120000;
          passes.set(value, { purpose, memberId, expiresAt });
          return send(response, 200, { code: value, validForMs: 120000 });
        }
        if (rest[0] === "class") fail(409, "connected_class_required");
        const pass = passes.get(code);
        if (rest[0] !== "friend" || pass?.purpose !== "friend")
          fail(404, "invalid_qr");
        if (pass.memberId === memberId) fail(409, "own_qr");
        const target = listMemberProfiles?.(request).find(
          (item) => item.id === pass.memberId && item.cohortLabel === profile.cohortLabel,
        );
        if (!target || profile.visibility !== "members_only" || network.isBlocked(memberId, pass.memberId))
          fail(404, "invalid_qr");
        return send(response, 200, { id: target.id });
      }
      case "events": {
        // Each preview member has a primary discussion group in their cohort.
        const groupId = (member.groupIds ?? ["group-a"])[0];
        const scope = JSON.stringify([profile.cohortLabel, groupId]);
        if (!groupEvents.has(scope)) groupEvents.set(scope, []);
        const group = groupEvents.get(scope);
        const visible = [
          ...events.filter(
            (event) => event.category !== "group" || groupId === "group-a",
          ),
          ...group,
        ];
        const withRsvp = (event) => ({
          ...event,
          rsvp: rsvps.get(`${memberId}:${event.id}`) ?? null,
          feedbackSubmitted: eventFeedback.has(JSON.stringify([memberId, event.id])),
        });
        if (rest.length === 0) {
          allowedMethod(request, response, ["GET", "POST"]);
          if (request.method === "GET")
            return send(response, 200, visible.map(withRsvp));
          if (!groupId) fail(403, "group_required");
          const input = await readObject(request);
          const { startsAt, endsAt } = input;
          if (
            ![startsAt, endsAt].every(
              (value) =>
                typeof value === "string" &&
                /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
                  value,
                ) &&
                Number.isFinite(Date.parse(value)),
            ) ||
            Date.parse(startsAt) <= now() ||
            Date.parse(endsAt) <= Date.parse(startsAt)
          )
            fail(422, "invalid_event_time");
          const event = {
            id: randomUUID(),
            title: validatedText(input.title, 100, true),
            venue: validatedText(input.venue, 160, true),
            description: validatedText(input.description, 1000, true),
            startsAt,
            endsAt,
            category: "group",
            required: false,
            coverStyle: "river",
          };
          group.push(event);
          return send(response, 201, withRsvp(event));
        }
        const event = findRecord(visible, rest[0]);
        if (rest.length === 1) {
          allowedMethod(request, response, ["GET"]);
          return send(response, 200, withRsvp(event));
        }
        if (rest.length === 2 && rest[1] === "feedback") {
          if (
            event.category !== "networking" ||
            Date.parse(event.endsAt) > now()
          )
            fail(404, "resource_not_found");
          allowedMethod(request, response, ["GET", "PUT"]);
          const key = JSON.stringify([memberId, event.id]);
          if (request.method === "GET")
            return send(response, 200, eventFeedback.get(key) ?? null);
          const value = feedbackInput(await readObject(request));
          if (!value) fail(422, "invalid_feedback");
          if (
            eventFeedback.has(key) &&
            JSON.stringify(eventFeedback.get(key)) !== JSON.stringify(value)
          )
            fail(409, "already_submitted");
          eventFeedback.set(key, value);
          return send(response, 200, value);
        }
        if (rest.length !== 2 || rest[1] !== "rsvp")
          fail(404, "resource_not_found");
        allowedMethod(request, response, ["PUT"]);
        if (Date.parse(event.startsAt) <= now()) fail(409, "rsvp_closed");
        const { status } = await readObject(request);
        if (!["going", "not_going"].includes(status)) fail(422, "invalid_rsvp");
        rsvps.set(`${memberId}:${event.id}`, status);
        return send(response, 200, withRsvp(event));
      }
      case "feed":
        return feed(request, response, rest, member, profile);
      case "members": {
        const [id, action] = rest;
        const directoryForViewer = members(
          request,
          memberId,
          profile.cohortLabel,
          undefined,
          rest.length === 1 ? id : undefined,
        );
        if (rest.length === 0) {
          allowedMethod(request, response, ["GET"]);
          return send(response, 200, directoryForViewer);
        }
        const target = findRecord(directoryForViewer, id);
        if (rest.length === 1) {
          allowedMethod(request, response, ["GET"]);
          const profiles = new Map(
            directoryForViewer.map((item) => [item.id, item]),
          );
          const recent = visiblePosts(memberId)
            .filter((post) => post.authorId === id)
            .slice(0, 3)
            .map((post) => responsePost(post, memberId, profiles, network));
          const studentId = network.isFriend(memberId, id)
            ? getStudentId?.(memberId, id)
            : undefined;
          return send(response, 200, {
            ...target,
            recent,
            ...(studentId && {
              studentCard: {
                displayName: target.displayName.trim(),
                studentId,
              },
            }),
          });
        }
        if (rest.length === 2 && action === "relationship") {
          allowedMethod(request, response, ["PUT"]);
          const input = await readObject(request);
          network.change(memberId, id, input.action, fail);
          return send(response, 204);
        }
        if (rest.length === 2 && action === "reports")
          return report(request, response, memberId, "member", id);
        fail(404, "resource_not_found");
        break;
      }
      default: {
        if (rest.length !== 0) fail(404, "resource_not_found");
        if (feature === "profile") {
          allowedMethod(request, response, ["GET", "PUT"]);
          if (request.method === "GET") return send(response, 200, profile);
          const patch = validatedProfile(
            await readObject(request, 160 * 1024),
            now,
          );
          if (saveMemberProfile) {
            const saved = saveMemberProfile(request, patch);
            if (!saved) fail(401, "session_required");
            return send(response, 200, getProfile(member, saved));
          }
          fallbackProfiles.set(memberId, patch);
          return send(response, 200, getProfile(member, patch));
        }
        allowedMethod(request, response, ["GET"]);
        if (feature === "membership-card") {
          const studentId = getStudentId?.(memberId);
          if (!studentId)
            return send(response, 200, { status: "not_eligible" });
          const { displayName, cohortLabel, tierLabel } = profile;
          return send(response, 200, {
            displayName,
            cohortLabel,
            tierLabel,
            status: "active",
            position: profile.position,
            avatarUrl: profile.avatarUrl,
            studentId,
            cardAudience:
              profile.visibility === "members_only" ? "friends" : "hidden",
            cardNumber: `F${cohortLabel}-${memberId.slice(-8).toUpperCase()}`,
            membershipNumber: `CUW-${cohortLabel}-${memberId.slice(0, 8).toUpperCase()}`,
          });
        }
        if (feature === "attendance") return send(response, 200, attendance);
        if (feature === "group") {
          if (member.groupIds && !member.groupIds.includes("group-a"))
            return send(response, 200, null);
          return send(response, 200, {
            id: "group-a",
            title: "Group A",
            description: "Your discussion group for the Founding Cohort.",
            chatThreadId: "group-a",
            cohortLabel: profile.cohortLabel,
            rankingStatus: "published",
            rankingUpdatedAt: new Date(created).toISOString(),
            leaderboard: [
              { groupId: "group-a", title: "Group A", score: 95 },
              { groupId: "group-b", title: "Group B", score: 92 },
              { groupId: "group-c", title: "Group C", score: 88 },
              { groupId: "group-d", title: "Group D", score: 85 },
              { groupId: "group-e", title: "Group E", score: 81 },
              { groupId: "group-f", title: "Group F", score: 79 },
              { groupId: "group-g", title: "Group G", score: 76 },
              { groupId: "group-h", title: "Group H", score: 72 },
              { groupId: "group-i", title: "Group I", score: 68 },
              { groupId: "group-j", title: "Group J", score: 65 },
            ],
            history: [
              { reason: "attendance", delta: 3, occurredAt: new Date(created - 4 * day).toISOString() },
              { reason: "opening", delta: 92, occurredAt: new Date(created - 7 * day).toISOString() },
            ],
            members: members(request, memberId, profile.cohortLabel, "group-a").filter(
              (item) =>
                item.relationship !== "blocked" &&
                item.cohortLabel === profile.cohortLabel &&
                item.relationship !== undefined,
            ),
          });
        }
        fail(404, "resource_not_found");
      }
    }
  }

  return function communityMiddleware(request, response, next) {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    if (!pathname.startsWith(`${root}/`)) return next();

    void Promise.resolve()
      .then(() =>
        handle(
          request,
          response,
          pathname
            .slice(root.length + 1)
            .split("/")
            .map(decodeURIComponent),
          resolveMembership(request),
        ),
      )
      .catch((error) => {
        const failure =
          error instanceof CommunityProblem
            ? error
            : new CommunityProblem(
                error instanceof URIError ? 400 : 500,
                error instanceof URIError ? "invalid_path" : "internal_error",
              );
        if (response.headersSent) return response.end();
        send(
          response,
          failure.status,
          {
            type: `urn:cuw:problem:${failure.code}`,
            status: failure.status,
            title: failure.code,
            code: failure.code,
          },
          "application/problem+json",
        );
      });
  };
}
