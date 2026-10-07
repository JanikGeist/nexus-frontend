// Wire types of the nexus-meals API (/api/meals/*). Amounts are decimal
// strings ("0.5", "250"); dates are ISO strings.
import type { UnitCode } from "~/utils/mealUnits";

export type IngredientScope = "GLOBAL" | "PRIVATE";

export interface RecipeLine {
  ingredientId: string;
  name: string;
  scope: IngredientScope;
  amount: string | null;
  unit: UnitCode | null;
  note: string | null;
}

export interface Recipe {
  id: string;
  title: string;
  descriptionMd: string | null;
  basePortions: number;
  kcalPerPortion: number;
  timeMinutes: number | null;
  /** The cover's file in the owner's Files; sent back on save to keep it. */
  imageFileId: string | null;
  imageUrl: string | null;
  thumbnailUrl: string | null;
  ingredients: RecipeLine[];
  steps: string[];
  createdAt: string;
  updatedAt: string;
}

export interface RecipeSummary {
  id: string;
  title: string;
  kcalPerPortion: number;
  basePortions: number;
  timeMinutes: number | null;
  /** The description as plain text, shortened for a card. */
  excerpt: string | null;
  thumbnailUrl: string | null;
  updatedAt: string;
}

export interface RecipePage {
  items: RecipeSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export type RecipeSort = "updated" | "title";

export interface RecipeQuery {
  q?: string;
  sort?: RecipeSort;
  page?: number;
  pageSize?: number;
}

export interface SaveRecipeLine {
  ingredientId: string;
  amount?: string | null;
  unit?: UnitCode | null;
  note?: string | null;
}

export interface SaveRecipeDto {
  title: string;
  descriptionMd?: string | null;
  basePortions: number;
  kcalPerPortion: number;
  timeMinutes?: number | null;
  /** Omitted or null: no cover (PUT replaces the whole recipe). */
  imageFileId?: string | null;
  ingredients?: SaveRecipeLine[];
  steps?: string[];
}

export interface Unit {
  code: UnitCode;
  dimension: "MASS" | "VOLUME" | null;
}

export interface IngredientHit {
  id: string;
  name: string;
  scope: IngredientScope;
  defaultUnit: UnitCode | null;
  nameDe?: string;
  nameEn?: string;
}

/** What the ingredient picker holds for a recipe line. */
export interface PickedIngredient {
  id: string;
  name: string;
  scope: IngredientScope;
  defaultUnit: UnitCode | null;
}

export interface IngredientSearch {
  q?: string;
  scope?: "all" | "global" | "private";
  limit?: number;
}

export interface PrivateIngredient {
  id: string;
  name: string;
  defaultUnit: UnitCode | null;
  usageCount: number;
}

export interface IngredientUsage {
  recipeId: string;
  title: string;
}

export interface AdminIngredient {
  id: string;
  nameDe: string | null;
  nameEn: string | null;
  defaultUnit: UnitCode | null;
  source: string | null;
  sourceCode: string | null;
  sourceVersion: string | null;
  usageCount: number;
}

export interface AdminIngredientPage {
  items: AdminIngredient[];
  total: number;
  page: number;
  pageSize: number;
}

// ── Meal slots (Settings) ────────────────────────────────────────────────────

/** One of the user's meals (Breakfast, Lunch, …) with its kcal target. */
export interface MealSlot {
  id: string;
  name: string;
  kcalTarget: number;
  position: number;
}

export interface MealSlotList {
  slots: MealSlot[];
  /** Sum of the targets: the budget of every day. */
  dayTargetKcal: number;
}

export const MAX_MEAL_SLOTS = 8;
export const SLOT_NAME_MAX_LENGTH = 40;
export const SLOT_KCAL_MAX = 5000;

// ── Week plan ────────────────────────────────────────────────────────────────

/** OK up to the target, WARN up to 10 % over, OVER beyond, EMPTY when nothing is planned. */
export type BudgetStatus = "EMPTY" | "OK" | "WARN" | "OVER";

export interface WeekSlot {
  /** null while the week is not materialized (the slot is a template). */
  id: string | null;
  name: string;
  kcalTarget: number;
  position: number;
}

export interface PlanEntry {
  id: string;
  weekSlotId: string;
  /** 1 = Monday … 7 = Sunday. */
  day: number;
  position: number;
  kind: "RECIPE" | "ONE_OFF";
  recipeId: string | null;
  title: string;
  kcalPerPortion: number | null;
  portions: number | null;
  kcal: number;
}

export interface BudgetCell {
  kcal: number;
  target: number;
  status: BudgetStatus;
}

export interface WeekPlan {
  materialized: boolean;
  isoYear: number;
  isoWeek: number;
  weekStart: string;
  days: string[];
  slots: WeekSlot[];
  entries: PlanEntry[];
  totals: {
    /** [slot index][day index 0–6] */
    slots: BudgetCell[][];
    days: BudgetCell[];
    week: BudgetCell & { avgPerDay: number };
  };
}

export type CreateEntryDto =
  | { weekSlotId: string; day: number; recipeId: string; portions: number }
  | { weekSlotId: string; day: number; oneOffName: string; oneOffKcal: number };

export interface UpdateEntryDto {
  portions?: number;
  oneOffName?: string;
  oneOffKcal?: number;
  weekSlotId?: string;
  day?: number;
  position?: number;
}

export const MAX_PORTIONS = 20;
export const ONE_OFF_NAME_MAX_LENGTH = 120;
export const ONE_OFF_KCAL_MAX = 10000;

export interface Suggestion {
  recipeId: string;
  title: string;
  kcalPerPortion: number;
  /** Proposed whole portions, 1–3. */
  portions: number;
  kcal: number;
  deviation: number;
  /** Within 90–110 % of the target. */
  inBand: boolean;
  plannedThisWeek: number;
}

export interface SuggestionList {
  /** What this meal can still take. */
  targetKcal: number;
  dayRemainingKcal: number;
  reservedKcal: number;
  items: Suggestion[];
}

// ── Shopping list ────────────────────────────────────────────────────────────

export interface ShoppingLineSource {
  kind: "PLAN" | "OWN";
  recipeTitle: string | null;
  portions: number | null;
  days: string | null;
  /** Exact amount and unit code as added. */
  quantity: string | null;
  unit: string | null;
}

export interface ShoppingLine {
  id: string;
  ingredientId: string | null;
  /** Ingredient name, or the free text. */
  name: string;
  /** Rounded for display (decimal string); null without an amount. */
  quantity: string | null;
  /** Unit code of `quantity`. */
  unit: string | null;
  exactQuantity: string | null;
  dimensionKey: string | null;
  ticked: boolean;
  /** Free text, or only own items: amount and unit can be edited. */
  isOwnItem: boolean;
  sources: ShoppingLineSource[];
}

export interface ShoppingList {
  lines: ShoppingLine[];
  counts: { total: number; ticked: number };
}

export type AddShoppingItemDto =
  { ingredientId: string; amount?: string; unit?: UnitCode } | { text: string };

export const SHOPPING_TEXT_MAX_LENGTH = 120;

export interface PlanCandidate {
  recipeId: string;
  title: string;
  basePortions: number;
  plannedPortions: number;
  entryIds: string[];
  /** e.g. "Mon, Wed" */
  days: string;
}

/** One-offs with the same name in the selected days; added as a custom item. */
export interface PlanOneOffCandidate {
  name: string;
  count: number;
  entryIds: string[];
  days: string;
}

export interface PlanCandidates {
  recipes: PlanCandidate[];
  oneOffs: PlanOneOffCandidate[];
}

export const MAX_SHOPPING_PORTIONS = 100;
