<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
definePageMeta({
  middleware: ["admin"],
});

interface ServiceEntryFull {
  id: number;
  slug: string;
  label: string;
  minRole: string;
  healthUrl: string | null;
  url: string | null;
  createdAt: string;
}

const toast = useToast();
const loading = ref(true);
const error = ref<string | null>(null);
const entries = ref<ServiceEntryFull[]>([]);

type HealthStatus = "unknown" | "ok" | "error";
const healthStatuses = ref<Record<string, HealthStatus>>({});

async function checkHealth(entry: ServiceEntryFull) {
  if (!entry.healthUrl) return;
  try {
    await $fetch(entry.healthUrl);
    healthStatuses.value[entry.slug] = "ok";
  } catch {
    healthStatuses.value[entry.slug] = "error";
  }
}

const showCreateModal = ref(false);
const editingEntry = ref<ServiceEntryFull | null>(null);
const saving = ref(false);

const form = ref({
  slug: "",
  label: "",
  minRole: "ROLE_USER",
  healthUrl: "",
  url: "",
});

function resetForm() {
  form.value = {
    slug: "",
    label: "",
    minRole: "ROLE_USER",
    healthUrl: "",
    url: "",
  };
}

async function fetchEntries() {
  loading.value = true;
  error.value = null;
  try {
    const data = await $fetch<{ items: ServiceEntryFull[] }>(
      "/api/user/service-entries",
    );
    entries.value = data.items;
    data.items.forEach(checkHealth);
  } catch (err: unknown) {
    error.value = apiErrorMessage(err, "Failed to load service entries");
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  resetForm();
  editingEntry.value = null;
  showCreateModal.value = true;
}

function openEdit(entry: ServiceEntryFull) {
  form.value = {
    slug: entry.slug,
    label: entry.label,
    minRole: entry.minRole,
    healthUrl: entry.healthUrl ?? "",
    url: entry.url ?? "",
  };
  editingEntry.value = entry;
  showCreateModal.value = true;
}

async function saveEntry() {
  saving.value = true;
  try {
    const body = {
      slug: form.value.slug,
      label: form.value.label,
      minRole: form.value.minRole,
      healthUrl: form.value.healthUrl || null,
      url: form.value.url || null,
    };
    if (editingEntry.value) {
      await $fetch(`/api/user/service-entries/${editingEntry.value.id}`, {
        method: "PATCH",
        body,
      });
      toast.add({ title: "Service entry updated", color: "success" });
    } else {
      await $fetch("/api/user/service-entries", {
        method: "POST",
        body,
      });
      toast.add({ title: "Service entry created", color: "success" });
    }
    showCreateModal.value = false;
    await fetchEntries();
  } catch (err: unknown) {
    error.value = apiErrorMessage(err, "Failed to save");
  } finally {
    saving.value = false;
  }
}

async function deleteEntry(entry: ServiceEntryFull) {
  if (!confirm(`Delete "${entry.label}"?`)) return;
  try {
    await $fetch(`/api/user/service-entries/${entry.id}`, { method: "DELETE" });
    toast.add({ title: "Service entry deleted", color: "success" });
    await fetchEntries();
  } catch (err: unknown) {
    error.value = apiErrorMessage(err, "Failed to delete");
  }
}

const columns = [
  { accessorKey: "slug", header: "Slug" },
  { accessorKey: "label", header: "Label" },
  { accessorKey: "minRole", header: "Min Role" },
  { accessorKey: "healthUrl", header: "Health URL" },
  { accessorKey: "url", header: "URL" },
  { id: "actions", header: "" },
];

onMounted(fetchEntries);
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">Service Entries</h1>
      <div class="flex gap-2">
        <UButton @click="openCreate"> New Entry </UButton>
        <UButton to="/admin" variant="ghost" size="sm"> Back to Admin </UButton>
      </div>
    </div>

    <UAlert v-if="error" color="error" :title="error" class="mb-4" />

    <UTable :data="entries" :columns="columns" :loading="loading">
      <template #minRole-cell="{ row }">
        <UBadge size="sm" variant="subtle">
          {{ row.original.minRole }}
        </UBadge>
      </template>
      <template #healthUrl-cell="{ row }">
        <div v-if="row.original.healthUrl" class="flex items-center gap-2">
          <span
            class="w-2.5 h-2.5 rounded-full flex-shrink-0"
            :class="{
              'bg-green-500': healthStatuses[row.original.slug] === 'ok',
              'bg-red-500': healthStatuses[row.original.slug] === 'error',
              'bg-gray-400':
                !healthStatuses[row.original.slug] ||
                healthStatuses[row.original.slug] === 'unknown',
            }"
            :title="
              healthStatuses[row.original.slug] === 'ok'
                ? 'Online'
                : healthStatuses[row.original.slug] === 'error'
                  ? 'Offline'
                  : 'Checking…'
            "
          />
          <code class="text-xs text-gray-500">{{
            row.original.healthUrl
          }}</code>
        </div>
        <span v-else class="text-xs text-gray-400">—</span>
      </template>
      <template #url-cell="{ row }">
        <a
          v-if="row.original.url"
          :href="row.original.url"
          target="_blank"
          rel="noopener noreferrer"
          class="text-xs text-primary-500 hover:underline truncate max-w-xs block"
        >
          {{ row.original.url }}
        </a>
        <span v-else class="text-xs text-gray-400">—</span>
      </template>
      <template #actions-cell="{ row }">
        <div class="flex gap-1">
          <UButton size="xs" variant="ghost" @click="openEdit(row.original)">
            Edit
          </UButton>
          <UButton
            size="xs"
            variant="ghost"
            color="error"
            @click="deleteEntry(row.original)"
          >
            Delete
          </UButton>
        </div>
      </template>
    </UTable>

    <UModal v-model:open="showCreateModal">
      <template #header>
        <h3 class="font-semibold">
          {{ editingEntry ? "Edit" : "New" }} Service Entry
        </h3>
      </template>
      <template #body>
        <form @submit.prevent="saveEntry">
          <div class="space-y-4">
            <UFormField label="Slug">
              <UInput v-model="form.slug" required placeholder="my-service" />
            </UFormField>
            <UFormField label="Label">
              <UInput v-model="form.label" required placeholder="My Service" />
            </UFormField>
            <UFormField label="Minimum Role">
              <UInput v-model="form.minRole" required placeholder="ROLE_USER" />
            </UFormField>
            <UFormField
              label="Health URL"
              hint="Optional — same-origin path to the /health endpoint (the browser may not call other hosts)"
            >
              <UInput
                v-model="form.healthUrl"
                placeholder="/api/svc-a/health"
              />
            </UFormField>
            <UFormField
              label="URL"
              hint="Optional — direct link shown on the dashboard card"
            >
              <UInput
                v-model="form.url"
                placeholder="https://ha.nexusofconstructs.de"
              />
            </UFormField>
            <div class="flex gap-2 pt-2">
              <UButton type="submit" :loading="saving">
                {{ editingEntry ? "Update" : "Create" }}
              </UButton>
              <UButton variant="ghost" @click="showCreateModal = false">
                Cancel
              </UButton>
            </div>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
