<script setup lang="ts">
// One line of the shopping list, built for the shop: the whole row ticks,
// the chevron shows where the amount comes from, the menu edits or deletes.
import type { DropdownMenuItem } from '@nuxt/ui'
import type { ShoppingLine, ShoppingLineSource } from '~/composables/meals.types'
import { formatAmount, unitLabel } from '~/utils/mealUnits'

const props = defineProps<{ line: ShoppingLine }>()
const emit = defineEmits<{ toggle: [], edit: [], remove: [] }>()

const expanded = ref(false)

const amount = computed(() =>
  props.line.quantity ? `${formatAmount(props.line.quantity)} ${unitLabel(props.line.unit)}` : '')

function sourceText(s: ShoppingLineSource): string {
  const what = s.quantity ? `${formatAmount(s.quantity)} ${unitLabel(s.unit)}` : 'no amount'
  if (s.kind === 'OWN') return `${what} · added by you`
  const portions = s.portions ? `, ${s.portions} ${s.portions === 1 ? 'portion' : 'portions'}` : ''
  const days = s.days ? ` (${s.days})` : ''
  return `${what} · ${s.recipeTitle ?? 'Recipe'}${portions}${days}`
}

const menu = computed<DropdownMenuItem[][]>(() => [[
  ...(props.line.isOwnItem
    ? [{ label: props.line.ingredientId ? 'Edit amount' : 'Edit text', icon: 'i-lucide-pencil', onSelect: () => emit('edit') }]
    : []),
  { label: 'Remove', icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => emit('remove') },
]])
</script>

<template>
  <li class="border-b border-gray-100 dark:border-gray-800" :data-line="line.id" :data-ticked="line.ticked">
    <div class="flex items-center gap-1">
      <button
        type="button"
        class="flex-1 min-w-0 flex items-center gap-3 py-3 pl-1 text-left"
        role="checkbox"
        :aria-checked="line.ticked"
        :aria-label="`${line.name} ${amount}`.trim()"
        data-toggle
        @click="emit('toggle')"
      >
        <span
          class="shrink-0 flex items-center justify-center w-6 h-6 rounded-full border-2 transition-colors"
          :class="line.ticked ? 'bg-primary-500 border-primary-500 text-white' : 'border-gray-300 dark:border-gray-600'"
        >
          <UIcon v-if="line.ticked" name="i-lucide-check" class="w-4 h-4" />
        </span>
        <span class="flex-1 min-w-0 flex items-baseline justify-between gap-3">
          <span
            class="break-words"
            :class="line.ticked ? 'line-through text-gray-400 dark:text-gray-500' : 'font-medium'"
          >{{ line.name }}</span>
          <span
            v-if="amount"
            class="shrink-0 tabular-nums"
            :class="line.ticked ? 'text-gray-400 dark:text-gray-500' : 'text-gray-600 dark:text-gray-300'"
          >{{ amount }}</span>
        </span>
      </button>
      <UButton
        v-if="line.sources.length > 0 && line.ingredientId"
        :icon="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        color="neutral"
        variant="ghost"
        size="sm"
        :aria-label="expanded ? 'Hide where it comes from' : 'Show where it comes from'"
        :aria-expanded="expanded"
        data-expand
        @click="expanded = !expanded"
      />
      <UDropdownMenu :items="menu" :content="{ align: 'end' }">
        <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="sm" :aria-label="`Actions for ${line.name}`" />
      </UDropdownMenu>
    </div>
    <ul v-if="expanded" class="pb-3 pl-10 pr-2 space-y-0.5 text-sm text-gray-500" data-sources>
      <li v-for="(s, i) in line.sources" :key="i">
        {{ sourceText(s) }}
      </li>
    </ul>
  </li>
</template>
