<script setup lang="ts">
// Global ingredient catalog (ROLE_ADMIN). The middleware only spares
// non-admins a page they can't use; nexus-meals' AdminGuard is the boundary.
import { apiErrorMessage } from "~/utils/apiError";
import type {
  AdminIngredient,
  AdminIngredientPage,
} from "~/composables/meals.types";
import type { UnitCode } from "~/utils/mealUnits";

definePageMeta({ middleware: ["admin"] });

const PAGE_SIZE = 50;

const {
  adminListIngredients,
  adminCreateIngredient,
  adminUpdateIngredient,
  units,
  ensureUnits,
} = useMeals();
const toast = useToast();

const q = ref("");
const page = ref(1);
const result = ref<AdminIngredientPage | null>(null);
const loading = ref(true);

async function load() {
  loading.value = true;
  try {
    result.value = await adminListIngredients({
      q: q.value.trim() || undefined,
      page: page.value,
      pageSize: PAGE_SIZE,
    });
  } catch (err: unknown) {
    toast.add({
      title: "Could not load the catalog",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}

let debounce: ReturnType<typeof setTimeout> | undefined;
watch(q, () => {
  clearTimeout(debounce);
  debounce = setTimeout(() => {
    page.value = 1;
    load();
  }, 300);
});
watch(page, load);
onMounted(() => {
  load();
  ensureUnits().catch(() => {});
});
onBeforeUnmount(() => clearTimeout(debounce));

const unitItems = computed(() => [
  { label: "—", value: NO_UNIT },
  ...units.value.map((u) => ({ label: unitLabel(u.code), value: u.code })),
]);

// ── Create / edit modal ──────────────────────────────────────────────────────
const modalOpen = ref(false);
const editing = ref<AdminIngredient | null>(null);
const form = ref({ nameDe: "", nameEn: "", defaultUnit: NO_UNIT as string });
const formErrors = ref<{ nameDe?: string; nameEn?: string; form?: string }>({});
const saving = ref(false);

function openCreate() {
  editing.value = null;
  form.value = { nameDe: "", nameEn: "", defaultUnit: NO_UNIT };
  formErrors.value = {};
  modalOpen.value = true;
}

function openEdit(item: AdminIngredient) {
  editing.value = item;
  form.value = {
    nameDe: item.nameDe ?? "",
    nameEn: item.nameEn ?? "",
    defaultUnit: item.defaultUnit ?? NO_UNIT,
  };
  formErrors.value = {};
  modalOpen.value = true;
}

function closeModal() {
  modalOpen.value = false;
}

async function save() {
  const nameDe = form.value.nameDe.trim();
  const nameEn = form.value.nameEn.trim();
  formErrors.value = {
    ...(nameDe ? {} : { nameDe: "Required." }),
    ...(nameEn ? {} : { nameEn: "Required." }),
  };
  if (!nameDe || !nameEn) return;
  const defaultUnit =
    form.value.defaultUnit === NO_UNIT
      ? null
      : (form.value.defaultUnit as UnitCode);
  saving.value = true;
  try {
    if (editing.value) {
      await adminUpdateIngredient(editing.value.id, {
        nameDe,
        nameEn,
        defaultUnit,
      });
      toast.add({ title: "Ingredient saved", color: "success" });
    } else {
      await adminCreateIngredient({ nameDe, nameEn, defaultUnit });
      toast.add({ title: "Ingredient added to the catalog", color: "success" });
    }
    modalOpen.value = false;
    await load();
  } catch (err: unknown) {
    formErrors.value =
      (err as { statusCode?: number }).statusCode === 409
        ? { form: "A catalog ingredient already has one of these names." }
        : { form: apiErrorMessage(err) };
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div>
    <UButton
      to="/admin"
      icon="i-lucide-arrow-left"
      variant="ghost"
      size="sm"
      class="mb-4"
    >
      Admin
    </UButton>
    <div class="flex items-center justify-between gap-4 mb-6 flex-wrap">
      <div>
        <h1 class="text-2xl font-bold">Ingredient catalog</h1>
        <p class="text-sm text-gray-500">
          Global ingredients everyone can use in recipes. Users' own ingredients
          are not shown here.
        </p>
      </div>
      <UButton icon="i-lucide-plus" @click="openCreate">
        New ingredient
      </UButton>
    </div>

    <UInput
      v-model="q"
      icon="i-lucide-search"
      placeholder="Search German or English names"
      class="w-full sm:w-96 mb-4"
    />

    <div v-if="loading && !result" class="flex justify-center py-12">
      <UIcon
        name="i-lucide-loader-circle"
        class="animate-spin text-2xl text-gray-400"
      />
    </div>

    <template v-else-if="result">
      <div class="overflow-x-auto" :class="{ 'opacity-60': loading }">
        <table class="w-full text-sm">
          <thead
            class="text-left text-gray-500 border-b border-gray-200 dark:border-gray-800"
          >
            <tr>
              <th class="py-2 pr-3 font-medium">German</th>
              <th class="py-2 pr-3 font-medium">English</th>
              <th class="py-2 pr-3 font-medium">Unit</th>
              <th class="py-2 pr-3 font-medium">BLS code</th>
              <th class="py-2 pr-3 font-medium text-right">Recipes</th>
              <th class="py-2" />
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100 dark:divide-gray-800">
            <tr v-for="item in result.items" :key="item.id" data-catalog-row>
              <td class="py-2 pr-3">
                {{ item.nameDe }}
              </td>
              <td class="py-2 pr-3">
                {{ item.nameEn }}
              </td>
              <td class="py-2 pr-3 text-gray-500">
                {{ unitLabel(item.defaultUnit) || "—" }}
              </td>
              <td class="py-2 pr-3 font-mono text-xs text-gray-500">
                <template v-if="item.sourceCode">
                  {{ item.sourceCode }}
                  <span class="text-gray-400"
                    >({{ item.source }} {{ item.sourceVersion }})</span
                  >
                </template>
                <template v-else> — </template>
              </td>
              <td class="py-2 pr-3 text-right tabular-nums">
                {{ item.usageCount }}
              </td>
              <td class="py-2 text-right">
                <UButton
                  icon="i-lucide-pencil"
                  variant="ghost"
                  size="xs"
                  :aria-label="`Edit ${item.nameEn}`"
                  @click="openEdit(item)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p
        v-if="result.items.length === 0"
        class="text-sm text-gray-500 py-6 text-center"
      >
        No catalog ingredient matches.
      </p>
      <div class="flex items-center justify-between gap-4 mt-4 flex-wrap">
        <p class="text-sm text-gray-500">{{ result.total }} ingredients</p>
        <UPagination
          v-if="result.total > PAGE_SIZE"
          v-model:page="page"
          :total="result.total"
          :items-per-page="PAGE_SIZE"
        />
      </div>
    </template>

    <MealsBlsCredit class="mt-6" />

    <UModal
      v-model:open="modalOpen"
      :title="editing ? 'Edit catalog ingredient' : 'New catalog ingredient'"
    >
      <template #body>
        <div class="space-y-4">
          <UAlert
            v-if="formErrors.form"
            color="error"
            variant="subtle"
            :description="formErrors.form"
          />
          <UFormField label="German name" required :error="formErrors.nameDe">
            <UInput
              v-model="form.nameDe"
              :maxlength="120"
              class="w-full"
              autofocus
            />
          </UFormField>
          <UFormField label="English name" required :error="formErrors.nameEn">
            <UInput v-model="form.nameEn" :maxlength="120" class="w-full" />
          </UFormField>
          <UFormField label="Default unit">
            <USelect
              v-model="form.defaultUnit"
              :items="unitItems"
              class="w-full"
            />
          </UFormField>
          <p v-if="editing?.sourceCode" class="text-xs text-gray-500">
            Linked to BLS {{ editing.sourceVersion }} code
            {{ editing.sourceCode }}. Your edits are kept when the catalog is
            re-seeded.
          </p>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton variant="ghost" :disabled="saving" @click="closeModal">
            Cancel
          </UButton>
          <UButton :loading="saving" @click="save">
            {{ editing ? "Save" : "Add" }}
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
