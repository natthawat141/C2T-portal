import { useSearchParams } from "react-router";
export function useRecord() {
  const [p, set] = useSearchParams();
  return [
    p.get("record"),
    (record?: string) => {
      const next = new URLSearchParams(p);
      if (record) next.set("record", record);
      else next.delete("record");
      set(next, { replace: !record });
    },
  ] as const;
}
export const dateInput = (at: string) =>
  new Date(Date.parse(at) + 7 * 3600000).toISOString().slice(0, 16);
