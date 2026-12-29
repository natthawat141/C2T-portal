import {
  HttpException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  AuthClient,
  type AuthMFAVerifyResponseData,
} from "@supabase/supabase-js";
import { z } from "zod";
import type {
  IdentityProvider,
  PasskeyChallenge,
  Proof,
  VerifiedIdentity,
} from "./identity-provider.js";

// Only the server reads these from authenticated, encrypted challenge state.
// Do not store the entire Supabase session (it can include third-party tokens).
const id = z.string().min(1);
const sessionState = z.object({
  issuer: id,
  subject: id,
  expires: z.number(),
  access_token: id,
  refresh_token: id,
});
const totpState = sessionState.extend({ factorId: id });
const registrationState = sessionState.extend({ challengeId: id });
const oauthState = z.object({
  issuer: id,
  provider: z.enum(["apple", "google"]),
  flowId: id,
  storage: z.array(z.tuple([id, z.string()])),
});
const assertionState = z.object({ issuer: id, challengeId: id });
const publicKeyCredential = z.object({
  id,
  rawId: id,
  type: z.literal("public-key"),
  clientExtensionResults: z.record(z.string(), z.unknown()).default({}),
  authenticatorAttachment: z.enum(["platform", "cross-platform"]).optional(),
});
const registration = publicKeyCredential.extend({
  response: z.looseObject({ clientDataJSON: id, attestationObject: id }),
});
const assertion = publicKeyCredential.extend({
  response: z.looseObject({
    clientDataJSON: id,
    authenticatorData: id,
    signature: id,
  }),
});

function requireAuth(condition: unknown): asserts condition {
  if (!condition) throw new UnauthorizedException();
}

// SDK errors can include response bodies, URLs and identities. Never return
// or log them. Keep only the statuses consumers can act on.
async function run<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpException) throw err;
    const status =
      err && typeof err === "object" && "status" in err ? err.status : null;
    if (status === 429) throw new HttpException("Please wait", 429);
    if (
      err instanceof z.ZodError ||
      (typeof status === "number" && status >= 400 && status < 500)
    )
      throw new UnauthorizedException();
    throw new ServiceUnavailableException();
  }
}
function checked<T extends { data: unknown; error: unknown }>(
  result: T,
): NonNullable<T["data"]> {
  if (result.error) throw result.error;
  requireAuth(result.data != null);
  return result.data;
}
function readState<T extends z.ZodType>(raw: string, schema: T): z.output<T> {
  try {
    return schema.parse(JSON.parse(raw));
  } catch {
    throw new UnauthorizedException();
  }
}
function international(phone: string | undefined) {
  return phone ? "+" + phone.replace(/^\+/, "") : undefined;
}

export class SupabaseProvider implements IdentityProvider {
  readonly issuer: string;
  constructor(
    url: string,
    private readonly publishableKey: string,
    private readonly transport: typeof fetch = fetch,
  ) {
    this.issuer = new URL("/auth/v1", url).href;
  }

  private client(pkce?: Map<string, string>) {
    // The SDK needs a storage adapter to carry its PKCE verifier across
    // requests. This map belongs to just one flow, never shared between users.
    return new AuthClient({
      url: this.issuer,
      storageKey: "c2t-" + this.issuer,
      headers: { apikey: this.publishableKey },
      persistSession: !!pkce,
      ...(pkce
        ? {
            flowType: "pkce",
            storage: {
              getItem: (key: string) => pkce.get(key) ?? null,
              setItem: (key: string, value: string) => {
                pkce.set(key, value);
              },
              removeItem: (key: string) => {
                pkce.delete(key);
              },
            },
          }
        : {}),
      detectSessionInUrl: false,
      autoRefreshToken: false,
      skipAutoInitialize: true,
      fetch: (input, init) => {
        // setSession and MFA methods may otherwise refresh a nearly expired
        // token. A login exchange must not silently renew a credential.
        const url = new URL(String(input));
        if (
          !url.href.startsWith(this.issuer + "/") ||
          url.searchParams.get("grant_type") === "refresh_token"
        )
          throw new UnauthorizedException();
        return this.transport(input, {
          ...init,
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        });
      },
    });
  }

  async send(contact: string, invitationSignup = false) {
    return run(async () => {
      const options = {
        shouldCreateUser: invitationSignup && contact.includes("@"),
      };
      const { error } = await this.client().signInWithOtp(
        contact.includes("@")
          ? { email: contact, options }
          : { phone: contact, options: { ...options, channel: "sms" } },
      );
      if (error) throw error;
    });
  }

  async verify(contact: string, code: string) {
    return run(async () => {
      const client = this.client();
      const { session } = checked(
        await client.verifyOtp(
          contact.includes("@")
            ? { email: contact, token: code, type: "email" }
            : { phone: contact, token: code, type: "sms" },
        ),
      );
      return this.proof(client, session, { contact });
    });
  }

  private async proof(
    client: InstanceType<typeof AuthClient>,
    session: AuthMFAVerifyResponseData | null,
    expected: {
      contact?: string;
      totpSubject?: string;
      provider?: "google" | "apple";
    } = {},
  ): Promise<Proof> {
    requireAuth(session?.access_token);
    try {
      const { claims, header } = checked(
        await client.getClaims(session.access_token),
      );
      const { user } = session;
      const now = Date.now() / 1000;
      requireAuth(
        ["RS256", "ES256", "HS256"].includes(header.alg) &&
          claims.iss === this.issuer &&
          (claims.aud === "authenticated" ||
            (Array.isArray(claims.aud) &&
              claims.aud.includes("authenticated"))) &&
          typeof claims.sub === "string" &&
          claims.sub.length > 0 &&
          claims.sub === user?.id &&
          !claims.is_anonymous &&
          !user.is_anonymous &&
          Number.isSafeInteger(claims.exp) &&
          claims.exp > now &&
          (claims.nbf === undefined || claims.nbf <= now) &&
          (claims.aal === "aal1" || claims.aal === "aal2") &&
          session.refresh_token,
      );
      const identity: VerifiedIdentity = {
        issuer: this.issuer,
        subject: claims.sub,
        expiresAt: new Date(claims.exp * 1000),
        assurance: claims.aal === "aal2" ? 2 : 1,
      };
      if (
        user.email_confirmed_at &&
        user.email &&
        claims.email?.toLowerCase() === user.email.toLowerCase()
      )
        identity.email = user.email.toLowerCase();
      if (
        user.phone_confirmed_at &&
        user.phone &&
        international(claims.phone) === international(user.phone)
      )
        identity.phone = international(user.phone);
      if (expected.contact)
        requireAuth(
          expected.contact === identity.email ||
            expected.contact === identity.phone,
        );
      if (expected.provider)
        requireAuth(
          user.identities?.some((i) => i.provider === expected.provider),
        );
      if (expected.totpSubject)
        requireAuth(
          identity.subject === expected.totpSubject &&
            identity.assurance === 2 &&
            claims.amr?.some((entry) =>
              ["mfa/totp", "totp"].includes(
                typeof entry === "string" ? entry : entry.method,
              ),
            ),
        );
      return {
        identity,
        state: JSON.stringify({
          issuer: this.issuer,
          subject: identity.subject,
          expires: claims.exp,
          access_token: session.access_token,
          refresh_token: session.refresh_token,
        }),
      };
    } catch (error) {
      await this.release(session.access_token);
      throw error;
    }
  }

  private async restore(state: z.infer<typeof sessionState>) {
    requireAuth(
      state.issuer === this.issuer && state.expires * 1000 > Date.now(),
    );
    const client = this.client();
    const { user } = checked(
      await client.setSession({
        access_token: state.access_token,
        refresh_token: state.refresh_token,
      }),
    );
    requireAuth(user?.id === state.subject);
    return { client, user };
  }

  async beginMfa(proof: Proof, allowEnroll: boolean) {
    return run(async () => {
      const session = readState(proof.state, sessionState);
      requireAuth(session.subject === proof.identity.subject);
      const { client, user } = await this.restore(session);
      const enrolled = user.factors?.find(
        (f) => f.factor_type === "totp" && f.status === "verified",
      );
      if (enrolled)
        return { state: JSON.stringify({ ...session, factorId: enrolled.id }) };
      requireAuth(allowEnroll);
      const factor = checked(
        await client.mfa.enroll({ factorType: "totp", issuer: "C2T" }),
      );
      const svg = factor.totp.qr_code.replace(
        /^data:image\/svg\+xml;utf-8,/,
        "",
      );
      requireAuth(
        factor.type === "totp" && factor.totp.secret && svg.includes("<svg"),
      );
      return {
        state: JSON.stringify({ ...session, factorId: factor.id }),
        enrollment: {
          qrCode:
            "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64"),
          secret: factor.totp.secret,
        },
      };
    });
  }

  async finishMfa(state: string, code: string) {
    return run(async () => {
      const pending = readState(state, totpState);
      const { client } = await this.restore(pending);
      const session = checked(
        await client.mfa.challengeAndVerify({
          factorId: pending.factorId,
          code,
        }),
      );
      return this.proof(client, session, { totpSubject: pending.subject });
    });
  }

  async beginOAuth(provider: "google" | "apple", redirectTo: string) {
    return run(async () => {
      const storage = new Map<string, string>();
      const { url, flowId } = checked(
        await this.client(storage).signInWithOAuth({
          provider,
          options: { skipBrowserRedirect: true, redirectTo },
        }),
      );
      requireAuth(
        flowId &&
          url &&
          new URL(url).searchParams.get("code_challenge_method") === "s256",
      );
      return {
        url,
        state: JSON.stringify({
          issuer: this.issuer,
          provider,
          flowId,
          storage: [...storage],
        }),
      };
    });
  }

  async finishOAuth(state: string, code: string) {
    return run(async () => {
      const pending = readState(state, oauthState);
      requireAuth(pending.issuer === this.issuer);
      const client = this.client(new Map(pending.storage));
      const { session } = checked(
        await client.exchangeCodeForSession(code, { flowId: pending.flowId }),
      );
      return this.proof(client, session, { provider: pending.provider });
    });
  }

  async beginPasskey(): Promise<PasskeyChallenge> {
    return run(async () => {
      const challenge = checked(
        await this.client().passkey.startAuthentication(),
      );
      return {
        options: { ...challenge.options },
        state: JSON.stringify({
          issuer: this.issuer,
          challengeId: challenge.challenge_id,
        }),
      };
    });
  }

  async finishPasskey(state: string, credential: unknown) {
    return run(async () => {
      const pending = readState(state, assertionState);
      requireAuth(pending.issuer === this.issuer);
      const client = this.client();
      const { session } = checked(
        await client.passkey.verifyAuthentication({
          challengeId: pending.challengeId,
          credential: assertion.parse(credential),
        }),
      );
      return this.proof(client, session);
    });
  }

  async beginPasskeyRegistration(proof: Proof): Promise<PasskeyChallenge> {
    return run(async () => {
      const session = readState(proof.state, sessionState);
      requireAuth(session.subject === proof.identity.subject);
      const { client } = await this.restore(session);
      const challenge = checked(await client.passkey.startRegistration());
      return {
        options: { ...challenge.options },
        state: JSON.stringify({
          ...session,
          challengeId: challenge.challenge_id,
        }),
      };
    });
  }

  async finishPasskeyRegistration(state: string, credential: unknown) {
    return run(async () => {
      const pending = readState(state, registrationState);
      const { client } = await this.restore(pending);
      checked(
        await client.passkey.verifyRegistration({
          challengeId: pending.challengeId,
          credential: registration.parse(credential),
        }),
      );
      await this.release(pending.access_token);
    });
  }

  private async release(access: string) {
    // The SDK's explicit-JWT operation uses the user's token + publishable
    // key. It never requires a service key or logs out other devices.
    const { error } = await this.client().admin.signOut(access, "local");
    if (
      error &&
      error.status !== 401 &&
      error.status !== 403 &&
      error.status !== 404
    )
      throw new ServiceUnavailableException();
  }

  async cancel(state: string) {
    return run(async () => {
      const session = readState(state, sessionState);
      requireAuth(session.issuer === this.issuer);
      await this.release(session.access_token);
    });
  }
  async close(proof: Proof) {
    return this.cancel(proof.state);
  }
}
