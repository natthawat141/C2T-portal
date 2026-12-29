import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import {
  HttpException,
  UnauthorizedException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { SupabaseProvider } from "../src/access/supabase-provider.js";

// Exercise the official SDK and its JWKS verification. No Supabase project,
// inbox, real credentials, database or external network are involved.
const project = "https://example.invalid";
const issuer = project + "/auth/v1";
const email = "approved@example.test";
const phone = "+66812345678";
const subject = "example-user";
const user = {
  id: subject,
  email,
  phone: phone.slice(1),
  email_confirmed_at: "2026-01-01T00:00:00Z",
  phone_confirmed_at: "2026-01-01T00:00:00Z",
  user_metadata: { role: "root", memberId: "forged" },
  identities: [{ provider: "google" }, { provider: "apple" }],
};
const { privateKey, publicKey } = generateKeyPairSync("ec", {
  namedCurve: "P-256",
});
const jwk = {
  ...publicKey.export({ format: "jwk" }),
  kid: "temporary",
  alg: "ES256",
  use: "sig",
};
function fixture(
  claims: Record<string, unknown> = {},
  invalidSignature = false,
) {
  const now = Math.floor(Date.now() / 1000);
  const encoded = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const payload = encoded({
    iss: issuer,
    aud: "authenticated",
    sub: subject,
    exp: now + 3600,
    iat: now,
    session_id: "mock",
    email,
    phone: user.phone,
    aal: "aal1",
    amr: [{ method: "otp", timestamp: now }],
    ...claims,
  });
  const jwt =
    encoded({ alg: "ES256", kid: jwk.kid, typ: "JWT" }) + "." + payload;
  const signature = sign("sha256", Buffer.from(jwt), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  });
  if (invalidSignature) signature[0] = 0xff ^ signature[0]!;
  return {
    access_token: jwt + "." + signature.toString("base64url"),
    refresh_token: "fake",
    token_type: "bearer",
    expires_in: 3600,
    user,
  };
}

type RequestRecord = {
  path: string;
  body: Record<string, unknown>;
  authorized: boolean;
};
function setup(respond: (request: RequestRecord) => Response) {
  const requests: RequestRecord[] = [];
  const provider = new SupabaseProvider(
    project,
    "synthetic",
    async (input, init) => {
      const url = String(input);
      assert.ok(url.startsWith(issuer + "/"));
      const path = url.slice(issuer.length);
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("apikey"), "synthetic");
      assert.equal(init?.redirect, "error");
      assert.ok(init?.signal);
      const request = {
        path,
        body: init?.body ? JSON.parse(String(init.body)) : {},
        authorized: headers.has("authorization"),
      };
      requests.push(request);
      if (path === "/.well-known/jwks.json")
        return Response.json({ keys: [jwk] });
      if (path === "/logout?scope=local")
        return new Response(null, { status: 204 });
      return respond(request);
    },
  );
  return { provider, requests };
}
test("Only a separately approved email invitation may create an account", async () => {
  const { provider, requests } = setup(() => Response.json({}));
  await provider.send(email, true);
  assert.equal(requests.at(-1)?.body.create_user, true);
  await provider.send(phone, true);
  assert.equal(requests.at(-1)?.body.create_user, false);
});
test("Ordinary email/SMS OTP never signs up and exposes only verified contacts", async () => {
  const { provider, requests } = setup(({ path }) =>
    Response.json(path === "/otp" ? {} : fixture()),
  );
  for (const contact of [email, phone]) {
    await provider.send(contact);
    const sent = requests.at(-1)!;
    assert.equal(sent.path, "/otp");
    assert.equal(sent.body.create_user, false);
    assert.equal(sent.body[contact === email ? "email" : "phone"], contact);
    const proof = await provider.verify(contact, "234567");
    const verify = requests.find(
      (r) =>
        r.path === "/verify" &&
        r.body.type === (contact === email ? "email" : "sms"),
    );
    assert.ok(verify);
    assert.deepEqual(proof.identity, {
      subject,
      issuer,
      assurance: 1,
      email,
      phone,
      expiresAt: proof.identity.expiresAt,
    });
    await provider.close(proof);
    assert.equal(requests.at(-1)?.path, "/logout?scope=local");
    assert.equal(requests.at(-1)?.authorized, true);
  }
});

test("Reject wrong project, audience, subject, signature, expiry, unconfirmed contact, anonymous or malformed assurance", async () => {
  for (const f of [
    fixture({ iss: "https://other.invalid/auth/v1" }),
    fixture({ aud: "invalid" }),
    fixture({ sub: "other" }),
    fixture({}, true),
    fixture({ exp: 10 }),
    fixture({ is_anonymous: true }),
    fixture({ aal: "unexpected" }),
    fixture({ email: "other@example.test" }),
    { ...fixture(), user: { ...user, email_confirmed_at: null } },
  ]) {
    const { provider, requests } = setup(() => Response.json(f));
    await assert.rejects(
      provider.verify(email, "234567"),
      UnauthorizedException,
    );
    assert.ok(requests.some((r) => r.path === "/logout?scope=local"));
  }
});

test("Provider failure never exposes SDK response details or silently signs in", async () => {
  for (const status of [400, 429, 503, 0]) {
    const { provider } = setup(() => {
      if (status === 0) throw Error("mock timeout");
      return Response.json({ message: email }, { status });
    });
    await assert.rejects(
      provider.verify(email, "234567"),
      (err: unknown) =>
        err instanceof HttpException &&
        err.getStatus() === (status === 400 ? 401 : status || 503) &&
        !err.message.includes(email),
    );
  }
  const { provider } = setup(() => {
    throw Error("mock timeout");
  });
  await assert.rejects(provider.send(email), ServiceUnavailableException);
});

test("Staff enrollment needs explicit permission; only a same-subject TOTP AAL2 proof succeeds", async () => {
  let verified = false;
  let mfa = fixture({ aal: "aal2", amr: [{ method: "mfa/totp" }] });
  const { provider, requests } = setup(({ path }) => {
    switch (path) {
      case "/verify":
        return Response.json(fixture());
      case "/user":
        return Response.json({
          ...user,
          factors: verified
            ? [{ id: "factor", factor_type: "totp", status: "verified" }]
            : [],
        });
      case "/factors":
        return Response.json({
          id: "factor",
          type: "totp",
          totp: { qr_code: "<svg></svg>", secret: "test-only" },
        });
      case "/factors/factor/challenge":
        return Response.json({ id: "challenge", type: "totp" });
      case "/factors/factor/verify":
        return Response.json(mfa);
      default:
        throw Error("unexpected test request");
    }
  });
  const proof = await provider.verify(email, "234567");
  await assert.rejects(provider.beginMfa(proof, false), UnauthorizedException);
  assert.equal(
    requests.some((r) => r.path === "/factors"),
    false,
  );
  const pending = await provider.beginMfa(proof, true);
  assert.ok(
    pending.enrollment?.qrCode.startsWith("data:image/svg+xml;base64,"),
  );
  assert.equal(pending.enrollment?.secret, "test-only");
  const final = await provider.finishMfa(pending.state, "234567");
  assert.equal(final.identity.assurance, 2);
  assert.equal(final.identity.subject, subject);
  assert.equal(
    requests
      .filter((r) => r.path.startsWith("/factors"))
      .every((r) => r.authorized),
    true,
  );
  await provider.close(final);
  verified = true;
  const second = await provider.beginMfa(
    await provider.verify(email, "234567"),
    false,
  );
  assert.equal(second.enrollment, undefined);
  for (const invalid of [
    fixture(),
    fixture({ aal: "aal2", amr: ["mfa/phone"] }),
    fixture({ sub: "other", aal: "aal2", amr: ["totp"] }),
  ]) {
    mfa = invalid;
    await assert.rejects(
      provider.finishMfa(second.state, "234567"),
      UnauthorizedException,
    );
  }
  await provider.cancel(second.state);
  assert.equal(requests.at(-1)?.path, "/logout?scope=local");
});

test("Parallel Google and Apple callbacks carry independent PKCE challenges", async () => {
  const { provider, requests } = setup(() =>
    Response.json(fixture({ amr: ["oauth"] })),
  );
  const callback = "https://portal.invalid/callback";
  const google = await provider.beginOAuth("google", callback);
  const apple = await provider.beginOAuth("apple", callback);
  assert.notEqual(google.state, apple.state);
  for (const item of [apple, google]) {
    const params = new URL(item.url).searchParams;
    assert.equal(params.get("redirect_to"), callback);
    assert.equal(params.get("code_challenge_method"), "s256");
    const proof = await provider.finishOAuth(item.state, "mock-code");
    const exchange = requests
      .filter((r) => r.path === "/token?grant_type=pkce")
      .at(-1)!;
    assert.equal(exchange.body.auth_code, "mock-code");
    assert.equal(
      createHash("sha256")
        .update(String(exchange.body.code_verifier))
        .digest("base64url"),
      params.get("code_challenge"),
    );
    assert.equal(proof.identity.subject, subject);
    await provider.close(proof);
  }
});

test("Passkey registration requires a session; only issuer-provided challenge IDs reach verification", async () => {
  const { provider, requests } = setup(({ path }) => {
    if (path === "/user") return Response.json(user);
    if (path.endsWith("/options"))
      return Response.json({
        challenge_id: "original",
        options: { challenge: "public" },
      });
    if (path === "/passkeys/registration/verify")
      return Response.json({ id: "passkey" });
    return Response.json(fixture());
  });
  const first = await provider.verify(email, "234567");
  const creation = await provider.beginPasskeyRegistration(first);
  assert.deepEqual(creation.options, { challenge: "public" });
  const base = {
    id: "credential",
    rawId: "credential",
    type: "public-key",
    challenge_id: "forged",
  };
  await provider.finishPasskeyRegistration(creation.state, {
    ...base,
    response: { clientDataJSON: "client", attestationObject: "object" },
  });
  assert.equal(requests.at(-1)?.path, "/logout?scope=local");
  const login = await provider.beginPasskey();
  await assert.rejects(
    provider.finishPasskey(login.state, base),
    UnauthorizedException,
  );
  const second = await provider.finishPasskey(login.state, {
    ...base,
    response: {
      signature: "signed",
      clientDataJSON: "client",
      authenticatorData: "data",
    },
  });
  assert.equal(second.identity.subject, first.identity.subject);
  await provider.close(second);
  for (const r of requests.filter((r) => r.path.startsWith("/passkeys/"))) {
    assert.equal(r.authorized, r.path.includes("/registration/"));
    if (r.path.endsWith("/verify"))
      assert.equal(r.body.challenge_id, "original");
  }
});
