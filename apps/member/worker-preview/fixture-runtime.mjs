import { Buffer } from "buffer/";
import photo from "../server/feed-activity.webp";

export { Buffer };
export const activityPhoto = () => photo;
export const randomUUID = () => crypto.randomUUID();
export const passId = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(24)))
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_");
