<script setup lang="ts">
// "Add to shopping list" from the week plan: pick days, see the recipes
// planned in them with their planned portions, change the portions per
// recipe (more = cook the whole pot, 0 = leftovers), and add. Recipes that
// were all added before start unchecked with a note; they can be ticked on
// purpose. The plan view itself shows no marker (decided 2026-10-02).
import type { PlanCandidate, WeekPlan } from '~/composables/meals.types'
import { MAX_SHOPPING_PORTIONS } from '~/composables/meals.types'
import { extractMessage } from '~/composables/useTodos'
import { DAY_SHORT } from '~/utils/isoWeek'

const props = defineProps<{ week: WeekPlan, today: string }>()
const open = defineModel<boolean>('open', { required: true })

const { planCandidates, addFromPlan } = useMeals()
const toast = useToast()

const days = ref<number[]>([])
const recipes = ref<PlanCandidate[]>([])
const oneOffCount = ref(0)
const loading = ref(false)
const busy = ref(false)

interface Row { include: boolean, portions: number }
const rows = ref<Record<string, Row>>({})

const allAdded = (c: PlanCandidate) => c.entryIds.length > 0 && c.alreadyAddedEntryIds.length === c.entryIds.length

let seq = 0
async function load() {
  const mine = ++seq
  if (days.value.length === 0) {
    recipes.value = []
    oneOffCount.value = 0
    return
  }
  loading.value = true
  try {
    const c = await planCandidates(props.week.isoYear, props.week.isoWeek, [...days.value].sort())
    if (mine !== seq) return
    for (const r of c.recipes) {
      rows.value[r.recipeId] ??= { include: !allAdded(r), portions: r.plannedPortions }
    }
    recipes.value = c.recipes
    oneOffCount.value = c.oneOffCount
  } catch (err: unknown) {
    toast.add({ title: 'Could not load the planned meals', description: extractMessage(err), color: 'error' })
  } finally {
    if (mine === seq) loading.value = false
  }
}

// Full screen on phones.
const fullscreen = ref(false)

// Default: the whole week, or today onwards when today is in it.
watch(open, (o) => {
  if (!o) return
  fullscreen.value = window.matchMedia('(max-width: 639px)').matches
  // Start fresh: an old list must never render against the cleared rows.
  rows.value = {}
  recipes.value = []
  oneOffCount.value = 0
  const todayIndex = props.week.days.indexOf(props.today)
  days.value = [1, 2, 3, 4, 5, 6, 7].filter((d) => todayIndex < 0 || d > todayIndex)
  load()
})

function toggleDay(d: number) {
  days.value = days.value.includes(d) ? days.value.filter((x) => x !== d) : [...days.value, d]
  load()
}

/** Recipes with their row state (rows are filled before a list is shown). */
const shown = computed(() => recipes.value.flatMap((r) => {
  const row = rows.value[r.recipeId]
  return row ? [{ r, row }] : []
}))
const chosen = computed(() => shown.value.filter((x) => x.row.include).map((x) => x.r))

const itemsLabel = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`

function resultText(added: number, merged: number): string {
  if (added === 0 && merged === 0) return 'Nothing to buy; the meals count as added.'
  if (merged === 0) return `${itemsLabel(added)} added.`
  if (added === 0) return `${itemsLabel(merged)} merged with what was already there.`
  return `${itemsLabel(added)} added, ${merged} merged with what was already there.`
}

async function confirm() {
  if (chosen.value.length === 0) return
  busy.value = true
  try {
    const { linesAdded, linesMerged } = await addFromPlan(
      chosen.value.flatMap((r) => r.entryIds),
      chosen.value.map((r) => ({ recipeId: r.recipeId, portions: rows.value[r.recipeId]!.portions })),
    )
    open.value = false
    toast.add({
      title: 'Added to the shopping list',
      description: resultText(linesAdded, linesMerged),
      color: 'success',
      actions: [{ label: 'Open list', icon: 'i-lucide-shopping-cart', onClick: () => { navigateTo('/meals/shopping') } }],
    })
  } catch (err: unknown) {
    toast.add({ title: 'Could not add to the list', description: extractMessage(err), color: 'error' })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Add to shopping list"
    description="Buy for what you cook: change the portions per recipe, or set 0 for leftovers."
    :fullscreen="fullscreen"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <div class="grid grid-cols-7 gap-1 mb-4" role="group" aria-label="Days">
        <button
          v-for="d in [1, 2, 3, 4, 5, 6, 7]"
          :key="d"
          type="button"
          class="rounded-md py-1.5 text-xs font-medium border transition-colors"
          :class="days.includes(d)
            ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-950/50 dark:text-primary-300'
            : 'border-gray-200 dark:border-gray-800 text-gray-500'"
          :aria-pressed="days.includes(d)"
          :data-day="d"
          @click="toggleDay(d)"
        >
          {{ DAY_SHORT[d - 1] }}
        </button>
      </div>

      <div v-if="loading && recipes.length === 0" class="flex justify-center py-6">
        <UIcon name="i-lucide-loader-circle" class="animate-spin text-xl text-gray-400" />
      </div>
      <p v-else-if="days.length === 0" class="text-sm text-gray-500 py-4 text-center">
        Pick at least one day.
      </p>
      <p v-else-if="recipes.length === 0" class="text-sm text-gray-500 py-4 text-center" data-no-recipes>
        No recipes planned on these days.
      </p>
      <ul v-else class="divide-y divide-gray-100 dark:divide-gray-800" data-candidates>
        <li v-for="{ r, row } in shown" :key="r.recipeId" class="py-2.5 flex items-center gap-3" data-candidate>
          <UCheckbox v-model="row.include" :aria-label="`Add ${r.title}`" />
          <div class="flex-1 min-w-0" :class="{ 'opacity-60': !row.include }">
            <p class="font-medium truncate">
              {{ r.title }}
            </p>
            <p class="text-xs text-gray-500">
              {{ r.days }} · planned {{ r.plannedPortions }} · recipe makes {{ r.basePortions }}
            </p>
            <p v-if="r.alreadyAddedEntryIds.length > 0" class="text-xs text-amber-700 dark:text-amber-300" data-already-added>
              {{ allAdded(r) ? 'Already added' : `${r.alreadyAddedEntryIds.length} of ${r.entryIds.length} already added` }}
            </p>
          </div>
          <UInputNumber
            v-model="row.portions"
            :min="0"
            :max="MAX_SHOPPING_PORTIONS"
            :step="1"
            size="sm"
            class="w-24"
            :disabled="!row.include"
            :aria-label="`Portions of ${r.title}`"
          />
        </li>
      </ul>
      <p v-if="oneOffCount > 0" class="text-xs text-gray-500 mt-3" data-one-offs>
        {{ oneOffCount }} one-off {{ oneOffCount === 1 ? 'item isn’t' : 'items aren’t' }} added; they have no ingredients.
      </p>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton variant="ghost" :disabled="busy" @click="open = false">
          Cancel
        </UButton>
        <UButton icon="i-lucide-shopping-cart" :loading="busy" :disabled="chosen.length === 0" data-confirm-add @click="confirm">
          Add {{ chosen.length > 0 ? `${chosen.length} ${chosen.length === 1 ? 'recipe' : 'recipes'}` : '' }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
