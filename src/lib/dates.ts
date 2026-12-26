/** Trip dates are plain calendar days ("2027-05-14"), so they never shift between time zones. */
const day = 86_400_000;
const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const format = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(toTime(date));

/** Today where the person is. */
export function today(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}
export const addDays = (date: string, days: number) => new Date(toTime(date) + days * day).toISOString().slice(0, 10);
export const formatDay = (date: string, length: "long" | "short" = "long") => format(date, { weekday: length, day: "numeric", month: length });
/** Monday is 0. */
export const weekday = (date: string) => (new Date(toTime(date)).getUTCDay() + 6) % 7;
export const monthName = (date: string) => format(date, { month: "short" });
export const daysBetween = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / day);

export function formatDates(start: string | null, end: string | null) {
  if (!start) return "Dates not set";
  const full = { day: "numeric", month: "short", year: "numeric" } as const;
  if (!end || end === start) return format(start, full);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return `${format(start, sameMonth ? { day: "numeric" } : sameYear ? { day: "numeric", month: "short" } : full)} – ${format(end, full)}`;
}

export type Status = "planning" | "upcoming" | "ongoing" | "completed";
export const statusLabels: Record<Status, string> = { planning: "Planning", upcoming: "Upcoming", ongoing: "Ongoing", completed: "Completed" };

export function tripStatus(start: string | null, end: string | null, now = today()): Status {
  if (!start) return "planning";
  if (now < start) return "upcoming";
  return now <= (end ?? start) ? "ongoing" : "completed";
}

/** The big number and its caption on a trip's kilometre stone. */
export function stoneText(start: string | null, end: string | null, now = today()): [string, string] {
  const status = tripStatus(start, end, now);
  if (status === "planning") return ["?", "days"];
  if (status === "upcoming") { const left = daysBetween(now, start!); return [String(left), left === 1 ? "day to go" : "days to go"]; }
  const length = daysBetween(start!, end ?? start!) + 1;
  if (status === "ongoing") return [String(daysBetween(start!, now) + 1), `of ${length} ${length === 1 ? "day" : "days"}`];
  return [String(length), length === 1 ? "day done" : "days done"];
}
