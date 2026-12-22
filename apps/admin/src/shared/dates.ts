export const bangkok = (input: FormDataEntryValue | undefined) =>
  String(input) + ":00+07:00";
export const dates = new Intl.DateTimeFormat("th-TH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Bangkok",
});

export const dateInput = (at: string) =>
  new Date(Date.parse(at) + 7 * 3600000).toISOString().slice(0, 16);
