import {
  contactDraftSchema,
  contactDetailsSchema,
} from "@c2t/types/contact-details";
import { parseSocialLinks } from "@c2t/types/social-links";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import type { Database } from "../database/database.module.js";

const text = z.string().max(2048);
const step = z.enum(["basic", "work", "interests", "privacy", "review"]);
const date = z.iso
  .date()
  .refine((value) => value <= new Date().toISOString().slice(0, 10));
const audience = z.enum(["members_only", "friends", "hidden"]);
const fields = {
  avatarUrl: z
    .string()
    .max(96000)
    .regex(/^(?:data:image\/jpeg;base64,[A-Za-z0-9+/]+=*)?$/)
    .optional(),
  displayName: text,
  gender: z.enum(["unspecified", "male", "female", "self"]),
  genderSelfText: text,
  location: text,
  preferredLanguage: z.enum(["th", "en", "zh"]),
  career: z.enum([
    "owner",
    "executive",
    "government",
    "military",
    "police",
    "professional",
    "other",
  ]),
  organization: text,
  position: text,
  industry: text,
  interestsTopics: text,
  networkingGoals: text,
  profileBio: text,
  visibility: z.enum(["hidden", "members_only"]),
};
export const draftSchema = z.strictObject({
  ...fields,
  contactDetails: contactDraftSchema.optional(),
  step,
  pausedAtStep: step.optional(),
  birthDate: z.union([date, z.literal("")]).optional(),
  updatedAt: z.iso.datetime({ offset: true }),
});
export const profileSchema = z.strictObject({
  ...fields,
  contactDetails: contactDetailsSchema.optional(),
  displayName: z.string().trim().min(1).max(100),
  birthDate: date.nullable(),
  career: fields.career.optional(),
  gender: fields.gender.optional(),
  genderSelfText: text.optional(),
  industry: text.optional(),
  interestsTopics: text.optional(),
  networkingGoals: text.optional(),
  cover: z.enum(["bridge", "garden", "roundtable", "river"]).optional(),
  coverPosition: z.number().min(0).max(100).optional(),
  bioAudience: audience.optional(),
  locationAudience: audience.optional(),
  socialAudience: audience.optional(),
  socialLinks: z
    .unknown()
    .transform((value, ctx) => {
      const links = parseSocialLinks(value);
      if (links) return links;
      ctx.addIssue({ code: "custom", message: "Invalid social links" });
      return z.NEVER;
    })
    .optional(),
});
type Registration = Prisma.EnrollmentGetPayload<{
  include: { member: true; cohort: true };
}>;
export function registration(db: Pick<Database, "enrollment">, id: string) {
  return db.enrollment.findUniqueOrThrow({
    where: { id },
    include: { member: true, cohort: true },
  });
}
export function profileOf({ member, cohort }: Registration) {
  const preferences = profileSchema.parse({
    displayName: member.displayName,
    organization: "",
    position: "",
    location: "",
    profileBio: "",
    birthDate: null,
    preferredLanguage: "en",
    visibility: "hidden",
    avatarUrl: "",
    ...(member.profile && typeof member.profile === "object"
      ? member.profile
      : {}),
  });
  return {
    ...preferences,
    registeredName: member.registeredName ?? member.displayName,
    cohortLabel: cohort.label,
    tierLabel: cohort.number === 1 ? "Founding Edition" : "C2T",
  };
}

export function publicIdentity(row: Registration) {
  const { registeredName, displayName, cohortLabel, tierLabel, avatarUrl } =
    profileOf(row);
  return {
    registeredName,
    displayName,
    cohortLabel,
    tierLabel,
    avatarUrl,
    memberId: row.memberId,
    enrollmentId: row.id,
  };
}
export function draftOf(row: Registration) {
  if (row.completedAt || row.draft || !row.member.profile) return row.draft;
  const p = profileOf(row);
  return draftSchema.strip().parse({
    gender: "unspecified",
    genderSelfText: "",
    career: "other",
    industry: "",
    interestsTopics: "",
    networkingGoals: "",
    ...p,
    birthDate: p.birthDate ?? "",
    updatedAt: new Date().toISOString(),
    step: "basic",
  });
}
export function statusOf(row: Registration) {
  if (row.status !== "approved") return { status: row.status };
  return {
    status: row.status,
    profile: publicIdentity(row),
    existingDraft: draftOf(row),
    onboardingCompleted: !!row.completedAt,
  };
}
export function cardNumber(row: {
  studentNumber: number | null;
  cohort: { number: number | null };
}) {
  if (!row.studentNumber || !row.cohort.number) return null;
  return (
    String(row.cohort.number).padStart(2, "0") +
    "-" +
    String(row.studentNumber).padStart(4, "0")
  );
}
