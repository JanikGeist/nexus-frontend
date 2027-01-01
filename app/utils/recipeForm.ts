// Client-side model and validation of the recipe form. The limits mirror the
// nexus-meals API, so a form that passes here is accepted there.
import type {
  PickedIngredient,
  Recipe,
  SaveRecipeDto,
} from "~/composables/meals.types";
import type { FieldError } from "~/utils/apiError";
import type { UnitCode } from "~/utils/mealUnits";

/** USelect can't hold an empty value, so "no unit" is this sentinel. */
export const NO_UNIT = "NONE";

export interface LineDraft {
  key: number;
  ingredient: PickedIngredient | null;
  amount: string;
  unit: UnitCode | typeof NO_UNIT;
  note: string;
}

export interface StepDraft {
  key: number;
  text: string;
}

/** The cover image as the form holds it: a file in the user's Files and something to preview. */
export interface CoverDraft {
  fileId: string;
  previewUrl: string;
}

export interface RecipeDraft {
  title: string;
  // v-model on <input type="number"> yields numbers, so these may be either.
  basePortions: string | number;
  kcalPerPortion: string | number;
  timeMinutes: string | number;
  descriptionMd: string;
  cover: CoverDraft | null;
  lines: LineDraft[];
  steps: StepDraft[];
}

let nextKey = 1;
export const newKey = () => nextKey++;

export function emptyLine(): LineDraft {
  return {
    key: newKey(),
    ingredient: null,
    amount: "",
    unit: NO_UNIT,
    note: "",
  };
}

export function emptyDraft(): RecipeDraft {
  return {
    title: "",
    basePortions: "2",
    kcalPerPortion: "",
    timeMinutes: "",
    descriptionMd: "",
    cover: null,
    lines: [emptyLine()],
    steps: [{ key: newKey(), text: "" }],
  };
}

export function draftFromRecipe(r: Recipe): RecipeDraft {
  return {
    title: r.title,
    basePortions: String(r.basePortions),
    kcalPerPortion: String(r.kcalPerPortion),
    timeMinutes: r.timeMinutes === null ? "" : String(r.timeMinutes),
    descriptionMd: r.descriptionMd ?? "",
    cover:
      r.imageFileId && r.imageUrl
        ? { fileId: r.imageFileId, previewUrl: r.imageUrl }
        : null,
    lines: r.ingredients.map((l) => ({
      key: newKey(),
      ingredient: {
        id: l.ingredientId,
        name: l.name,
        scope: l.scope,
        defaultUnit: null,
      },
      amount: l.amount === null ? "" : l.amount.replace(".", ","),
      unit: l.unit ?? NO_UNIT,
      note: l.note ?? "",
    })),
    steps: r.steps.map((text) => ({ key: newKey(), text })),
  };
}

/** "0,5" / "0.5" / "250" → "0.5" / "250"; null when it isn't a valid amount. */
export function parseAmount(input: string): string | null {
  const s = input.trim().replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,3})?$/.test(s)) return null;
  return Number(s) > 0 ? s : null;
}

const text = (value: string | number | null | undefined) =>
  (value === null || value === undefined ? "" : String(value)).trim();

function parseInt10(input: string | number): number | null {
  const s = text(input);
  return /^\d+$/.test(s) ? Number(s) : null;
}

export type FieldErrors = Record<string, string>;

export interface ValidationResult {
  dto: SaveRecipeDto | null;
  errors: FieldErrors;
  /** Index in the submitted list → index of the row in the form, for server errors. */
  lineRows: number[];
  stepRows: number[];
}

export function validateDraft(d: RecipeDraft): ValidationResult {
  const errors: FieldErrors = {};

  const title = d.title.trim();
  if (!title) errors.title = "Give the recipe a title.";
  else if (title.length > 200) errors.title = "At most 200 characters.";

  const basePortions = parseInt10(d.basePortions);
  if (basePortions === null || basePortions < 1)
    errors.basePortions = "A whole number, at least 1.";

  const kcal = parseInt10(d.kcalPerPortion);
  if (text(d.kcalPerPortion) === "")
    errors.kcalPerPortion = "Enter the kcal per portion.";
  else if (kcal === null || kcal > 5000)
    errors.kcalPerPortion = "A whole number from 0 to 5000.";

  let timeMinutes: number | null = null;
  if (text(d.timeMinutes) !== "") {
    timeMinutes = parseInt10(d.timeMinutes);
    if (timeMinutes === null)
      errors.timeMinutes = "Whole minutes, or leave it empty.";
  }

  if (d.descriptionMd.length > 20000)
    errors.descriptionMd = "At most 20,000 characters.";

  // Rows left completely empty are ignored rather than reported.
  const lineRows: number[] = [];
  const lines: NonNullable<SaveRecipeDto["ingredients"]> = [];
  d.lines.forEach((l, row) => {
    const blank =
      !l.ingredient && !l.amount.trim() && l.unit === NO_UNIT && !l.note.trim();
    if (blank) return;
    if (!l.ingredient)
      errors[`lines.${row}.ingredient`] = "Pick an ingredient.";
    let amount: string | null = null;
    if (l.amount.trim()) {
      amount = parseAmount(l.amount);
      if (amount === null)
        errors[`lines.${row}.amount`] = "A number above 0, up to 3 decimals.";
      else if (l.unit === NO_UNIT)
        errors[`lines.${row}.unit`] = "An amount needs a unit.";
    }
    if (l.note.trim().length > 200)
      errors[`lines.${row}.note`] = "At most 200 characters.";
    lineRows.push(row);
    lines.push({
      ingredientId: l.ingredient?.id ?? "",
      amount,
      unit: l.unit === NO_UNIT ? null : l.unit,
      note: l.note.trim() || null,
    });
  });
  if (lines.length > 100) errors.lines = "At most 100 ingredient lines.";

  const stepRows: number[] = [];
  const steps: string[] = [];
  d.steps.forEach((s, row) => {
    const stepText = s.text.trim();
    if (!stepText) return;
    if (stepText.length > 4000)
      errors[`steps.${row}`] = "At most 4,000 characters.";
    stepRows.push(row);
    steps.push(stepText);
  });
  if (steps.length > 50) errors.steps = "At most 50 steps.";

  const ok = Object.keys(errors).length === 0;
  return {
    errors,
    lineRows,
    stepRows,
    dto: ok
      ? {
          title,
          basePortions: basePortions!,
          kcalPerPortion: kcal!,
          timeMinutes,
          descriptionMd: d.descriptionMd.trim() || null,
          imageFileId: d.cover?.fileId ?? null,
          ingredients: lines,
          steps,
        }
      : null,
  };
}

/**
 * Maps the API's field errors (`ingredients[2].unit`, `steps[0]`, `title` …)
 * onto form fields. Unmatched ones are returned for a form-level alert.
 */
export function mapServerErrors(
  fieldErrors: FieldError[],
  lineRows: number[],
  stepRows: number[],
): { errors: FieldErrors; unmatched: string[] } {
  const errors: FieldErrors = {};
  const unmatched: string[] = [];
  for (const { field: path, message } of fieldErrors) {
    const line = /^ingredients\[(\d+)\]\.(\w+)$/.exec(path);
    const step = /^steps\[(\d+)\]$/.exec(path);
    if (line && lineRows[Number(line[1])] !== undefined) {
      const field = line[2] === "ingredientId" ? "ingredient" : line[2];
      errors[`lines.${lineRows[Number(line[1])]}.${field}`] = message;
    } else if (step && stepRows[Number(step[1])] !== undefined) {
      errors[`steps.${stepRows[Number(step[1])]}`] = message;
    } else if (
      [
        "title",
        "basePortions",
        "kcalPerPortion",
        "timeMinutes",
        "descriptionMd",
      ].includes(path)
    ) {
      errors[path] = message;
    } else {
      unmatched.push(message);
    }
  }
  return { errors, unmatched };
}
