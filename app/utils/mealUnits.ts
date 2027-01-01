// Unit codes come from nexus-meals as fixed, language-neutral codes; this is
// the one place they get a label, so i18n can swap the map later.

export type UnitCode =
  | "G"
  | "KG"
  | "ML"
  | "L"
  | "TSP"
  | "TBSP"
  | "PINCH"
  | "PIECE"
  | "CLOVE"
  | "SLICE"
  | "BUNCH"
  | "PACK"
  | "CAN"
  | "CUP";

export const UNIT_LABELS: Record<UnitCode, string> = {
  G: "g",
  KG: "kg",
  ML: "ml",
  L: "l",
  TSP: "tsp",
  TBSP: "tbsp",
  PINCH: "pinch",
  PIECE: "pc",
  CLOVE: "clove",
  SLICE: "slice",
  BUNCH: "bunch",
  PACK: "pack",
  CAN: "can",
  CUP: "cup",
};

export function unitLabel(code: string | null | undefined): string {
  if (!code) return "";
  return UNIT_LABELS[code as UnitCode] ?? code.toLowerCase();
}

const amountFormat = new Intl.NumberFormat("de-DE", {
  maximumFractionDigits: 2,
});

/** German number format, at most 2 decimals, no trailing zeros: "0,5", "1.250". */
export function formatAmount(value: number | string): string {
  const n = typeof value === "string" ? Number(value) : value;
  return Number.isFinite(n) ? amountFormat.format(n) : String(value);
}

/**
 * Scales an amount (a decimal string from the API) from the recipe's base
 * portions to the chosen ones, rounded to 2 decimals. Display only.
 */
export function scaleAmount(
  amount: string,
  basePortions: number,
  portions: number,
): number {
  const scaled = (Number(amount) * portions) / basePortions;
  return Math.round(scaled * 100) / 100;
}
