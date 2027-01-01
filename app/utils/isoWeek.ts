// ISO weeks in the browser (Mon–Sun), mirroring nexus-meals' iso-week.ts.
// "Today" is the Berlin calendar day, like the API. Dates are "YYYY-MM-DD".

export interface IsoWeek {
  isoYear: number;
  isoWeek: number;
}

const DAY_MS = 86_400_000;

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY_MS);
const dow = (d: Date) => d.getUTCDay() || 7;

export function isoWeekOf(day: string): IsoWeek {
  const d = utc(day);
  const thursday = addDays(d, 4 - dow(d));
  const isoYear = thursday.getUTCFullYear();
  const jan1 = Date.UTC(isoYear, 0, 1);
  return {
    isoYear,
    isoWeek: 1 + Math.floor((thursday.getTime() - jan1) / (7 * DAY_MS)),
  };
}

export function mondayOf({ isoYear, isoWeek }: IsoWeek): string {
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  return fmt(addDays(jan4, 1 - dow(jan4) + (isoWeek - 1) * 7));
}

export function shiftWeek(week: IsoWeek, by: number): IsoWeek {
  return isoWeekOf(fmt(addDays(utc(mondayOf(week)), by * 7)));
}

/** Today in Berlin as "YYYY-MM-DD". */
export function todayBerlin(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export const currentIsoWeek = () => isoWeekOf(todayBerlin());

/** "2026-W41" ⇄ { 2026, 41 }; null for anything that isn't a real ISO week. */
export function formatWeekParam(w: IsoWeek): string {
  return `${w.isoYear}-W${String(w.isoWeek).padStart(2, "0")}`;
}
export function parseWeekParam(value: unknown): IsoWeek | null {
  const m =
    typeof value === "string" ? /^(\d{4})-W(\d{1,2})$/.exec(value) : null;
  if (!m) return null;
  const w = { isoYear: Number(m[1]), isoWeek: Number(m[2]) };
  if (w.isoWeek < 1) return null;
  // Week 53 only exists in long years: it must round-trip through its Monday.
  const back = isoWeekOf(mondayOf(w));
  return back.isoYear === w.isoYear && back.isoWeek === w.isoWeek ? w : null;
}

export const DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "5 Oct" */
export function shortDate(day: string): string {
  return utc(day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** "5 – 11 Oct 2026", "28 Dec 2026 – 3 Jan 2027" */
export function weekRange(days: string[]): string {
  const a = utc(days[0]!);
  const b = utc(days[6]!);
  const opts = { timeZone: "UTC" } as const;
  const end = b.toLocaleDateString("en-GB", {
    ...opts,
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  if (a.getUTCFullYear() !== b.getUTCFullYear()) {
    return `${a.toLocaleDateString("en-GB", { ...opts, day: "numeric", month: "short", year: "numeric" })} – ${end}`;
  }
  if (a.getUTCMonth() !== b.getUTCMonth()) {
    return `${a.toLocaleDateString("en-GB", { ...opts, day: "numeric", month: "short" })} – ${end}`;
  }
  return `${a.getUTCDate()} – ${end}`;
}
