// These synthetic members belong to each demo account's own relationship graph.
export const socialDirectory = [
  {
    id: "wang-li",
    groupIds: ["group-a"],
    displayName: "Wang Li",
    cohortLabel: "01",
    memberNumber: "CUW-0027",
    position: "Founder",
    organization: "East Trade Ltd.",
    career: "Entrepreneur",
    location: "Shanghai, China",
    profileBio: "I work in manufacturing and international trade.",
    chatThreadId: "direct-wang",
  },
  {
    id: "narin-s",
    displayName: "Narin S.",
    cohortLabel: "02",
    memberNumber: "CUW-0068",
    position: "Managing Partner",
    organization: "Healthcare Partners",
    career: "Healthcare",
    location: "Bangkok, Thailand",
    profileBio:
      "Interested in healthcare, technology and investment between China and Thailand.",
  },
  {
    id: "lin-mei",
    displayName: "Lin Mei",
    cohortLabel: "02",
    memberNumber: "CUW-0042",
    position: "Founder",
    organization: "Eastbay Health Ventures",
    career: "Entrepreneur",
    location: "Shanghai, China",
    profileBio: "I invest in growing healthcare businesses.",
  },
];

const networks = new WeakMap();
export function getSocialNetwork(resolveMembership) {
  if (!networks.has(resolveMembership))
    networks.set(resolveMembership, createSocialNetwork());
  return networks.get(resolveMembership);
}

function createSocialNetwork() {
  const relations = new Map();
  const key = (a, b) => JSON.stringify([a, b]);
  const fixture = (id) => socialDirectory.find((item) => item.id === id);
  const initial = { "wang-li": "friends", "lin-mei": "incoming" };
  const relationship = (a, b) =>
    relations.get(key(a, b)) ?? initial[b] ?? "none";
  const isBlocked = (a, b) =>
    relationship(a, b) === "blocked" || relationship(b, a) === "blocked";
  const isFriend = (a, b) =>
    relationship(a, b) === "friends" && !isBlocked(a, b);
  function canMessage(a, b, sameCohort = true) {
    if (a === b || isBlocked(a, b)) return false;
    if (isFriend(a, b)) return true;
    const demo = fixture(b) ?? fixture(a);
    return sameCohort && (!demo || demo.cohortLabel === "01");
  }
  function change(a, b, action, fail) {
    const current = relationship(a, b);
    const updates = {
      request: ["none", "outgoing", "incoming"],
      cancel: ["outgoing", "none", "none"],
      accept: ["incoming", "friends", "friends"],
      decline: ["incoming", "none", "none"],
      unfriend: ["friends", "none", "none"],
      block: [current, "blocked", "none"],
      unblock: ["blocked", "none", "none"],
    };
    if (typeof action !== "string" || !Object.hasOwn(updates, action))
      fail(422, "invalid_action");
    const [required, next, reverse] = updates[action];
    if (
      a === b ||
      current !== required ||
      (action !== "unblock" && isBlocked(a, b))
    )
      fail(409, "relationship_conflict");
    relations.set(key(a, b), next);
    if (!fixture(b)) relations.set(key(b, a), reverse);
  }
  function project(viewer, item, cohortLabel, detail = false) {
    const { id, displayName, avatarUrl, memberNumber, chatThreadId } = item;
    const state = relationship(viewer, id);
    if (state === "blocked")
      return { id, displayName, relationship: state, canMessage: false };
    if (viewer === id || isBlocked(viewer, id)) return null;
    const visible = (scope) =>
      scope === undefined ||
      scope === "members_only" ||
      (scope === "friends" && state === "friends");
    const canChat = canMessage(
      viewer,
      id,
      (item.cohortLabel ?? cohortLabel) === cohortLabel,
    );
    return {
      id,
      displayName,
      avatarUrl,
      memberNumber,
      cohortLabel: item.cohortLabel ?? cohortLabel,
      relationship: state,
      canMessage: canChat,
      chatThreadId: canChat ? chatThreadId : undefined,
      ...(detail && {
        cover: item.cover,
        coverPosition: item.coverPosition,
        ...(visible(item.socialAudience ?? "friends") && item.socialLinks?.length && {
          socialLinks: item.socialLinks,
        }),
      }),
      ...(visible(item.bioAudience) && {
        profileBio: item.profileBio,
        career: item.career,
        industry: item.industry,
        position: item.position,
        organization: item.organization,
      }),
      ...(visible(item.locationAudience) && { location: item.location }),
    };
  }
  return { relationship, isBlocked, isFriend, canMessage, change, project };
}
