// Validation and formatting for meal slots (Meals → Settings). The limits
// mirror nexus-meals; the server checks them again.
import {
  SLOT_KCAL_MAX,
  SLOT_NAME_MAX_LENGTH,
  type BudgetStatus,
} from "~/composables/meals.types";

export interface SlotInput {
  name: string;
  kcalTarget: string | number;
}

export interface SlotErrors {
  name?: string;
  kcalTarget?: string;
}

/** Whole kcal with a thousands separator: 2000 → "2,000". */
export function formatKcal(kcal: number): string {
  return kcal.toLocaleString("en-US");
}

/** The cleaned values, or the errors to show next to the fields. */
export function parseSlot(input: SlotInput): {
  value?: { name: string; kcalTarget: number };
  errors: SlotErrors;
} {
  const errors: SlotErrors = {};
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name) errors.name = "Enter a name.";
  else if (name.length > SLOT_NAME_MAX_LENGTH)
    errors.name = `At most ${SLOT_NAME_MAX_LENGTH} characters.`;

  const raw = String(input.kcalTarget ?? "").trim();
  const kcalTarget = /^\d+$/.test(raw) ? Number(raw) : null;
  if (raw === "") errors.kcalTarget = "Enter a kcal target.";
  else if (kcalTarget === null || kcalTarget > SLOT_KCAL_MAX)
    errors.kcalTarget = `A whole number from 0 to ${formatKcal(SLOT_KCAL_MAX)}.`;

  if (errors.name || errors.kcalTarget) return { errors };
  return { value: { name, kcalTarget: kcalTarget! }, errors };
}

/** A server error on save, as a field error: 409 is always the name. */
export function slotSaveError(err: unknown, fallback: string): SlotErrors {
  if ((err as { statusCode?: number }).statusCode === 409)
    return { name: "You already have a meal with that name." };
  return { name: fallback };
}

/** Colors of a budget status: green up to the target, yellow up to 10 % over, red beyond, grey empty. */
export function budgetClass(status: BudgetStatus): string {
  switch (status) {
    case "OK":
      return "bg-green-50 text-green-700 dark:bg-green-950/50 dark:text-green-300";
    case "WARN":
      return "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300";
    case "OVER":
      return "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300";
    default:
      return "bg-gray-50 text-gray-500 dark:bg-gray-900 dark:text-gray-400";
  }
}

export const budgetLabel: Record<BudgetStatus, string> = {
  EMPTY: "Nothing planned",
  OK: "Within target",
  WARN: "Up to 10 % over target",
  OVER: "More than 10 % over target",
};
