// Data layer for the nexus-meals service (/api/meals/*).
// Thin $fetch wrappers, same-origin cookie auth (no tokens). A 401 means the
// session is gone, so it goes to /login like the other live composables.
import type {
  AdminIngredient,
  AdminIngredientPage,
  IngredientHit,
  IngredientSearch,
  IngredientUsage,
  MealSlot,
  MealSlotList,
  PrivateIngredient,
  Recipe,
  RecipePage,
  RecipeQuery,
  SaveRecipeDto,
  Unit,
} from './meals.types'
import type { UnitCode } from '~/utils/mealUnits'

const api = $fetch.create({
  baseURL: '/api/meals',
  async onResponseError({ response }) {
    if (response.status === 401) await navigateTo('/login')
  },
})

export function useMeals() {
  // The unit list never changes at runtime: fetch it once per app.
  const units = useState<Unit[]>('meals-units', () => [])

  // ── Recipes ────────────────────────────────────────────────────────────────
  const listRecipes = (query: RecipeQuery = {}) => api<RecipePage>('/recipes', { query })
  const getRecipe = (id: string) => api<Recipe>(`/recipes/${id}`)
  const createRecipe = (dto: SaveRecipeDto) => api<Recipe>('/recipes', { method: 'POST', body: dto })
  const updateRecipe = (id: string, dto: SaveRecipeDto) =>
    api<Recipe>(`/recipes/${id}`, { method: 'PUT', body: dto })
  const deleteRecipe = (id: string) => api(`/recipes/${id}`, { method: 'DELETE' })
  const duplicateRecipe = (id: string) => api<Recipe>(`/recipes/${id}/duplicate`, { method: 'POST' })

  // ── Ingredients ────────────────────────────────────────────────────────────
  const searchIngredients = (query: IngredientSearch = {}) =>
    api<IngredientHit[]>('/ingredients', { query })
  const myIngredients = () => api<PrivateIngredient[]>('/ingredients/mine')
  const createIngredient = (dto: { name: string, defaultUnit?: UnitCode | null }) =>
    api<PrivateIngredient>('/ingredients', { method: 'POST', body: dto })
  const updateIngredient = (id: string, dto: { name?: string, defaultUnit?: UnitCode | null }) =>
    api<PrivateIngredient>(`/ingredients/${id}`, { method: 'PATCH', body: dto })
  const ingredientUsage = (id: string) => api<IngredientUsage[]>(`/ingredients/${id}/usage`)
  const deleteIngredient = (id: string) =>
    api<{ removedFromRecipes: number }>(`/ingredients/${id}`, { method: 'DELETE' })
  const replaceIngredient = (id: string, globalIngredientId: string) =>
    api<{ updatedRecipes: number }>(`/ingredients/${id}/replace`, {
      method: 'POST',
      body: { globalIngredientId },
    })

  // ── Admin catalog (ROLE_ADMIN) ─────────────────────────────────────────────
  const adminListIngredients = (query: { q?: string, page?: number, pageSize?: number } = {}) =>
    api<AdminIngredientPage>('/admin/ingredients', { query })
  const adminCreateIngredient = (dto: { nameDe: string, nameEn: string, defaultUnit?: UnitCode | null }) =>
    api<AdminIngredient>('/admin/ingredients', { method: 'POST', body: dto })
  const adminUpdateIngredient = (
    id: string,
    dto: { nameDe?: string, nameEn?: string, defaultUnit?: UnitCode | null },
  ) => api<AdminIngredient>(`/admin/ingredients/${id}`, { method: 'PATCH', body: dto })

  // ── Meal slots (Settings) ──────────────────────────────────────────────────
  const listSlots = () => api<MealSlotList>('/settings/slots')
  const createSlot = (dto: { name: string, kcalTarget: number }) =>
    api<MealSlot>('/settings/slots', { method: 'POST', body: dto })
  const updateSlot = (id: string, dto: { name?: string, kcalTarget?: number }) =>
    api<MealSlot>(`/settings/slots/${id}`, { method: 'PATCH', body: dto })
  const deleteSlot = (id: string) => api(`/settings/slots/${id}`, { method: 'DELETE' })
  const reorderSlots = (ids: string[]) =>
    api<MealSlotList>('/settings/slots/order', { method: 'PUT', body: { ids } })

  // ── Units ──────────────────────────────────────────────────────────────────
  async function ensureUnits(): Promise<Unit[]> {
    if (units.value.length === 0) units.value = await api<Unit[]>('/units')
    return units.value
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
    ensureUnits,
  }
}
