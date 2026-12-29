export const IDENTITY_PROVIDER = Symbol("portal.identity-provider");

// Only properties established by the issuer. Portal grants and enrollment
// never come from the credential, the form, or provider user metadata.
export interface VerifiedIdentity {
  issuer: string;
  subject: string;
  expiresAt: Date;
  assurance: 1 | 2;
  email?: string;
  phone?: string;
}

// State is confidential, server-only and short-lived. Persist it only inside
// an encrypted login attempt, never in a response or browser storage.
export interface Proof {
  identity: VerifiedIdentity;
  state: string;
}

export interface PasskeyChallenge {
  state: string;
  options: Record<string, unknown>;
}

// A dedicated OAuth issuer can implement this contract without inventing
// email or MFA operations. Both channels return the same verified proof.
export interface AuthorizationCodeProvider<Channel extends string> {
  readonly issuer: string;
  beginOAuth(
    provider: Channel,
    redirectTo: string,
  ): Promise<{ url: string; state: string }>;
  finishOAuth(state: string, code: string): Promise<Proof>;
  close(proof: Proof): Promise<void>;
}

export interface IdentityProvider extends Partial<
  AuthorizationCodeProvider<"google" | "apple">
> {
  readonly issuer: string;
  send(contact: string, invitationSignup?: boolean): Promise<void>;
  verify(contact: string, code: string): Promise<Proof>;
  beginMfa(
    proof: Proof,
    allowEnroll: boolean,
  ): Promise<{
    state: string;
    enrollment?: { qrCode: string; secret: string };
  }>;
  finishMfa(state: string, code: string): Promise<Proof>;
  close(proof: Proof): Promise<void>;
  cancel?(state: string): Promise<void>;
  beginPasskey?(): Promise<PasskeyChallenge>;
  finishPasskey?(state: string, credential: unknown): Promise<Proof>;
  beginPasskeyRegistration?(proof: Proof): Promise<PasskeyChallenge>;
  finishPasskeyRegistration?(state: string, credential: unknown): Promise<void>;
}
