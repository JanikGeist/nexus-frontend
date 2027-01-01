// Timezone-safe helpers for date-only "YYYY-MM-DD" values.
//
// nexus-todos stores due dates as date-only columns and does all date math in
// UTC; a full ISO datetime is rejected on input. So the frontend must treat a
// dueDate as a plain calendar date — never build a local Date from it, or a
// non-UTC client shifts it by a day. Every function here works on/returns
// "YYYY-MM-DD" strings and uses UTC internally. "Today" is the user's *local*
// calendar day (what they mean by today); range/day filters compare date-only
// on the server, so this is exact regardless of timezone.

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Slice a wire value (ISO string or "YYYY-MM-DD") down to a date-only string. */
export function toDateStr(iso: string): string {
  return iso.slice(0, 10);
}

/** The user's local calendar day as "YYYY-MM-DD". */
export function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parse(str: string): Date {
  const [y, m, d] = str.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

function fmt(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(str: string, n: number): string {
  const d = parse(str);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
}

/** Day of week, 0=Sun .. 6=Sat (matches the backend's byWeekday encoding). */
export function weekday(str: string): number {
  return parse(str).getUTCDay();
}

/** Monday-anchored start of the week containing `str`. */
export function startOfWeek(str: string): string {
  const diff = (parse(str).getUTCDay() + 6) % 7; // days since Monday
  return addDays(str, -diff);
}

export function endOfWeek(str: string): string {
  return addDays(startOfWeek(str), 6);
}

/** The seven Monday..Sunday dates of the week containing `str`. */
export function weekDays(str: string): string[] {
  const start = startOfWeek(str);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function startOfMonth(str: string): string {
  return `${str.slice(0, 7)}-01`;
}

export function endOfMonth(str: string): string {
  const d = parse(str);
  return fmt(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}

/** 42 cells (6 weeks, Monday-first) covering the month grid for `str`. */
export function monthGridDays(str: string): string[] {
  const gridStart = startOfWeek(startOfMonth(str));
  return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
}

export function addMonths(str: string, n: number): string {
  const d = parse(str);
  return fmt(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)));
}

export function isToday(str: string): boolean {
  return str === todayStr();
}

export function isOverdue(str: string): boolean {
  return str < todayStr(); // lexical compare is correct for zero-padded YYYY-MM-DD
}

export function sameMonth(a: string, b: string): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

// ── Formatting (all rendered in UTC so the calendar date never shifts) ────────

function intl(str: string, opts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...opts }).format(
    parse(str),
  );
}

/** e.g. "Jul 9" */
export function formatShort(str: string): string {
  return intl(str, { month: "short", day: "numeric" });
}

/** e.g. "Thu, Jul 9" */
export function formatMedium(str: string): string {
  return intl(str, { weekday: "short", month: "short", day: "numeric" });
}

/** e.g. "Thursday, July 9, 2026" */
export function formatFull(str: string): string {
  return intl(str, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

/** e.g. "July 2026" */
export function formatMonthYear(str: string): string {
  return intl(str, { month: "long", year: "numeric" });
}

/** e.g. "Thu" */
export function formatWeekdayShort(str: string): string {
  return intl(str, { weekday: "short" });
}

/** Human-friendly relative label for a due date, e.g. "Today", "Tomorrow", "3d overdue". */
export function relativeDueLabel(str: string): string {
  const today = todayStr();
  if (str === today) return "Today";
  if (str === addDays(today, 1)) return "Tomorrow";
  if (str === addDays(today, -1)) return "Yesterday";
  const diff = Math.round(
    (parse(str).getTime() - parse(today).getTime()) / 86_400_000,
  );
  if (diff < 0) return `${-diff}d overdue`;
  if (diff <= 7) return `In ${diff}d`;
  return formatShort(str);
}

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
