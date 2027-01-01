// Single source of truth for the vivid multi-hue priority palette.
// Priority is 1=Low 2=Medium 3=High 4=Urgent (nexus-todos).
// Tailwind classes are written as full literal strings so the JIT scanner keeps
// them — never build these names dynamically.

export interface PriorityMeta {
  value: number;
  label: string;
  icon: string;
  /** Small pill (badge) classes. */
  soft: string;
  /** Solid accent for the left bar of a row. */
  bar: string;
  /** Solid dot for calendar cells. */
  dot: string;
}

export const PRIORITIES: PriorityMeta[] = [
  {
    value: 1,
    label: "Low",
    icon: "i-lucide-chevron-down",
    soft: "bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
    bar: "bg-slate-400",
    dot: "bg-slate-400",
  },
  {
    value: 2,
    label: "Medium",
    icon: "i-lucide-equal",
    soft: "bg-sky-100 text-sky-700 ring-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:ring-sky-800",
    bar: "bg-sky-500",
    dot: "bg-sky-500",
  },
  {
    value: 3,
    label: "High",
    icon: "i-lucide-chevron-up",
    soft: "bg-amber-100 text-amber-700 ring-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-800",
    bar: "bg-amber-500",
    dot: "bg-amber-500",
  },
  {
    value: 4,
    label: "Urgent",
    icon: "i-lucide-flame",
    soft: "bg-rose-100 text-rose-700 ring-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:ring-rose-800",
    bar: "bg-rose-500",
    dot: "bg-rose-500",
  },
];

const DEFAULT = PRIORITIES[1]!; // Medium

export function priorityMeta(value: number | null | undefined): PriorityMeta {
  return PRIORITIES.find((p) => p.value === value) ?? DEFAULT;
}

/** Options for a USelect ({ label, value }). */
export const PRIORITY_OPTIONS = PRIORITIES.map((p) => ({
  label: p.label,
  value: p.value,
}));
