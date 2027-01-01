// Helpers for recurring-todo templates (frequency DAILY | WEEKLY | MONTHLY).
// byWeekday uses 0=Sun .. 6=Sat to match the backend.

const WD_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Weekday options in Mon-first display order, valued 0-6 (0=Sun). */
export const WEEKDAY_OPTIONS = [1, 2, 3, 4, 5, 6, 0].map((v) => ({
  value: v,
  label: WD_SHORT[v],
}));

export const FREQUENCY_OPTIONS = [
  { label: "Daily", value: "DAILY" },
  { label: "Weekly", value: "WEEKLY" },
  { label: "Monthly", value: "MONTHLY" },
];

export function describeSchedule(r: {
  frequency: string;
  interval: number;
  byWeekday?: number[] | null;
  dayOfMonth?: number | null;
}): string {
  const n = r.interval ?? 1;
  if (r.frequency === "DAILY") return n > 1 ? `Every ${n} days` : "Daily";
  if (r.frequency === "WEEKLY") {
    const base = n > 1 ? `Every ${n} weeks` : "Weekly";
    const days = [...(r.byWeekday ?? [])]
      .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
      .map((d) => WD_SHORT[d])
      .join(", ");
    return days ? `${base} on ${days}` : base;
  }
  const base = n > 1 ? `Every ${n} months` : "Monthly";
  return r.dayOfMonth ? `${base} on day ${r.dayOfMonth}` : base;
}
