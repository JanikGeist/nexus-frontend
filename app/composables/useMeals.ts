// Data layer for the nexus-meals service (/api/meals/*).
// Thin $fetch wrappers, same-origin cookie auth (no tokens). A 401 means the
// session is gone, so it goes to /login like the other live composables.
import type {
  AddShoppingItemDto,
  AdminIngredient,
  AdminIngredientPage,
  IngredientHit,
  IngredientSearch,
  IngredientUsage,
  MealSlot,
  MealSlotList,
  CreateEntryDto,
  PlanCandidates,
  PlanEntry,
  SuggestionList,
  UpdateEntryDto,
  WeekPlan,
  WeekSlot,
  PrivateIngredient,
  Recipe,
  RecipePage,
  RecipeQuery,
  ShoppingLine,
  ShoppingList,
  SaveRecipeDto,
  Unit,
} from "./meals.types";
import type { UnitCode } from "~/utils/mealUnits";

const api = $fetch.create({
  baseURL: "/api/meals",
  async onResponseError({ response }) {
    if (response.status === 401) await navigateTo("/login");
  },
});

export function useMeals() {
  // The unit list never changes at runtime: fetch it once per app.
  const units = useState<Unit[]>("meals-units", () => []);

  // ── Recipes ────────────────────────────────────────────────────────────────
  const listRecipes = (query: RecipeQuery = {}) =>
    api<RecipePage>("/recipes", { query });
  const getRecipe = (id: string) => api<Recipe>(`/recipes/${id}`);
  const createRecipe = (dto: SaveRecipeDto) =>
    api<Recipe>("/recipes", { method: "POST", body: dto });
  const updateRecipe = (id: string, dto: SaveRecipeDto) =>
    api<Recipe>(`/recipes/${id}`, { method: "PUT", body: dto });
  const deleteRecipe = (id: string) =>
    api(`/recipes/${id}`, { method: "DELETE" });
  const duplicateRecipe = (id: string) =>
    api<Recipe>(`/recipes/${id}/duplicate`, { method: "POST" });

  // ── Ingredients ────────────────────────────────────────────────────────────
  const searchIngredients = (query: IngredientSearch = {}) =>
    api<IngredientHit[]>("/ingredients", { query });
  const myIngredients = () => api<PrivateIngredient[]>("/ingredients/mine");
  const createIngredient = (dto: {
    name: string;
    defaultUnit?: UnitCode | null;
  }) => api<PrivateIngredient>("/ingredients", { method: "POST", body: dto });
  const updateIngredient = (
    id: string,
    dto: { name?: string; defaultUnit?: UnitCode | null },
  ) =>
    api<PrivateIngredient>(`/ingredients/${id}`, {
      method: "PATCH",
      body: dto,
    });
  const ingredientUsage = (id: string) =>
    api<IngredientUsage[]>(`/ingredients/${id}/usage`);
  const deleteIngredient = (id: string) =>
    api<{ removedFromRecipes: number }>(`/ingredients/${id}`, {
      method: "DELETE",
    });
  const replaceIngredient = (id: string, globalIngredientId: string) =>
    api<{ updatedRecipes: number }>(`/ingredients/${id}/replace`, {
      method: "POST",
      body: { globalIngredientId },
    });

  // ── Admin catalog (ROLE_ADMIN) ─────────────────────────────────────────────
  const adminListIngredients = (
    query: { q?: string; page?: number; pageSize?: number } = {},
  ) => api<AdminIngredientPage>("/admin/ingredients", { query });
  const adminCreateIngredient = (dto: {
    nameDe: string;
    nameEn: string;
    defaultUnit?: UnitCode | null;
  }) =>
    api<AdminIngredient>("/admin/ingredients", { method: "POST", body: dto });
  const adminUpdateIngredient = (
    id: string,
    dto: { nameDe?: string; nameEn?: string; defaultUnit?: UnitCode | null },
  ) =>
    api<AdminIngredient>(`/admin/ingredients/${id}`, {
      method: "PATCH",
      body: dto,
    });

  // ── Meal slots (Settings) ──────────────────────────────────────────────────
  const listSlots = () => api<MealSlotList>("/settings/slots");
  const createSlot = (dto: { name: string; kcalTarget: number }) =>
    api<MealSlot>("/settings/slots", { method: "POST", body: dto });
  const updateSlot = (
    id: string,
    dto: { name?: string; kcalTarget?: number },
  ) => api<MealSlot>(`/settings/slots/${id}`, { method: "PATCH", body: dto });
  const deleteSlot = (id: string) =>
    api(`/settings/slots/${id}`, { method: "DELETE" });
  const reorderSlots = (ids: string[]) =>
    api<MealSlotList>("/settings/slots/order", {
      method: "PUT",
      body: { ids },
    });

  // ── Week plan ──────────────────────────────────────────────────────────────
  const weekPath = (y: number, w: number) => `/plan/weeks/${y}/${w}`;
  const getWeek = (y: number, w: number) => api<WeekPlan>(weekPath(y, w));
  const materializeWeek = (y: number, w: number) =>
    api<WeekPlan>(weekPath(y, w), { method: "PUT" });
  const addWeekSlot = (
    y: number,
    w: number,
    dto: { name: string; kcalTarget: number },
  ) => api<WeekSlot>(`${weekPath(y, w)}/slots`, { method: "POST", body: dto });
  const updateWeekSlot = (
    id: string,
    dto: { name?: string; kcalTarget?: number },
  ) => api<WeekSlot>(`/plan/week-slots/${id}`, { method: "PATCH", body: dto });
  const deleteWeekSlot = (id: string, force = false) =>
    api(`/plan/week-slots/${id}`, {
      method: "DELETE",
      query: force ? { force: "true" } : {},
    });
  const reorderWeekSlots = (y: number, w: number, ids: string[]) =>
    api<WeekPlan>(`${weekPath(y, w)}/slots/order`, {
      method: "PUT",
      body: { ids },
    });
  const clearEntries = (y: number, w: number, day?: number) =>
    api<{ removed: number }>(`${weekPath(y, w)}/entries`, {
      method: "DELETE",
      query: day ? { day } : {},
    });
  const createEntry = (dto: CreateEntryDto) =>
    api<PlanEntry>("/plan/entries", { method: "POST", body: dto });
  const updateEntry = (id: string, dto: UpdateEntryDto) =>
    api<PlanEntry>(`/plan/entries/${id}`, { method: "PATCH", body: dto });
  const deleteEntry = (id: string) =>
    api(`/plan/entries/${id}`, { method: "DELETE" });
  const getSuggestions = (
    y: number,
    w: number,
    day: number,
    slotPosition: number,
  ) =>
    api<SuggestionList>(`${weekPath(y, w)}/suggestions`, {
      query: { day, slotPosition },
    });
  const recipePlanUsage = (id: string) =>
    api<{ entries: number }>(`/recipes/${id}/plan-usage`);

  // ── Shopping list ──────────────────────────────────────────────────────────
  const getShopping = () => api<ShoppingList>("/shopping");
  const addShoppingItem = (dto: AddShoppingItemDto) =>
    api<ShoppingLine>("/shopping/items", { method: "POST", body: dto });
  const updateShoppingLine = (
    id: string,
    dto: {
      ticked?: boolean;
      amount?: string | null;
      unit?: UnitCode | null;
      text?: string;
    },
  ) =>
    api<ShoppingLine>(`/shopping/lines/${id}`, { method: "PATCH", body: dto });
  const deleteShoppingLine = (id: string) =>
    api(`/shopping/lines/${id}`, { method: "DELETE" });
  const removeTickedLines = () =>
    api<{ removed: number }>("/shopping/remove-ticked", { method: "POST" });
  const planCandidates = (isoYear: number, isoWeek: number, days: number[]) =>
    api<PlanCandidates>("/shopping/plan-candidates", {
      query: { isoYear, isoWeek, days: days.join(",") },
    });
  const addFromPlan = (
    entryIds: string[],
    portions: { recipeId: string; portions: number }[],
  ) =>
    api<{ linesAdded: number; linesMerged: number }>(
      "/shopping/add-from-plan",
      { method: "POST", body: { entryIds, portions } },
    );
  const clearShopping = () =>
    api<{ removed: number }>("/shopping/lines", { method: "DELETE" });

  // ── Units ──────────────────────────────────────────────────────────────────
  async function ensureUnits(): Promise<Unit[]> {
    if (units.value.length === 0) units.value = await api<Unit[]>("/units");
    return units.value;
  }

  return {
    units,
    listRecipes,
    getRecipe,
    createRecipe,
    updateRecipe,
    deleteRecipe,
    duplicateRecipe,
    searchIngredients,
    myIngredients,
    createIngredient,
    updateIngredient,
    ingredientUsage,
    deleteIngredient,
    replaceIngredient,
    adminListIngredients,
    adminCreateIngredient,
    adminUpdateIngredient,
    listSlots,
    createSlot,
    updateSlot,
    deleteSlot,
    reorderSlots,
    getWeek,
    materializeWeek,
    addWeekSlot,
    updateWeekSlot,
    deleteWeekSlot,
    reorderWeekSlots,
    clearEntries,
    createEntry,
    updateEntry,
    deleteEntry,
    recipePlanUsage,
    getSuggestions,
    getShopping,
    addShoppingItem,
    updateShoppingLine,
    deleteShoppingLine,
    removeTickedLines,
    clearShopping,
    planCandidates,
    addFromPlan,
    ensureUnits,
  };
}
