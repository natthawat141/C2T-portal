import { useState } from "react";
import { Copy, ExternalLink, Mail, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { normalizeContact, publicLink } from "@/pages/access/contact";

const url = publicLink(import.meta.env.VITE_LOGIN_HELP_URL);
const email = normalizeContact(import.meta.env.VITE_LOGIN_HELP_EMAIL ?? "");
const phone = normalizeContact(import.meta.env.VITE_LOGIN_HELP_PHONE ?? "");

export function LoginHelpContent({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const copy = t.loginHelp;
  const [result, setResult] = useState<"copied" | "manual">();
  const channels = [
    ...(url ? [{ Icon: ExternalLink, label: copy.open, href: url }] : []),
    ...(phone && !phone.includes("@")
      ? [{ Icon: Phone, label: phone, href: "tel:" + phone }]
      : []),
    ...(email?.includes("@")
      ? [
          {
            Icon: Mail,
            label: email,
            href:
              "mailto:" + email + "?body=" + encodeURIComponent(copy.message),
          },
        ]
      : []),
  ];
  return (
    <div
      className="flex max-h-[65dvh] w-full flex-col gap-3 overflow-y-auto overscroll-contain text-cuw-navy"
      data-vaul-no-drag
    >
      <h3 className="m-0 text-xl font-semibold">{copy.title}</h3>
      <p className="text-base text-cuw-secondary">
        {channels.length ? copy.body : copy.note}
      </p>
      {channels.map(({ Icon, label, href }, index) => (
        <Button
          key={href}
          asChild
          variant={index === 0 ? "default" : "outline"}
          className="min-h-12 text-center"
        >
          <a
            href={href}
            target={href === url ? "_blank" : undefined}
            rel="noopener noreferrer"
          >
            <Icon aria-hidden="true" />
            <span className="[overflow-wrap:anywhere]">{label}</span>
          </a>
        </Button>
      ))}
      {!channels.length && (
        <>
          <p className="select-all rounded-xl bg-cuw-blue-soft p-3">
            {copy.message}
          </p>
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(copy.message);
                setResult("copied");
              } catch {
                setResult("manual");
              }
            }}
          >
            <Copy aria-hidden="true" />
            {copy.copy}
          </Button>
          {result && (
            <p role="status" className="text-cuw-secondary">
              {copy[result]}
            </p>
          )}
        </>
      )}
      <Button variant="link" onClick={onClose}>
        {t.common.close}
      </Button>
    </div>
  );
}
