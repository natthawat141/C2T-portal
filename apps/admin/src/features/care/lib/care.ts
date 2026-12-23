import type { CareRoom } from "@c2t/types";

export function stamp(time: string) {
  return new Date(time).toLocaleString("th-TH", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  });
}
export type Draft = {
  text: string;
  follow: boolean;
  due: string;
  subject: string;
  clientMessageId: string;
  latest?: string;
};
export const blank: Draft = {
  text: "",
  subject: "",
  due: "",
  follow: false,
  clientMessageId: "",
};
export type Task = NonNullable<CareRoom["followUps"]>[number];
export type Props = { room: CareRoom; path: string; refresh: () => void };
