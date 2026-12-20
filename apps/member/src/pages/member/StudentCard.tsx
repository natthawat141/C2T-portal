import { useId } from "react";
import { BadgeCheck, IdCard, Maximize2, X } from "lucide-react";
import type {
  ActiveMembershipCard,
  StudentCard as StudentIdentity,
} from "@/api/community";
import guilloche from "@/assets/art/founding-guilloche.svg";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
  DialogDescription,
} from "@/components/ui/dialog";
import { useI18n } from "@/i18n";
import { accountCopy } from "@/i18n/account";
import { communityCopy } from "@/i18n/community";
import { memberCopy } from "@/i18n/member";
import { initials } from "@/lib/initials";
import "./StudentCard.css";

// Shared cards expose only the name and issued cohort-sequence ID.
// Read the same cohort from that ID on the face and in both detail views.
function registration(card: StudentIdentity) {
  const match = /^(\d+)-(\d+)$/.exec(card.studentId);
  return { cohort: match?.[1], serial: match?.[2] };
}

export function StudentCard({ card }: { card: StudentIdentity }) {
  const id = "card" + useId().replace(/[^\w-]/g, "");
  const { language } = useI18n();
  const label = accountCopy[language].studentId;
  const { cohort } = registration(card);
  const founding = cohort === "01";
  return (
    <article className="w-full" aria-label={communityCopy[language].memberCard}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 358 226"
        width="85.6mm"
        height="54mm"
        className="block h-auto w-full print:h-[54mm] print:w-[85.6mm]"
        role="img"
        aria-label={card.displayName + ", " + label + " " + card.studentId}
        fontFamily="'Inter Variable', Arial, sans-serif"
        fontWeight="500"
        fill="white"
      >
        <defs>
          <linearGradient
            id={id + "-navy"}
            gradientUnits="userSpaceOnUse"
            x1="-15"
            y1="73.8"
            x2="373"
            y2="152.2"
          >
            <stop offset=".0377" stopColor="#194984" />
            <stop offset=".5849" stopColor="#163966" />
            <stop offset=".9811" stopColor="#14233a" />
          </linearGradient>
          <clipPath id={id + "-edge"}>
            <rect width="358" height="226" rx="12" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${id}-edge)`}>
          <rect width="358" height="226" fill={`url(#${id}-navy)`} />
          <use href={guilloche + "#guilloche"} />
          <text
            x="22"
            y="38"
            fontSize="18"
            fontWeight="600"
            letterSpacing="1.8"
          >
            CHINA 2 THAI
          </text>
          <text x="23" y="53" fontSize="9" letterSpacing="3">
            EXCLUSIVE
          </text>
          {founding && (
            <text x="321" y="39" fontSize="21">
              I
            </text>
          )}
          {cohort && (
            <text x="23" y="167" fontSize="11" letterSpacing="1.7">
              {founding ? "FOUNDING EDITION" : `COHORT ${cohort}`}
            </text>
          )}
          <text
            x="23"
            y="200"
            fontSize="15"
            letterSpacing="1.1"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {card.studentId}
          </text>
        </g>
      </svg>
    </article>
  );
}

export function CardOwnerDetails({ card }: { card: ActiveMembershipCard }) {
  const { language } = useI18n();
  const account = accountCopy[language];
  return (
    <section className="space-y-2 text-cuw-navy">
      <h2 className="text-lg font-semibold">{account.details}</h2>
      <div className="rounded-2xl border border-cuw-line px-4">
        <div className="flex items-center gap-3 py-3">
          <Avatar className="size-11">
            <AvatarImage src={card.avatarUrl || undefined} alt="" />
            <AvatarFallback className="bg-cuw-blue-soft text-cuw-blue">
              {initials(card.displayName)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 grow [overflow-wrap:anywhere]">
            <p className="text-lg font-semibold">{card.displayName}</p>
            {card.position && (
              <p className="text-sm text-cuw-secondary">{card.position}</p>
            )}
          </div>
          <BadgeCheck
            className="shrink-0 text-cuw-blue"
            size={22}
            aria-label={account.verified}
            role="img"
          />
        </div>
        <dl className="text-[15px]">
          {[
            [account.studentId, card.studentId],
            [
              memberCopy[language].cohort,
              registration(card).cohort ?? card.cohortLabel,
            ],
          ].map(([label, value]) => (
            <div
              key={label}
              className="flex justify-between gap-3 border-t border-cuw-line py-2.5"
            >
              <dt className="text-cuw-secondary">{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function CardViewer({
  card,
  friend = false,
}: {
  card: StudentIdentity;
  friend?: boolean;
}) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const account = accountCopy[language];
  const title = friend ? copy.viewCard : account.full;
  const { cohort, serial } = registration(card);
  const [cohortText, order] = serial
    ? {
        th: [`รุ่น ${Number(cohort)}`, `ลงทะเบียนลำดับที่ ${Number(serial)}`],
        en: [`Cohort ${Number(cohort)}`, `Registration no. ${Number(serial)}`],
        zh: [`第 ${Number(cohort)} 期`, `第 ${Number(serial)} 位注册`],
      }[language]
    : [card.studentId];
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant={friend ? "outline" : "default"}
          className={
            friend
              ? "min-h-11 rounded-full px-5 text-[15px]"
              : "min-h-12 w-full rounded-xl text-base"
          }
        >
          {friend ? (
            <IdCard aria-hidden="true" />
          ) : (
            <Maximize2 aria-hidden="true" />
          )}
          {title}
        </Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="h-dvh w-screen max-w-none place-content-center overflow-auto rounded-none bg-[radial-gradient(ellipse_at_top,#1b3654,#040e1d_78%)] p-0 text-white sm:max-w-none"
      >
        <div className="student-card-viewer">
          <DialogTitle className="text-lg">{copy.memberCard}</DialogTitle>
          <DialogClose asChild>
            <Button variant="secondary" className="min-h-11">
              <X aria-hidden="true" />
              {account.close}
            </Button>
          </DialogClose>
          <StudentCard card={card} />
          <DialogDescription className="text-center text-base leading-relaxed text-slate-200 [overflow-wrap:anywhere]">
            <span className="mb-1 block text-lg font-medium text-white">
              {card.displayName}
            </span>
            {cohortText}
            {order && (
              <>
                <span className="student-card-separator"> · </span>
                <span className="student-card-order">{order}</span>
              </>
            )}
          </DialogDescription>
        </div>
      </DialogContent>
    </Dialog>
  );
}
