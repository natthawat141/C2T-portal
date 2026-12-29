import { z } from "zod";
import { contactSchema } from "../validation.js";

export type LoginConfig = NonNullable<ReturnType<typeof loginConfig>>;

/** No implicit provider in production. Delivery flags are solely for the old
 * isolated local and SQLite applications. Never infer a provider from a key. */
export function loginConfig(env = process.env) {
  const production = env.NODE_ENV === "production";
  const selected = env.C2T_AUTH_PROVIDER;
  if (env.C2T_OFFICE_REVIEW && (production || env.C2T_POSTGRES_URL))
    throw Error("Disable C2T_OFFICE_REVIEW");
  if (!selected && !production) {
    if (
      env.C2T_POSTGRES_URL &&
      !(env.NODE_ENV === "development" && env.C2T_OTP_DELIVERY === "local")
    )
      throw Error("Select C2T_AUTH_PROVIDER for the portal");
    return;
  }
  if (
    selected !== "supabase" ||
    !env.C2T_POSTGRES_URL ||
    env.C2T_OTP_DELIVERY ||
    env.C2T_OFFICE_REVIEW
  )
    throw Error(
      "Select C2T_AUTH_PROVIDER=supabase on PostgreSQL without legacy OTP or review",
    );
  if (
    env.C2T_SUPABASE_SECRET_KEY ||
    env.SUPABASE_SERVICE_ROLE_KEY ||
    env.C2T_PROVISION_URL ||
    env.C2T_MIGRATION_URL ||
    env.SUPABASE_SECRET_KEY
  )
    throw Error("Do not supply provisioning credentials to the Portal");
  const url = env.C2T_SUPABASE_URL ?? "";
  const key = env.C2T_SUPABASE_PUBLISHABLE_KEY ?? "";
  const origin = env.C2T_PUBLIC_ORIGIN;
  if (
    !origin ||
    !URL.canParse(origin) ||
    !origin.startsWith("https://") ||
    new URL(origin).origin !== origin
  )
    throw Error("C2T_PUBLIC_ORIGIN requires an exact HTTPS origin");
  if (
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url) ||
    !/^sb_publishable_[\w-]{16,}$/.test(key)
  )
    throw Error("Missing or invalid Supabase project URL or publishable key");
  const secret = env.C2T_AUTH_STATE_KEY ?? "";
  if (!/^[0-9a-f]{64}$/i.test(secret))
    throw Error("C2T_AUTH_STATE_KEY must be 32 random bytes as hex");
  if (
    env.C2T_FIRST_ROOT ||
    env.C2T_FIRST_ROOT_SUBJECT ||
    env.C2T_FIRST_ROOT_ENROLL_UNTIL
  ) {
    const contact = contactSchema.safeParse(env.C2T_FIRST_ROOT);
    if (
      !contact.success ||
      !contact.data.includes("@") ||
      !z.uuid().safeParse(env.C2T_FIRST_ROOT_SUBJECT).success ||
      !z.iso.datetime().safeParse(env.C2T_FIRST_ROOT_ENROLL_UNTIL).success
    )
      throw Error(
        "Complete the three first Root settings or remove them together",
      );
  }
  const flag = (name: string) => {
    const value = env["C2T_AUTH_" + name];
    if (value && value !== "0" && value !== "1")
      throw Error("Invalid login channel flag");
    return value === "1";
  };
  return {
    url,
    key,
    origin,
    encryptionKey: Buffer.from(secret, "hex"),
    inviteSignup: flag("INVITE_SIGNUP"),
    flags: {
      managed: true,
      sms: flag("SMS"),
      google: flag("GOOGLE"),
      apple: flag("APPLE"),
      passkey: flag("PASSKEY"),
      cooldownSeconds: 60,
    },
  };
}

/** Include the configured issuer in the opaque session namespace. */
export function sessionNamespace() {
  return [process.env.C2T_AUTH_PROVIDER, process.env.C2T_SUPABASE_URL].join(
    "|",
  );
}
