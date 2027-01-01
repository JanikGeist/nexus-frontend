<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import {
  bulkCount,
  bulkSummary,
  isBulkApproval,
  toolName,
} from "~/utils/aiApproval";
import type { AiApproval, ApprovalStatus } from "~/composables/useConnectedAi";

// The page an AI approval link opens (notification, banner, or the agent's own
// link). It shows the real item (or every item of a batch), read with the
// user's session, next to what the AI asked for, and decides nothing on its
// own: only the buttons do.
const route = useRoute();
const toast = useToast();
const api = useConnectedAi();
const { user } = useAuth();
const { subscribe } = useRealtime();
// The tab badge and the banner shouldn't wait for the next poll after a decision.
const { refreshApprovals } = useConnectedAiState();

const id = computed(() => String(route.params.id));
const approval = ref<AiApproval | null>(null);
interface PreviewItem {
  state: "loading" | "ok" | "gone" | "error";
  data: Record<string, unknown> | null;
}
const items = ref<PreviewItem[]>([]);
const item = computed(() => items.value[0]?.data ?? null);
const itemState = computed(() => items.value[0]?.state ?? "loading");
const isBatch = computed(() => (approval.value?.preview.urls.length ?? 0) > 1);
/** The bulk-write guard's approval: no item, the tools the AI used instead. */
const isBulk = computed(
  () => !!approval.value && isBulkApproval(approval.value),
);
/** The side effect the service reports (e.g. plan entries that become one-offs), read like the item. */
const consequence = ref<string | null>(null);
const loadError = ref<string | null>(null);
const deciding = ref<"APPROVED" | "DENIED" | null>(null);
const now = ref(Date.now());

/** A few known tools get a sentence (n = number of items); any other shows its name. */
const ACTIONS: Record<
  string,
  (n: number, args: Record<string, unknown>) => string
> = {
  todos_delete: () => "delete this todo",
  todos_delete_many: (n) => `delete these ${n} todos`,
  meals_recipe_delete: () => "delete this recipe",
  meals_plan_remove: () => "remove this planned meal",
  meals_plan_clear: () => "clear everything planned on this day",
  meals_shopping_remove: () => "remove this shopping list line",
  meals_shopping_remove_ticked: () =>
    "remove all ticked lines from the shopping list",
  meals_recipe_replace_content: () =>
    "replace the ingredients, steps or description of this recipe",
  todos_clear_description: () => "clear the description of this todo",
  todos_label_delete: () => "delete this label (its todos keep existing)",
  todos_recurring_pause: () =>
    "pause this repeating todo and remove its open todos from today on",
  todos_recurring_delete: (_n, args) =>
    args["purgeFuture"] === true || args["purgeFuture"] === "true"
      ? "delete this repeating todo and remove its open todos from today on"
      : "delete this repeating todo",
};
const action = computed(() => {
  const a = approval.value;
  if (!a) return "";
  if (isBulkApproval(a))
    return `keep making changes (it already made ${bulkCount(a.args)} in the last 2 minutes)`;
  const n = a.preview.urls.length;
  return (
    ACTIONS[toolName(a.tool)]?.(n, a.args) ??
    `run ${toolName(a.tool)} on ${n > 1 ? `these ${n} items` : "this item"}`
  );
});

async function load() {
  try {
    approval.value = await api.fetchApproval(id.value);
    loadError.value = null;
  } catch (err) {
    loadError.value =
      (err as { statusCode?: number }).statusCode === 404
        ? "This approval does not exist, or it is not yours."
        : apiErrorMessage(err);
    return;
  }
  if (isBulk.value) return;
  if (items.value.length === 0 || items.value.some((i) => i.state === "error"))
    await loadItems();
  if (consequence.value === null) await loadConsequence();
}

async function loadConsequence() {
  const c = approval.value?.preview.consequence;
  if (!c) return;
  try {
    const result = await $fetch<Record<string, unknown>>(c.url);
    const count = result[c.count];
    consequence.value =
      typeof count === "number" && Number.isInteger(count) && count > 0
        ? c.text.replace("{count}", String(count))
        : "";
  } catch {
    consequence.value = null;
  }
}

async function loadItems() {
  const urls = approval.value?.preview.urls ?? [];
  items.value = await Promise.all(
    urls.map(async (url): Promise<PreviewItem> => {
      try {
        return {
          state: "ok",
          data: await $fetch<Record<string, unknown>>(url),
        };
      } catch (err) {
        return {
          state:
            (err as { statusCode?: number }).statusCode === 404
              ? "gone"
              : "error",
          data: null,
        };
      }
    }),
  );
}

let timer: ReturnType<typeof setInterval> | undefined;
let unsubscribe: (() => void) | undefined;
onMounted(() => {
  void load();
  timer = setInterval(() => (now.value = Date.now()), 1000);
  if (user.value?.idpId)
    unsubscribe = subscribe(
      approvalsTopic(user.value.idpId),
      () => void load(),
    );
});
onUnmounted(() => {
  clearInterval(timer);
  unsubscribe?.();
});

const secondsLeft = computed(() =>
  approval.value
    ? Math.max(
        0,
        Math.floor((Date.parse(approval.value.expiresAt) - now.value) / 1000),
      )
    : 0,
);
const countdown = computed(
  () =>
    `${Math.floor(secondsLeft.value / 60)}:${String(secondsLeft.value % 60).padStart(2, "0")}`,
);
const status = computed<ApprovalStatus | null>(() => {
  const a = approval.value;
  if (!a) return null;
  if (a.status === "PENDING" && secondsLeft.value === 0) return "EXPIRED";
  return a.status;
});

async function decide(decision: "APPROVED" | "DENIED") {
  deciding.value = decision;
  try {
    approval.value = await api.decideApproval(id.value, decision);
    void refreshApprovals().catch(() => {});
  } catch (err) {
    toast.add({
      title: "Could not save your decision",
      description: apiErrorMessage(err),
      color: "error",
    });
    await load();
  } finally {
    deciding.value = null;
  }
}

const OUTCOME: Record<
  Exclude<ApprovalStatus, "PENDING">,
  {
    title: string;
    text: string;
    color: "success" | "neutral" | "warning";
    icon: string;
  }
> = {
  APPROVED: {
    title: "Approved",
    text: "The agent may do it now: it has 5 minutes to ask again.",
    color: "success",
    icon: "i-lucide-check",
  },
  USED: {
    title: "Done",
    text: "You approved it and the agent carried it out.",
    color: "success",
    icon: "i-lucide-check-check",
  },
  DENIED: {
    title: "Denied",
    text: "Nothing happened. The agent was told you said no.",
    color: "neutral",
    icon: "i-lucide-x",
  },
  EXPIRED: {
    title: "Expired",
    text: "Nobody decided in time, so nothing happened.",
    color: "warning",
    icon: "i-lucide-clock",
  },
  CANCELLED: {
    title: "Cancelled",
    text: "The agent was disconnected, so nothing happened.",
    color: "neutral",
    icon: "i-lucide-unplug",
  },
};

function label(field: string): string {
  return field
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase());
}
function show(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value))
    return new Date(value).toLocaleDateString();
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}
</script>

<template>
  <div class="max-w-xl space-y-6">
    <div>
      <NuxtLink
        to="/ai/approvals"
        class="text-sm text-gray-500 dark:text-gray-400 hover:underline"
      >
        ← Approvals
      </NuxtLink>
      <h2 class="text-lg font-semibold mt-2">An AI agent asks for your OK</h2>
    </div>

    <UAlert
      v-if="loadError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="loadError"
    />

    <template v-else-if="approval">
      <UCard>
        <div class="space-y-5">
          <div class="flex items-start gap-3">
            <UIcon name="i-lucide-bot" class="w-6 h-6 shrink-0 text-gray-400" />
            <div class="min-w-0">
              <p>
                <span class="font-semibold">{{ aiClientLabel(approval) }}</span>
                wants to <span class="font-semibold">{{ action }}</span
                >.
              </p>
              <p
                class="text-xs text-gray-500 dark:text-gray-400 truncate"
                :title="approval.clientId"
              >
                {{ approval.clientId }}
              </p>
            </div>
          </div>

          <div
            v-if="isBulk"
            class="rounded-lg border border-gray-200 dark:border-gray-800 p-4"
          >
            <p
              class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2"
            >
              What it changed in the last 2 minutes
            </p>
            <p class="text-sm break-words">
              {{ bulkSummary(approval.args) }}
            </p>
            <p class="mt-2 text-sm text-gray-500 dark:text-gray-400">
              Approving lets it keep changing things for the next 2 minutes.
              Check your todos, recipes and shopping list if this looks
              unexpected.
            </p>
          </div>

          <div
            v-else-if="isBatch"
            class="rounded-lg border border-gray-200 dark:border-gray-800 p-4"
          >
            <p
              class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2"
            >
              {{
                status === "PENDING"
                  ? `These ${approval.preview.urls.length} items, as they are now`
                  : `The ${approval.preview.urls.length} items`
              }}
            </p>
            <p v-if="items.length === 0" class="text-sm text-gray-500">
              Loading…
            </p>
            <ul v-else class="divide-y divide-gray-200 dark:divide-gray-800">
              <li
                v-for="(entry, index) in items"
                :key="approval.preview.urls[index]"
                class="py-2 first:pt-0 last:pb-0"
              >
                <p
                  v-if="entry.state === 'gone'"
                  class="text-sm text-gray-500 dark:text-gray-400"
                >
                  This item doesn't exist anymore.
                </p>
                <p
                  v-else-if="entry.state === 'error' || !entry.data"
                  class="text-sm text-red-600 dark:text-red-400"
                >
                  This item could not be loaded.
                </p>
                <template v-else>
                  <p class="font-semibold break-words">
                    {{ show(entry.data[approval.preview.title]) }}
                  </p>
                  <p
                    v-if="approval.preview.details.length"
                    class="text-sm text-gray-500 dark:text-gray-400"
                  >
                    <span
                      v-for="(field, i) in approval.preview.details"
                      :key="field"
                    >
                      {{ i > 0 ? " · " : "" }}{{ label(field) }}:
                      {{ show(entry.data[field]) }}
                    </span>
                  </p>
                </template>
              </li>
            </ul>
          </div>

          <div
            v-else
            class="rounded-lg border border-gray-200 dark:border-gray-800 p-4"
          >
            <p
              class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2"
            >
              {{ status === "PENDING" ? "The item, as it is now" : "The item" }}
            </p>
            <p v-if="itemState === 'loading'" class="text-sm text-gray-500">
              Loading…
            </p>
            <p v-else-if="itemState === 'gone'" class="text-sm">
              This item doesn't exist anymore.
            </p>
            <p
              v-else-if="itemState === 'error'"
              class="text-sm text-red-600 dark:text-red-400"
            >
              The item could not be loaded. Approve only if you know what it is.
            </p>
            <template v-else-if="item">
              <p class="text-lg font-semibold break-words">
                {{ show(item[approval.preview.title]) }}
              </p>
              <dl
                class="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm"
              >
                <template
                  v-for="field in approval.preview.details"
                  :key="field"
                >
                  <dt class="text-gray-500 dark:text-gray-400">
                    {{ label(field) }}
                  </dt>
                  <dd>{{ show(item[field]) }}</dd>
                </template>
              </dl>
            </template>
          </div>

          <UAlert
            v-if="consequence"
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            :title="consequence"
          />

          <div v-if="!isBulk">
            <p
              class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2"
            >
              Requested by the AI
            </p>
            <pre
              class="text-xs whitespace-pre-wrap break-all rounded-md bg-gray-100 dark:bg-gray-800 p-3"
              >{{ toolName(approval.tool) }} {{
                JSON.stringify(approval.args, null, 2)
              }}</pre>
          </div>
        </div>

        <template #footer>
          <div
            v-if="status === 'PENDING'"
            class="flex flex-wrap items-center justify-between gap-3"
          >
            <p class="text-sm text-gray-500 dark:text-gray-400 tabular-nums">
              Expires in {{ countdown }}
            </p>
            <div class="flex gap-2">
              <UButton
                variant="outline"
                icon="i-lucide-x"
                :loading="deciding === 'DENIED'"
                :disabled="deciding !== null"
                @click="decide('DENIED')"
              >
                Deny
              </UButton>
              <UButton
                color="error"
                icon="i-lucide-check"
                :loading="deciding === 'APPROVED'"
                :disabled="deciding !== null"
                @click="decide('APPROVED')"
              >
                Approve
              </UButton>
            </div>
          </div>
          <UAlert
            v-else-if="status"
            :color="OUTCOME[status].color"
            variant="subtle"
            :icon="OUTCOME[status].icon"
            :title="OUTCOME[status].title"
            :description="
              approval.decidedVia === 'phone' &&
              status !== 'EXPIRED' &&
              status !== 'CANCELLED'
                ? `${OUTCOME[status].text} You decided on your phone.`
                : OUTCOME[status].text
            "
          />
        </template>
      </UCard>
    </template>
  </div>
</template>
