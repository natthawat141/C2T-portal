import { z } from "zod";

// Private profile fields. These are never login identifiers or directory links.
export const contactLimits = {
  phone: 32,
  email: 254,
  lineId: 64,
  wechatId: 64,
} as const;
export const contactDraftSchema = z.strictObject({
  phone: z.string().max(contactLimits.phone).optional(),
  email: z.string().max(contactLimits.email).optional(),
  lineId: z.string().max(contactLimits.lineId).optional(),
  wechatId: z.string().max(contactLimits.wechatId).optional(),
});
export type ContactDetails = z.infer<typeof contactDraftSchema>;
export type ContactKey = keyof ContactDetails;
export const contactKeys = Object.keys(contactLimits) as ContactKey[];

// Drafts may contain partially typed values. Validate only on submission.
const email = z.email();
const messagingId = /^[^\s\p{Cc}]+$/u;
export const contactDetailsSchema = contactDraftSchema.transform(
  (values, ctx) => {
    const result: ContactDetails = {};
    for (const key of contactKeys) {
      const value = values[key]?.trim();
      if (!value) continue;
      const valid =
        key === "email"
          ? email.safeParse(value).success
          : key === "phone"
            ? /^\+?\d{8,15}$/.test(value.replace(/[ ()-]/g, ""))
            : messagingId.test(value);
      if (!valid)
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "Invalid contact detail",
        });
      result[key] = value;
    }
    return result;
  },
);
