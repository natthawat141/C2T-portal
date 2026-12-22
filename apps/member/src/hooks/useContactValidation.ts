import { useState } from "react";
import {
  contactDetailsSchema,
  contactKeys,
  type ContactDetails,
} from "@c2t/types/contact-details";

export function useContactValidation(value?: ContactDetails) {
  const [attempted, setAttempted] = useState(false);
  const result = contactDetailsSchema.safeParse(value ?? {});
  const errors = contactKeys.filter((key) =>
    result.error?.issues.some((issue) => issue.path[0] === key),
  );
  function validate() {
    setAttempted(true);
    if (errors.length) document.getElementById("contact-" + errors[0])?.focus();
    return result.success;
  }
  return { validate, errors: attempted ? errors : [] };
}
