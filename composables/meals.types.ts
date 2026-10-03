// Wire types of the nexus-meals API (/api/meals/*). Amounts are decimal
// strings ("0.5", "250"); dates are ISO strings.
import type { UnitCode } from '~/utils/mealUnits'

export type IngredientScope = 'GLOBAL' | 'PRIVATE'

export interface RecipeLine {
  ingredientId: string
  name: string
  scope: IngredientScope
  amount: string | null
  unit: UnitCode | null
  note: string | null
}

export interface Recipe {
  id: string
  title: string
  descriptionMd: string | null
  basePortions: number
  kcalPerPortion: number
  timeMinutes: number | null
  /** The cover's file in the owner's Files; sent back on save to keep it. */
  imageFileId: string | null
  imageUrl: string | null
  thumbnailUrl: string | null
  ingredients: RecipeLine[]
  steps: string[]
  createdAt: string
  updatedAt: string
}

export interface RecipeSummary {
  id: string
  title: string
  kcalPerPortion: number
  basePortions: number
  timeMinutes: number | null
  /** The description as plain text, shortened for a card. */
  excerpt: string | null
  thumbnailUrl: string | null
  updatedAt: string
}

export interface RecipePage {
  items: RecipeSummary[]
  total: number
  page: number
  pageSize: number
}

export type RecipeSort = 'updated' | 'title'

export interface RecipeQuery {
  q?: string
  sort?: RecipeSort
  page?: number
  pageSize?: number
}

export interface SaveRecipeLine {
  ingredientId: string
  amount?: string | null
  unit?: UnitCode | null
  note?: string | null
}

export interface SaveRecipeDto {
  title: string
  descriptionMd?: string | null
  basePortions: number
  kcalPerPortion: number
  timeMinutes?: number | null
  /** Omitted or null: no cover (PUT replaces the whole recipe). */
  imageFileId?: string | null
  ingredients?: SaveRecipeLine[]
  steps?: string[]
}

export interface Unit {
  code: UnitCode
  dimension: 'MASS' | 'VOLUME' | null
}

export interface IngredientHit {
  id: string
  name: string
  scope: IngredientScope
  defaultUnit: UnitCode | null
  nameDe?: string
  nameEn?: string
}

/** What the ingredient picker holds for a recipe line. */
export interface PickedIngredient {
  id: string
  name: string
  scope: IngredientScope
  defaultUnit: UnitCode | null
}

export interface IngredientSearch {
  q?: string
  scope?: 'all' | 'global' | 'private'
  limit?: number
}

export interface PrivateIngredient {
  id: string
  name: string
  defaultUnit: UnitCode | null
  usageCount: number
}

export interface IngredientUsage {
  recipeId: string
  title: string
}

export interface AdminIngredient {
  id: string
  nameDe: string | null
  nameEn: string | null
  defaultUnit: UnitCode | null
  source: string | null
  sourceCode: string | null
  sourceVersion: string | null
  usageCount: number
}

export interface AdminIngredientPage {
  items: AdminIngredient[]
  total: number
  page: number
  pageSize: number
}

// ── Meal slots (Settings) ────────────────────────────────────────────────────

/** One of the user's meals (Breakfast, Lunch, …) with its kcal target. */
export interface MealSlot {
  id: string
  name: string
  kcalTarget: number
  position: number
}

export interface MealSlotList {
  slots: MealSlot[]
  /** Sum of the targets: the budget of every day. */
  dayTargetKcal: number
}

export const MAX_MEAL_SLOTS = 8
export const SLOT_NAME_MAX_LENGTH = 40
export const SLOT_KCAL_MAX = 5000
