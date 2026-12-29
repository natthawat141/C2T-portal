import { randomUUID } from "node:crypto";
import {
  UnauthorizedException,
  ServiceUnavailableException,
  HttpException,
} from "@nestjs/common";

// No external account creation or delivery. Only the test process can see the synthetic
// outbox. A fresh provider instance can represent an independent issuer.
export class FakeIdentityProvider {
  outbox = [];
  accounts = new Map();
  closed = 0;
  constructor(issuer) {
    this.issuer = issuer;
  }
  async send(contact, invitationSignup = false) {
    if (this.error === "rate") throw new HttpException("Please wait", 429);
    if (invitationSignup && !this.accounts.has(contact))
      this.accounts.set(contact, randomUUID());
    if (!this.accounts.has(contact)) throw new UnauthorizedException();
    this.outbox.push({ to: contact, code: "145723" });
  }
  proof(contact, assurance = 1) {
    return {
      state: "test-provider-session:" + contact,
      identity: {
        issuer: this.error === "issuer" ? "https://other.invalid" : this.issuer,
        subject:
          this.error === "subject" ? "unmapped" : this.accounts.get(contact),
        assurance,
        expiresAt: new Date(
          Date.now() + (this.error === "expired" ? -5000 : 1800000),
        ),
        ...(contact.includes("@") ? { email: contact } : { phone: contact }),
      },
    };
  }
  async verify(contact, code) {
    if (this.error === "timeout") throw new ServiceUnavailableException();
    if (!this.outbox.find((x) => x.to === contact && x.code === code))
      throw new UnauthorizedException();
    return this.proof(contact);
  }
  async beginMfa(proof, allowed) {
    if (this.enroll && !allowed) throw new UnauthorizedException();
    return {
      state: proof.state,
      ...(this.enroll
        ? {
            enrollment: {
              qrCode: "data:image/svg+xml;base64,PHN2Zy8+",
              secret: "demo",
            },
          }
        : {}),
    };
  }
  async finishMfa(state, code) {
    if (code !== "791542") throw new UnauthorizedException();
    return this.proof(state.split(":")[1], this.error === "aal1" ? 1 : 2);
  }
  async close() {
    this.closed++;
  }
  async cancel() {
    this.closed++;
  }
  async beginOAuth(provider, redirectTo) {
    this.lastRedirect = new URL(redirectTo);
    return { url: "https://provider.invalid/" + provider, state: "test-oauth" };
  }
  async finishOAuth(state, code) {
    if (state !== "test-oauth" || code !== "approved")
      throw new UnauthorizedException();
    return this.proof(this.social);
  }
  async beginPasskey() {
    return { state: "test-assert", options: { challenge: "demo" } };
  }
  async finishPasskey(state, credential) {
    if (state !== "test-assert" || credential.id !== "approved")
      throw new UnauthorizedException();
    return this.proof(this.social);
  }
  async beginPasskeyRegistration(proof) {
    return { state: proof.state, options: { challenge: "demo" } };
  }
  async finishPasskeyRegistration(state, credential) {
    if (!state || credential.id !== "approved")
      throw new UnauthorizedException();
    this.closed++;
  }
}
