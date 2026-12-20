import { UnprocessableEntityException } from "@nestjs/common";
import { z } from "zod";
export function parse<S extends z.ZodType>(
  schema: S,
  input: unknown,
): z.output<S> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new UnprocessableEntityException();
  return parsed.data;
}
export const contactSchema = z
  .string()
  .trim()
  .max(254)
  .transform((value) =>
    value.includes("@") ? value.toLowerCase() : value.replace(/[\s()-]/g, ""),
  )
  .pipe(z.union([z.email(), z.string().regex(/^\+?\d{8,15}$/)]));
