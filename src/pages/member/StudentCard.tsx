import { IdCard, Maximize2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
  DialogDescription,
} from "@/components/ui/dialog";
import { useId, useLayoutEffect, useRef } from "react";
import type { StudentCard as StudentIdentity } from "@/api/community";
import { useI18n } from "@/i18n";
import { accountCopy } from "@/i18n/account";
import { communityCopy } from "@/i18n/community";

// The artwork is scaled in tenths of a millimetre. Keep the name and number
// as text so the same geometry can be used for a personalised proof.
const cols = Array.from({ length: 25 }, (_, i) => i - 12);
const ripples = Array.from({ length: 18 }, (_, i) => i);
const rails = Array.from({ length: 23 }, (_, i) => i - 13);
const arch = { x: 610, y: 263 };

// Use the same parabola for the bridge deck, the handrail and the posts.
// A small second arch picks up the curve in the C2T wordmark.
function MoonBridge({ id }: { id: string }) {
  const metal = "url(#" + id + "-metal)";
  const deck = "M220 224 Q610 -14 1000 224";
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="666" cy="83" r="43" fill={metal} />
      <path d={deck + "V264H220Z"} fill={"url(#" + id + "-navy)"} />
      <g stroke={metal}>
        {[0, 7, 28, 34].map((dy, index) => (
          <path
            key={dy}
            d={deck}
            transform={`translate(0 ${dy})`}
            strokeWidth={index % 2 ? 1.5 : 3}
          />
        ))}
        <path d="M220 252L201 263M220 258L212 263" strokeWidth="2" />
        {rails.map((i) => {
          const dx = i * 30;
          const y = 105 + 119 * (dx / 390) ** 2;
          return (
            <g key={i} transform={`translate(${arch.x + dx} ${y})`}>
              <path
                d="M-3 29V-4H3V29M-5-4H5L0-11Z"
                strokeWidth="2"
                fill="#102f51"
              />
              <path d="M-5 28H5" strokeWidth="2.5" />
            </g>
          );
        })}
        <g transform={`translate(${arch.x} ${arch.y})`}>
          <path
            d="M-174 0 A174 113 0 0 1 174 0 M-161 0 A161 102 0 0 1 161 0"
            strokeWidth="2.5"
          />
          {cols.map((i) => {
            const angle = (i * Math.PI) / 26;
            const x = Math.sin(angle),
              y = -Math.cos(angle);
            return (
              <path
                key={i}
                strokeWidth="1.45"
                d={`M${174 * x} ${113 * y} L${161 * x} ${102 * y}`}
              />
            );
          })}
        </g>
        <path
          d="M277 263Q353 171 411 263M294 263Q352 197 396 263M809 263Q867 171 943 263M824 263Q868 197 926 263"
          strokeWidth="2.3"
        />
        <path
          d="M196 263h100m97 0h63m310 0h60M380 271h66m329 0h47"
          strokeWidth="2.4"
        />
      </g>
      <g stroke={metal} strokeWidth="1.8">
        {ripples.map((i) => (
          <path
            key={i}
            opacity={0.83 - i * 0.04}
            d={
              "M" +
              (630 + Math.cos(i * 4) * 18 + i * 0.65) +
              " " +
              (218 + i * 6) +
              "h" +
              (64 + Math.sin(i * 5) * 26 - i * 1.9)
            }
          />
        ))}
      </g>
      <g stroke="#a2cbe0" strokeWidth="1.3" opacity=".5">
        {ripples.map((i) => (
          <path
            key={i}
            d={`M${450 + 9 * i} ${271 + 4 * i}h${32 + 24 * Math.sin(i * 3)}m${200 - 10 * i} 0h${30 + 16 * Math.sin(i * 2)}`}
          />
        ))}
      </g>
      <g stroke={metal} opacity=".34">
        {cols.map((i) => (
          <path
            key={i}
            strokeWidth="1.45"
            d={`M-30 ${218 + 5 * i}C120 ${316 + 2 * i} 205 ${222 - 4 * i} 331 ${272 + i}S615 ${294 - 2 * i} 705 ${355 + 4 * i}S854 ${471 - i * 6} 928 ${361 - i * 6}`}
          />
        ))}
      </g>
      <g stroke="#8bc1d3" opacity=".34">
        {cols.map((i) => (
          <path
            key={i}
            strokeWidth="1.35"
            d={`M${362 + i * 11} 556 C630 ${510 + i * 4} 580 ${298 - i * 5} 893 ${363 + i * 6}`}
          />
        ))}
      </g>
    </g>
  );
}

function NameLine({
  name,
  y,
  size,
}: {
  name: string;
  y: number;
  size: number;
}) {
  const ref = useRef<SVGTextElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    function fit(text: SVGTextElement) {
      text.removeAttribute("textLength");
      const width = text.getComputedTextLength();
      if (width > 742) text.setAttribute("textLength", "742");
    }
    fit(node);
    void document.fonts.ready.then(() => {
      if (ref.current === node) fit(node);
    });
  }, [name, size]);
  return (
    <text
      x="56"
      y={y}
      ref={ref}
      fontWeight="500"
      fontSize={size}
      fill="#fffaf0"
      lengthAdjust="spacingAndGlyphs"
    >
      {name}
    </text>
  );
}

function nameLines(name: string) {
  const chars =
    typeof Intl.Segmenter === "function"
      ? Array.from(
          new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(
            name,
          ),
          (part) => part.segment,
        )
      : Array.from(name);
  const units = chars.reduce(
    (sum, char) => sum + (/\p{Script=Han}/u.test(char) ? 1.8 : 1),
    0,
  );
  const count = units <= 32 ? 1 : units <= 65 ? 2 : 3;
  const lines: string[] = [];
  for (let remaining = count; remaining > 1; remaining--) {
    const mid = Math.ceil(chars.length / remaining);
    let split = mid;
    for (let i = 0; i < mid / 3; i++) {
      if (chars[mid + i] === " ") {
        split = mid + i;
        break;
      }
      if (chars[mid - i] === " ") {
        split = mid - i;
        break;
      }
    }
    lines.push(chars.splice(0, split).join("").trim());
  }
  return [...lines, chars.join("").trim()];
}
function EngravedName({ name }: { name: string }) {
  const lines = nameLines(name);
  const layout =
    lines.length === 1
      ? { y: 383, step: 0, size: 48 }
      : lines.length === 2
        ? { y: 344, step: 52, size: 38 }
        : { y: 313, step: 42, size: 30 };
  return (
    <>
      {lines.map((line, i) => (
        <NameLine
          key={i}
          name={line}
          y={layout.y + i * layout.step}
          size={layout.size}
        />
      ))}
    </>
  );
}

export function StudentCard({ card }: { card: StudentIdentity }) {
  const id = "card" + useId().replace(/[^\w-]/g, "");
  const { language } = useI18n();
  const label = accountCopy[language].studentId;
  return (
    <article className="w-full" aria-label={communityCopy[language].memberCard}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 856 540"
        width="85.6mm"
        height="54mm"
        className="block h-auto w-full rounded-[4%/6.34%] shadow-[0_12px_22px_-12px_#081e3966] print:h-[54mm] print:w-[85.6mm] print:shadow-none"
        role="img"
        aria-label={card.displayName + ", " + label + " " + card.studentId}
        fontFamily="'Inter Variable', 'Noto Sans Thai Variable', Arial, sans-serif"
      >
        <defs>
          <linearGradient
            id={id + "-navy"}
            x1="0"
            y1="540"
            x2="856"
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#061729" />
            <stop offset=".55" stopColor="#102e4d" />
            <stop offset="1" stopColor="#235070" />
          </linearGradient>
          <linearGradient
            id={id + "-metal"}
            x1="168"
            y1="510"
            x2="821"
            y2="20"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#bf9155" />
            <stop offset=".45" stopColor="#ffe6b6" />
            <stop offset=".78" stopColor="#eac586" />
            <stop offset="1" stopColor="#b9894f" />
          </linearGradient>
          <clipPath id={id + "-edge"}>
            <rect width="856" height="540" rx="34" />
          </clipPath>
        </defs>
        <g clipPath={"url(#" + id + "-edge)"}>
          <rect width="856" height="540" fill={"url(#" + id + "-navy)"} />
          <MoonBridge id={id} />
          <g fill="#fff3d9" transform="translate(56 56) scale(1.54)">
            <path d="M35 8.2 29.8 13C27.3 9.6 24 8 19.9 8 12.6 8 8 13.3 8 20s4.6 12 11.9 12c4.2 0 7.6-1.9 10.2-5.3l5.3 4.6C31.6 36.2 26.6 39 19.6 39 8.7 39 .4 31.1.4 20S8.7 1 19.6 1c6.6 0 11.9 2.4 15.4 7.2Z" />
            <path d="M40 11.7C41.4 5.2 47.4 1 55.5 1 64 1 70 5.5 70 12.4c0 6.3-4.2 9.8-11 12.9l-8.4 4c7.9-2.1 15.5-.7 22 2.2V39c-10-5.6-23.5-5.6-33.5 0v-5.9c0-4.9 4.5-8 10.1-10.8l7.2-3.6c3.8-1.9 6-3.4 6-6.3 0-3.2-2.9-5.1-7.1-5.1-4.5 0-7.4 2.3-8.3 6.1Z" />
            <path d="M75 2h36v6.8H96.8V38h-7.6V8.8H75Z" />
            <path fill="#af8550" d="M47 39q8.8-4.7 17.6 0Z" />
          </g>
          <EngravedName name={card.displayName} />
          <text
            x="55"
            y="479"
            fontSize="62"
            fontWeight="500"
            letterSpacing="8"
            fill="#f4d69e"
            style={{ fontVariantNumeric: "lining-nums tabular-nums" }}
          >
            {card.studentId}
          </text>
        </g>
      </svg>
    </article>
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
  const [cohort, serial] = card.studentId.split("-");
  const order = serial
    ? {
        th: `รุ่น ${Number(cohort)} · ลงทะเบียนลำดับที่ ${Number(serial)}`,
        en: `Cohort ${Number(cohort)} · Registration no. ${Number(serial)}`,
        zh: `第 ${Number(cohort)} 期 · 第 ${Number(serial)} 位注册`,
      }[language]
    : card.studentId;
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
        className="h-dvh w-screen max-w-none place-content-center overflow-auto rounded-none bg-[radial-gradient(ellipse_at_top,#21436a,#071930_65%)] p-0 text-white sm:max-w-none"
      >
        <div className="w-[min(92vw,46rem,128dvh)] max-h-dvh space-y-4 overflow-y-auto py-4">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="text-lg">{copy.memberCard}</DialogTitle>
            <DialogClose asChild>
              <Button variant="secondary" className="min-h-11">
                <X aria-hidden="true" />
                {account.close}
              </Button>
            </DialogClose>
          </div>
          <StudentCard card={card} />
          <DialogDescription className="text-center text-base leading-relaxed text-slate-200 [overflow-wrap:anywhere]">
            {nameLines(card.displayName).length > 1 && (
              <span className="mb-1 block text-lg font-medium text-white">
                {card.displayName}
              </span>
            )}
            {order}
          </DialogDescription>
        </div>
      </DialogContent>
    </Dialog>
  );
}
