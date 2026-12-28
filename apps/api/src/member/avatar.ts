import { UnprocessableEntityException } from "@nestjs/common";
import { z } from "zod";
import { objectKey, putObject } from "../storage/objects.js";

const jpegPrefix = "data:image/jpeg;base64,";
const avatarPath =
  /^\/api\/v1\/community\/avatar\/[a-zA-Z0-9_-]+\/[a-f0-9]{64}$/;

export const avatarSchema = z
  .string()
  .max(96000)
  .refine(
    (value) =>
      /^(?:data:image\/jpeg;base64,[A-Za-z0-9+/]+=*)?$/.test(value) ||
      avatarPath.test(value),
  );

export function avatarOf(source: unknown) {
  if (
    source &&
    typeof source === "object" &&
    "avatarUrl" in source &&
    typeof source.avatarUrl === "string"
  )
    return source.avatarUrl;
}

export function avatarUrl(memberId: string, digest: string) {
  return `/api/v1/community/avatar/${memberId}/${digest}`;
}

export function avatarBytes(value: string) {
  if (!value.startsWith(jpegPrefix) || value.length > 96000)
    throw new UnprocessableEntityException();
  const encoded = value.slice(jpegPrefix.length);
  const bytes = Buffer.from(encoded, "base64");
  if (
    bytes.length <= 32 ||
    bytes.toString("base64") !== encoded ||
    !bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
    bytes.at(-2) !== 0xff ||
    bytes.at(-1) !== 0xd9
  )
    throw new UnprocessableEntityException();
  return bytes;
}

export function avatarReference(memberId: string, bytes: Buffer) {
  const key = objectKey(bytes);
  const url = avatarUrl(memberId, key.slice("object:v1:".length));
  if (!avatarPath.test(url)) throw new UnprocessableEntityException();
  return { key, url };
}

export async function storeAvatar(
  memberId: string,
  value: string,
  ...current: unknown[]
) {
  if (!value) return "";
  const owned = (url: string) =>
    current.some((source) => avatarOf(source) === url);
  // A returned URL is only a reference. Never let the caller associate a
  // guessed object, another member's photo, or an obsolete draft with a profile.
  if (avatarPath.test(value)) {
    if (!value.startsWith(avatarUrl(memberId, "")) || !owned(value))
      throw new UnprocessableEntityException();
    return value;
  }
  const bytes = avatarBytes(value);
  const { url } = avatarReference(memberId, bytes);
  if (!owned(url)) await putObject(bytes, "image/jpeg");
  return url;
}
