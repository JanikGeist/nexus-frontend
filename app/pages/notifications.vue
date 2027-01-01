<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
const {
  notifications,
  total,
  unreadCount,
  fetchInbox,
  connectStream,
  markRead,
  markUnread,
  markAllRead,
  bulkMarkRead,
  bulkMarkUnread,
  bulkDelete,
  deleteNotification,
} = useNotifications();

const loading = ref(true);
const error = ref<string | null>(null);
const filter = ref<"all" | "unread">("all");
const page = ref(1);
const selected = ref<Set<string>>(new Set());

const allSelected = computed(
  () =>
    notifications.value.length > 0 &&
    notifications.value.every((n) => selected.value.has(n.id)),
);
const someSelected = computed(() => selected.value.size > 0);
const selectedHasUnread = computed(() =>
  notifications.value.some((n) => selected.value.has(n.id) && !n.readAt),
);
const selectedHasRead = computed(() =>
  notifications.value.some((n) => selected.value.has(n.id) && n.readAt),
);

async function load() {
  loading.value = true;
  error.value = null;
  selected.value.clear();
  try {
    await fetchInbox(filter.value, page.value);
  } catch (err: unknown) {
    error.value = apiErrorMessage(err, "Failed to load");
  } finally {
    loading.value = false;
  }
}

watch([filter, page], load);

onMounted(() => {
  load();
  connectStream();
});

function toggleAll() {
  if (allSelected.value) {
    selected.value.clear();
  } else {
    notifications.value.forEach((n) => selected.value.add(n.id));
  }
}

function toggleOne(id: string) {
  if (selected.value.has(id)) selected.value.delete(id);
  else selected.value.add(id);
}

async function bulkRead() {
  await bulkMarkRead([...selected.value]);
  selected.value.clear();
}

async function bulkUnread() {
  await bulkMarkUnread([...selected.value]);
  selected.value.clear();
}

async function bulkDel() {
  await bulkDelete([...selected.value]);
  selected.value.clear();
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString();
}
</script>

<template>
  <div class="max-w-2xl mx-auto">
    <!-- Header -->
    <div class="flex items-center justify-between mb-4 shrink-0">
      <h1 class="text-2xl font-bold">
        Inbox
        <UBadge v-if="unreadCount > 0" color="primary" class="ml-2">{{
          unreadCount
        }}</UBadge>
      </h1>
      <div class="flex items-center gap-2">
        <USelect
          v-model="filter"
          :items="[
            { label: 'All', value: 'all' },
            { label: 'Unread', value: 'unread' },
          ]"
          size="sm"
        />
        <UButton
          variant="ghost"
          size="sm"
          :disabled="unreadCount === 0"
          @click="markAllRead"
        >
          Mark all read
        </UButton>
      </div>
    </div>

    <UAlert v-if="error" color="error" :title="error" class="mb-4 shrink-0" />

    <!-- Loading -->
    <div v-if="loading" class="flex justify-center py-12">
      <UIcon
        name="i-lucide-loader-circle"
        class="animate-spin text-2xl text-gray-400"
      />
    </div>

    <template v-else>
      <div
        v-if="notifications.length === 0"
        class="text-center text-gray-400 py-12"
      >
        No notifications
      </div>

      <template v-else>
        <!-- Select all + bulk actions row -->
        <div
          class="flex items-center gap-3 pl-5 pr-4 py-2 mb-1 mx-1 shrink-0 rounded-lg border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900"
        >
          <UCheckbox
            :model-value="allSelected"
            @update:model-value="toggleAll"
          />
          <span class="text-xs text-gray-400">Select all</span>
          <template v-if="someSelected">
            <span class="text-xs text-gray-400">·</span>
            <span class="text-xs text-gray-500"
              >{{ selected.size }} selected</span
            >
            <UButton
              v-if="selectedHasUnread"
              size="xs"
              variant="ghost"
              icon="i-lucide-check-check"
              @click="bulkRead"
              >Mark read</UButton
            >
            <UButton
              v-if="selectedHasRead"
              size="xs"
              variant="ghost"
              icon="i-lucide-circle-dot"
              @click="bulkUnread"
              >Mark unread</UButton
            >
            <UButton
              size="xs"
              variant="ghost"
              color="error"
              icon="i-lucide-trash-2"
              @click="bulkDel"
              >Delete</UButton
            >
          </template>
        </div>

        <!-- Scrollable list -->
        <div
          class="overflow-y-auto space-y-2 px-1 py-1"
          style="max-height: 32rem"
        >
          <div
            v-for="n in notifications"
            :key="n.id"
            class="rounded-lg border py-3 px-5 flex items-start gap-4 transition-colors cursor-pointer"
            :class="[
              n.readAt
                ? 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950'
                : 'border-primary-200 dark:border-primary-800 bg-primary-50 dark:bg-primary-950/30',
              selected.has(n.id) ? 'ring-2 ring-primary-400' : '',
            ]"
            @click.self="toggleOne(n.id)"
          >
            <UCheckbox
              :model-value="selected.has(n.id)"
              class="mt-0.5 shrink-0"
              @update:model-value="toggleOne(n.id)"
            />
            <div class="flex-1 min-w-0" @click="toggleOne(n.id)">
              <p class="font-medium text-sm truncate">{{ n.title }}</p>
              <p class="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
                {{ n.body }}
              </p>
              <p class="text-xs text-gray-400 mt-1">
                {{ formatDate(n.createdAt) }}
              </p>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <UTooltip v-if="!n.readAt" text="Mark as read">
                <UButton
                  icon="i-lucide-check"
                  variant="ghost"
                  size="xs"
                  @click.stop="markRead(n.id)"
                />
              </UTooltip>
              <UTooltip v-else text="Mark as unread">
                <UButton
                  icon="i-lucide-circle-dot"
                  variant="ghost"
                  size="xs"
                  @click.stop="markUnread(n.id)"
                />
              </UTooltip>
              <UTooltip text="Delete">
                <UButton
                  icon="i-lucide-trash-2"
                  variant="ghost"
                  size="xs"
                  color="error"
                  @click.stop="deleteNotification(n.id)"
                />
              </UTooltip>
            </div>
          </div>
        </div>

        <!-- Pagination -->
        <div v-if="total > 20" class="flex justify-center mt-4 shrink-0">
          <UPagination v-model:page="page" :total="total" :page-size="20" />
        </div>
      </template>
    </template>
  </div>
</template>
