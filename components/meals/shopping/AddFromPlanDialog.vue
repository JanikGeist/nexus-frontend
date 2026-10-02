<script setup lang="ts">
// "Add to shopping list" from the week plan: pick days, see the recipes
// planned in them with their planned portions, change the portions per
// recipe (more = cook the whole pot, 0 = leftovers), and add. One-offs go on
// the list as custom items ("Apple (2×)"). Recipes that
// were all added before start unchecked with a note; they can be ticked on
// purpose. The plan view itself shows no marker (decided 2026-10-02).
import type { PlanCandidate, PlanOneOffCandidate, WeekPlan } from '~/composables/meals.types'
import { MAX_SHOPPING_PORTIONS } from '~/composables/meals.types'
import { extractMessage } from '~/composables/useTodos'
import { DAY_SHORT } from '~/utils/isoWeek'

const props = defineProps<{ week: WeekPlan, today: string }>()
const open = defineModel<boolean>('open', { required: true })

const { planCandidates, addFromPlan } = useMeals()
const toast = useToast()

const days = ref<number[]>([])
const recipes = ref<PlanCandidate[]>([])
const oneOffs = ref<PlanOneOffCandidate[]>([])
/** One-offs chosen to add, by name. */
const oneOffInclude = ref<Record<string, boolean>>({})
const loading = ref(false)
const busy = ref(false)

interface Row { include: boolean, portions: number }
const rows = ref<Record<string, Row>>({})

const allAdded = (c: PlanCandidate | PlanOneOffCandidate) => c.entryIds.length > 0 && c.alreadyAddedEntryIds.length === c.entryIds.length

let seq = 0
async function load() {
  const mine = ++seq
  if (days.value.length === 0) {
    recipes.value = []
    oneOffs.value = []
    return
  }
  loading.value = true
  try {
    const c = await planCandidates(props.week.isoYear, props.week.isoWeek, [...days.value].sort())
    if (mine !== seq) return
    for (const r of c.recipes) {
      rows.value[r.recipeId] ??= { include: !allAdded(r), portions: r.plannedPortions }
    }
    for (const o of c.oneOffs) oneOffInclude.value[o.name] ??= !allAdded(o)
    recipes.value = c.recipes
    oneOffs.value = c.oneOffs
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
  oneOffInclude.value = {}
  recipes.value = []
  oneOffs.value = []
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
const chosenOneOffs = computed(() => oneOffs.value.filter((o) => oneOffInclude.value[o.name]))
const chosenCount = computed(() => chosen.value.length + chosenOneOffs.value.length)

const itemsLabel = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`

/** Merged contributions raise amounts of lines already on the list; say so. */
function resultText(added: number, merged: number): string {
  if (added === 0 && merged === 0) return 'Nothing to buy; the meals count as added.'
  if (merged === 0) return `${itemsLabel(added)} added.`
  if (added === 0) return `Amounts of ${itemsLabel(merged)} on the list went up.`
  return `${itemsLabel(added)} added; amounts of ${merged} more on the list went up.`
}

async function confirm() {
  if (chosenCount.value === 0) return
  busy.value = true
  try {
    const { linesAdded, linesMerged } = await addFromPlan(
      [...chosen.value.flatMap((r) => r.entryIds), ...chosenOneOffs.value.flatMap((o) => o.entryIds)],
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
      <p v-else-if="recipes.length === 0 && oneOffs.length === 0" class="text-sm text-gray-500 py-4 text-center" data-no-recipes>
        Nothing planned on these days.
      </p>
      <ul v-if="shown.length > 0" class="divide-y divide-gray-100 dark:divide-gray-800" data-candidates>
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
      <template v-if="oneOffs.length > 0 && days.length > 0">
        <p class="text-xs font-medium text-gray-500 mt-4 mb-1">
          One-offs, added as custom items
        </p>
        <ul class="divide-y divide-gray-100 dark:divide-gray-800" data-one-offs>
          <li v-for="o in oneOffs" :key="o.name" class="py-2.5 flex items-center gap-3" data-one-off>
            <UCheckbox v-model="oneOffInclude[o.name]" :aria-label="`Add ${o.name}`" />
            <div class="flex-1 min-w-0" :class="{ 'opacity-60': !oneOffInclude[o.name] }">
              <p class="font-medium truncate">
                {{ o.count > 1 ? `${o.name} (${o.count}×)` : o.name }}
              </p>
              <p class="text-xs text-gray-500">
                {{ o.days }}
              </p>
              <p v-if="o.alreadyAddedEntryIds.length > 0" class="text-xs text-amber-700 dark:text-amber-300" data-already-added>
                {{ allAdded(o) ? 'Already added' : `${o.alreadyAddedEntryIds.length} of ${o.entryIds.length} already added` }}
              </p>
            </div>
          </li>
        </ul>
      </template>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton variant="ghost" :disabled="busy" @click="open = false">
          Cancel
        </UButton>
        <UButton icon="i-lucide-shopping-cart" :loading="busy" :disabled="chosenCount === 0" data-confirm-add @click="confirm">
          Add{{ chosenCount > 0 ? ` (${chosenCount})` : '' }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
