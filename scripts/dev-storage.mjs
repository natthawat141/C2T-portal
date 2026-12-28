import { homedir } from "node:os";
import { join } from "node:path";
import { lstatSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// Explicit opt-in on this workstation only. Do not inherit a deployment
// bucket, keys or arbitrary environment settings into local review.
export function devStorage(
  file = join(homedir(), ".config/c2t/portal-r2.env"),
) {
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return { C2T_STORAGE: "local" };
  if (!stat.isFile() || stat.mode & 0o077 || stat.nlink !== 1)
    throw new Error("Expected a private, owner-only portal-r2.env");
  const config = parseEnv(readFileSync(file, "utf8"));
  if (
    config.C2T_STORAGE !== "r2" ||
    config.C2T_R2_PREFIX !== "dev" ||
    config.C2T_R2_AUTH !== "wrangler"
  )
    throw new Error(
      "Use a development R2 prefix and Wrangler for local review",
    );
  return {
    C2T_STORAGE: "r2",
    C2T_R2_PREFIX: "dev",
    C2T_R2_AUTH: "wrangler",
    C2T_R2_ACCOUNT_ID: config.C2T_R2_ACCOUNT_ID,
    C2T_R2_BUCKET: config.C2T_R2_BUCKET,
  };
}
