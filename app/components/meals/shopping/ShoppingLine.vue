<script setup lang="ts">
// One line of the shopping list, built for the shop: tapping the name ticks
// it, tapping the amount of an own item edits it in place (Enter or leaving
// the field saves, Esc cancels), the chevron shows where the amount comes
// from, the menu removes it (and edits a free-text item).
import type { DropdownMenuItem } from "@nuxt/ui";
import type {
  ShoppingLine,
  ShoppingLineSource,
} from "~/composables/meals.types";
import { formatAmount, unitLabel, type UnitCode } from "~/utils/mealUnits";
import { NO_UNIT, parseAmount } from "~/utils/recipeForm";

const props = defineProps<{
  line: ShoppingLine;
  /** Unit codes for the inline editor. */
  units: UnitCode[];
  /** Saves a new amount (null = none); resolves to an error message or null. */
  saveAmount: (
    amount: string | null,
    unit: UnitCode | null,
  ) => Promise<string | null>;
}>();
const emit = defineEmits<{ toggle: []; editText: []; remove: [] }>();

const expanded = ref(false);

const amount = computed(() =>
  props.line.quantity
    ? `${formatAmount(props.line.quantity)} ${unitLabel(props.line.unit)}`
    : "",
);

/** Own ingredient items: the amount is theirs to change. Plan lines are sums. */
const amountEditable = computed(
  () => props.line.isOwnItem && props.line.ingredientId !== null,
);

function sourceText(s: ShoppingLineSource): string {
  const what = s.quantity
    ? `${formatAmount(s.quantity)} ${unitLabel(s.unit)}`
    : "no amount";
  if (s.kind === "OWN") return `${what} · added by you`;
  const portions = s.portions
    ? `, ${s.portions} ${s.portions === 1 ? "portion" : "portions"}`
    : "";
  const days = s.days ? ` (${s.days})` : "";
  return `${what} · ${s.recipeTitle ?? "Recipe"}${portions}${days}`;
}

const menu = computed<DropdownMenuItem[][]>(() => [
  [
    ...(props.line.ingredientId === null
      ? [
          {
            label: "Edit text",
            icon: "i-lucide-pencil",
            onSelect: () => emit("editText"),
          },
        ]
      : []),
    {
      label: "Remove",
      icon: "i-lucide-trash-2",
      color: "error" as const,
      onSelect: () => emit("remove"),
    },
  ],
]);

// ── Inline amount editor ─────────────────────────────────────────────────────
const editing = ref(false);
const draftAmount = ref("");
const draftUnit = ref<string>(NO_UNIT);
const error = ref("");
const saving = ref(false);
const editor = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);

async function startEdit() {
  draftAmount.value = props.line.quantity?.replace(".", ",") ?? "";
  draftUnit.value = props.line.unit ?? NO_UNIT;
  error.value = "";
  editing.value = true;
  await nextTick();
  input.value?.focus();
  input.value?.select();
}

function cancel() {
  editing.value = false;
  error.value = "";
}

async function commit() {
  if (!editing.value || saving.value) return;
  const raw = draftAmount.value.trim();
  let next: { amount: string | null; unit: UnitCode | null };
  if (raw === "") {
    next = { amount: null, unit: null };
  } else {
    const parsed = parseAmount(raw);
    if (!parsed) {
      error.value = "An amount above 0, at most 3 decimals.";
      return;
    }
    if (draftUnit.value === NO_UNIT) {
      error.value = "Choose a unit.";
      return;
    }
    next = { amount: parsed, unit: draftUnit.value as UnitCode };
  }
  const unchanged =
    next.amount === props.line.quantity &&
    next.unit === (next.amount ? props.line.unit : null);
  if (unchanged) return cancel();
  saving.value = true;
  const failure = await props.saveAmount(next.amount, next.unit);
  saving.value = false;
  if (failure) {
    error.value = failure;
    return;
  }
  editing.value = false;
}

/** Leaving the editor (input and unit) saves; moving between the two doesn't. */
function onFocusOut() {
  setTimeout(() => {
    if (editing.value && !editor.value?.contains(document.activeElement))
      commit();
  }, 0);
}
</script>

<template>
  <li
    class="border-b border-gray-100 dark:border-gray-800"
    :data-line="line.id"
    :data-ticked="line.ticked"
  >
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
          :class="
            line.ticked
              ? 'bg-primary-500 border-primary-500 text-white'
              : 'border-gray-300 dark:border-gray-600'
          "
        >
          <UIcon v-if="line.ticked" name="i-lucide-check" class="w-4 h-4" />
        </span>
        <span
          class="flex-1 min-w-0 break-words"
          :class="
            line.ticked
              ? 'line-through text-gray-400 dark:text-gray-500'
              : 'font-medium'
          "
          >{{ line.name }}</span
        >
      </button>

      <div
        v-if="editing"
        ref="editor"
        class="flex items-center gap-1 shrink-0"
        data-amount-editor
        @focusout="onFocusOut"
      >
        <input
          ref="input"
          v-model="draftAmount"
          inputmode="decimal"
          class="w-20 rounded-md border px-2 py-1.5 text-sm text-right tabular-nums bg-white dark:bg-gray-900 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary focus:ring-2 focus:ring-inset focus:ring-primary"
          :class="
            error ? 'border-red-500' : 'border-gray-300 dark:border-gray-700'
          "
          aria-label="Amount"
          :disabled="saving"
          @keydown.enter.prevent="commit"
          @keydown.esc.prevent="cancel"
        />
        <select
          v-model="draftUnit"
          class="rounded-md border border-gray-300 dark:border-gray-700 px-1.5 py-1.5 text-sm bg-white dark:bg-gray-900 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary focus:ring-2 focus:ring-inset focus:ring-primary"
          aria-label="Unit"
          :disabled="saving"
          @keydown.enter.prevent="commit"
          @keydown.esc.prevent="cancel"
        >
          <option :value="NO_UNIT">—</option>
          <option v-for="u in units" :key="u" :value="u">
            {{ unitLabel(u) }}
          </option>
        </select>
      </div>
      <button
        v-else-if="amountEditable"
        type="button"
        class="shrink-0 px-2 py-3 rounded-md tabular-nums hover:bg-gray-100 dark:hover:bg-gray-800"
        :class="
          amount
            ? line.ticked
              ? 'text-gray-400 dark:text-gray-500'
              : 'text-gray-600 dark:text-gray-300'
            : 'text-sm text-gray-400 dark:text-gray-500'
        "
        :aria-label="
          amount
            ? `Change amount of ${line.name}`
            : `Add an amount to ${line.name}`
        "
        data-amount
        @click="startEdit"
      >
        {{ amount || "Add amount" }}
      </button>
      <span
        v-else-if="amount"
        class="shrink-0 px-2 tabular-nums"
        :class="
          line.ticked
            ? 'text-gray-400 dark:text-gray-500'
            : 'text-gray-600 dark:text-gray-300'
        "
        >{{ amount }}</span
      >

      <UButton
        v-if="line.sources.length > 0 && line.ingredientId"
        :icon="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        color="neutral"
        variant="ghost"
        size="sm"
        :aria-label="
          expanded ? 'Hide where it comes from' : 'Show where it comes from'
        "
        :aria-expanded="expanded"
        data-expand
        @click="expanded = !expanded"
      />
      <UDropdownMenu :items="menu" :content="{ align: 'end' }">
        <UButton
          icon="i-lucide-ellipsis-vertical"
          color="neutral"
          variant="ghost"
          size="sm"
          :aria-label="`Actions for ${line.name}`"
        />
      </UDropdownMenu>
    </div>
    <p
      v-if="error"
      class="pb-2 pr-2 text-right text-sm text-red-600 dark:text-red-400"
      data-amount-error
    >
      {{ error }}
    </p>
    <ul
      v-if="expanded"
      class="pb-3 pl-10 pr-2 space-y-0.5 text-sm text-gray-500"
      data-sources
    >
      <li v-for="(s, i) in line.sources" :key="i">
        {{ sourceText(s) }}
      </li>
    </ul>
  </li>
</template>
