import { parseSocialLinks, socialUrl } from "@c2t/types/social-links";
import { createServer } from "node:http";
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createCommunityMockMiddleware } from "./community.mjs";
test("Friend requests, profile visibility, private posts and blocks are isolated by viewer", async () => {
  const profiles = ["alex", "bill", "cary"].map((id) => ({
    id,
    displayName: id,
    cohortLabel: "01",
    profileBio: "private",
    location: "hidden",
    locationAudience: "hidden",
    bioAudience: "friends",
    socialAudience: "friends",
    socialLinks: [
      { platform: "instagram", url: "https://www.instagram.com/c2t_demo" },
    ],
  }));
  const resolveMembership = (req) =>
    req.headers.user
      ? {
          memberId: req.headers.user,
          status: "approved",
          registeredName: req.headers.user,
        }
      : undefined;
  const app = createCommunityMockMiddleware({
    resolveMembership,
    listMemberProfiles: () => profiles,
    listApprovedMembers: () => profiles,
  });
  const server = createServer((req, res) => app(req, res, () => res.end()));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  let count = 0;
  try {
    const api = async (user, path, method = "GET", data, status = 200) => {
      const response = await fetch(
        "http://127.0.0.1:" +
          server.address().port +
          "/api/v1/community" +
          path,
        {
          method,
          headers: {
            ...(user && { user }),
            "content-type": "application/json",
          },
          body: JSON.stringify(data),
        },
      );
      const body = await response.text();
      assert.equal(
        response.status,
        status,
        method + " " + path + " " + body.slice(0, 100),
      );
      count++;
      return body ? JSON.parse(body) : undefined;
    };
    const action = (user, target, action, status = 204) =>
      api(
        user,
        "/members/" + target + "/relationship",
        "PUT",
        { action },
        status,
      );
    await api(null, "/feed", "GET", undefined, 401);
    await api("bill", "/feed", "POST", { text: "", audience: "public" }, 422);
    assert.equal((await api("alex", "/members/bill")).profileBio, undefined);
    assert.equal((await api("alex", "/members/bill")).socialLinks, undefined);
    const own = await api(
      "bill",
      "/feed",
      "POST",
      { text: "friends only", audience: "friends" },
      201,
    );
    const path = "/feed/" + own.id;
    await api("alex", path + "/comments", "POST", { text: "bad" }, 404);
    await api("alex", path + "/like", "PUT", { liked: true }, 404);
    await api("alex", path + "/photo", "GET", undefined, 404);
    assert(!(await api("alex", "/feed")).some((post) => post.id === own.id));
    await action("bill", "alex", "request");
    await action("bill", "alex", "accept", 409);
    assert.equal((await api("alex", "/members/bill")).relationship, "incoming");
    await action("alex", "bill", "accept");
    const member = await api("alex", "/members/bill");
    assert.equal(member.profileBio, "private");
    assert.deepEqual(member.socialLinks, profiles[1].socialLinks);
    assert(
      !(await api("alex", "/members")).some((item) => "socialLinks" in item),
    );
    profiles[1].socialAudience = "hidden";
    assert.equal((await api("alex", "/members/bill")).socialLinks, undefined);
    profiles[1].socialAudience = "members_only";
    assert.deepEqual(
      (await api("cary", "/members/bill")).socialLinks,
      profiles[1].socialLinks,
    );
    assert.equal(member.location, undefined);
    assert.equal(member.bioAudience, undefined);
    assert.equal(member.recent[0].id, own.id);
    await api("alex", path, "DELETE", undefined, 403);
    await api("alex", path, "PUT", { text: "bad" }, 403);
    await api("alex", path + "/like", "PUT", { liked: true, reaction: "love" });
    await api("alex", path + "/comments", "POST", { text: "nice" });
    await api("alex", path + "/reports", "POST", { reason: "spam" }, 201);
    const edited = await api("bill", path, "PUT", {
      text: "edited",
      audience: "club",
    });
    assert.equal(edited.audience, "friends");
    assert.equal(edited.comments.length, 1);
    assert.equal(edited.likeCount, 1);
    await action("bill", "alex", "block");
    await api("alex", "/members/bill", "GET", undefined, 404);
    assert.equal((await api("bill", "/members/alex")).relationship, "blocked");
    assert.equal((await api("bill", "/members/alex")).socialLinks, undefined);
    await api("alex", path + "/comments", "POST", { text: "bad" }, 404);
    assert.equal((await api("bill", "/feed"))[0].comments.length, 0);
    await action("bill", "alex", "unblock");
    assert.equal((await api("bill", "/members/alex")).relationship, "none");
    await api("bill", path, "DELETE", undefined, 204);
    await action("bill", "narin-s", "request");
    await action("bill", "narin-s", "cancel");
    await action("bill", "lin-mei", "accept");
    assert.equal((await api("bill", "/members/lin-mei")).canMessage, true);
    assert.equal((await api("alex", "/members/lin-mei")).canMessage, false);
    assert.ok(count > 0);
  } finally {
    server.close();
  }
});

test("Social links accept handles and profile URLs, reject wrong hosts, credentials, duplicates and unsafe schemes", () => {
  assert.equal(
    socialUrl("linkedin", "alex-demo"),
    "https://www.linkedin.com/in/alex-demo",
  );
  assert.equal(
    socialUrl("instagram", "@demo_c2t"),
    "https://www.instagram.com/demo_c2t",
  );
  assert.equal(
    socialUrl("instagram", "instagram.com/demo_c2t/?igsh=tracking"),
    "https://www.instagram.com/demo_c2t/",
  );
  assert.equal(
    socialUrl("facebook", "https://m.facebook.com/profile.php?id=42&ref=share"),
    "https://www.facebook.com/profile.php?id=42",
  );
  assert.equal(
    socialUrl("other", "example.org/path"),
    "https://example.org/path",
  );
  for (const [platform, url] of [
    ["other", "javascript:alert(1)"],
    ["other", "data:text/html,text"],
    ["linkedin", "https://linkedin.com.example.org/in/abc"],
    ["instagram", "https://example.org/@user"],
    ["other", "https://user:pass@example.org/test"],
    ["facebook", "https://www.facebook.com/l.php?u=example.org"],
    ["other", "https://"],
    ["other", "/account"],
    ["unknown", "https://example.org"],
  ])
    assert.equal(parseSocialLinks([{ platform, url }]), null);
  const entry = { platform: "other", url: "example.org" };
  assert.equal(parseSocialLinks([entry, entry]), null);
  assert.equal(
    parseSocialLinks(
      [1, 2, 3, 4].map((n) => ({ ...entry, url: "example.org/" + n })),
    ),
    null,
  );
  assert.deepEqual(parseSocialLinks([]), []);
});
