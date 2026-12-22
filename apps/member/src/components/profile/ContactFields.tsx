import {
  LockKeyhole,
  Mail,
  Phone,
  MessageCircle,
  MessagesSquare,
} from "lucide-react";
import {
  contactKeys,
  contactLimits,
  type ContactDetails,
  type ContactKey,
} from "@c2t/types/contact-details";
import { useI18n } from "@/i18n";
import { contactCopy } from "@/i18n/contactDetails";
import { Field, FieldLabel } from "@/components/ui/field";
import { EntryInput } from "./EntryInput";

const inputs = {
  phone: {
    type: "tel",
    autoComplete: "tel",
    icon: Phone,
    placeholder: "+66 81 234 5678",
  },
  email: {
    type: "email",
    autoComplete: "email",
    icon: Mail,
    placeholder: "name@example.com",
  },
  lineId: { type: "text", autoComplete: "off", icon: MessageCircle },
  wechatId: { type: "text", autoComplete: "off", icon: MessagesSquare },
} as const;

export function ContactFields({
  value,
  onChange,
  errors,
}: {
  value?: ContactDetails;
  onChange: (next: ContactDetails) => void;
  errors: ContactKey[];
}) {
  const { language } = useI18n();
  const copy = contactCopy[language];
  return (
    <fieldset
      className="min-w-0 text-cuw-navy"
      aria-describedby="contact-notice"
    >
      <legend className="text-[17px] font-semibold">
        {copy.title}{" "}
        <span className="text-[15px] font-normal text-cuw-secondary">
          ({copy.optional})
        </span>
      </legend>
      <p
        id="contact-notice"
        className="mt-1 flex items-start gap-1.5 text-sm leading-5 text-cuw-secondary"
      >
        <LockKeyhole size={15} className="mt-0.5 shrink-0" aria-hidden />
        {copy.hint}
      </p>
      <div className="mt-4 grid min-w-0 grid-cols-2 items-start gap-x-3 gap-y-4 sm:gap-x-4">
        {contactKeys.map((key) => {
          const id = "contact-" + key;
          const invalid = errors.includes(key);
          const wide = key === "phone" || key === "email";
          return (
            <Field
              key={key}
              data-invalid={invalid || undefined}
              className={wide ? "min-w-0 col-span-2 sm:col-span-1" : "min-w-0"}
            >
              <FieldLabel htmlFor={id}>{copy[key]}</FieldLabel>
              <EntryInput
                {...inputs[key]}
                id={id}
                name={key}
                autoCapitalize="none"
                spellCheck={false}
                autoCorrect="off"
                maxLength={contactLimits[key]}
                value={value?.[key] ?? ""}
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? id + "-error" : undefined}
                onChange={(e) => onChange({ ...value, [key]: e.target.value })}
              />
              {invalid && (
                <p
                  id={id + "-error"}
                  role="alert"
                  className="text-sm text-cuw-red-text"
                >
                  {copy.errors[key]}
                </p>
              )}
            </Field>
          );
        })}
      </div>
    </fieldset>
  );
}
