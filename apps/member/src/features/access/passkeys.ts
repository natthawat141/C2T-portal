import { api } from "@c2t/api-client/office";

export function passkeysSupported() {
  return (
    window.isSecureContext &&
    typeof PublicKeyCredential !== "undefined" &&
    typeof PublicKeyCredential.parseRequestOptionsFromJSON === "function" &&
    typeof PublicKeyCredential.parseCreationOptionsFromJSON === "function" &&
    typeof PublicKeyCredential.prototype.toJSON === "function" &&
    !!navigator.credentials
  );
}

export async function signInWithPasskey() {
  const { options } = await api.requestPasskey();
  const credential = await navigator.credentials.get({
    publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options),
  });
  if (!(credential instanceof PublicKeyCredential))
    throw new Error("Cancelled");
  return api.verifyPasskey(credential.toJSON());
}

export async function registerPasskey(
  options: PublicKeyCredentialCreationOptionsJSON,
) {
  let credential: Credential | null;
  try {
    credential = await navigator.credentials.create({
      publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options),
    });
  } catch (error) {
    // Cancelling optional setup should still finish the verified OTP sign-in.
    if (!(error instanceof DOMException && error.name === "NotAllowedError"))
      throw error;
    return api.registerPasskey({ skip: true });
  }
  if (!(credential instanceof PublicKeyCredential))
    throw new Error("No credential");
  return api.registerPasskey({ credential: credential.toJSON() });
}
