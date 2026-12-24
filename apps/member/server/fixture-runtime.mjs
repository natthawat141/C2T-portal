import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

export { Buffer } from "node:buffer";
export { randomUUID } from "node:crypto";
export const passId = () => randomBytes(24).toString("base64url");
export const activityPhoto = () =>
  "data:image/webp;base64," +
  readFileSync(new URL("./feed-activity.webp", import.meta.url), "base64");
