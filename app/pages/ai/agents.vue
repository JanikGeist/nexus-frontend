<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { AiConnection, AiPermission } from "~/composables/useConnectedAi";

const toast = useToast();
const api = useConnectedAi();
const { connections, setup, refreshConnections } = useConnectedAiState();

const busyId = ref<string | null>(null);
const switching = ref<string | null>(null);
const confirmAllOpen = ref(false);
const disconnectingAll = ref(false);

const pending = computed(() =>
  connections.value.filter((c) => c.status === "PENDING"),
);
const anyLeft = computed(() =>
  connections.value.some((c) => c.status !== "BLOCKED"),
);

function replace(updated: AiConnection) {
  connections.value = connections.value.map((c) =>
    c.id === updated.id ? updated : c,
  );
}

async function changeStatus(
  connection: AiConnection,
  status: "ACTIVE" | "BLOCKED",
) {
  busyId.value = connection.id;
  try {
    replace(await api.setStatus(connection.id, status));
    const name = aiClientLabel(connection);
    toast.add({
      title:
        status === "BLOCKED"
          ? `${name} disconnected`
          : `${name} can use Nexus now`,
      color: status === "BLOCKED" ? "neutral" : "success",
    });
  } catch (err) {
    toast.add({
      title: "Could not change that connection",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busyId.value = null;
  }
}

async function switchPermission(
  connection: AiConnection,
  permission: AiPermission,
  enabled: boolean,
) {
  switching.value = `${connection.id}/${permission.scope}`;
  try {
    replace(await api.setPermission(connection.id, permission.scope, enabled));
  } catch (err) {
    toast.add({
      title: "Could not change that permission",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    switching.value = null;
  }
}

async function disconnectEverything() {
  disconnectingAll.value = true;
  try {
    await api.disconnectAll();
    await refreshConnections();
    confirmAllOpen.value = false;
    toast.add({ title: "All AI agents disconnected", color: "neutral" });
  } catch (err) {
    toast.add({
      title: "Could not disconnect",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    disconnectingAll.value = false;
  }
}

const STATUS = {
  PENDING: { label: "Waiting for you", color: "warning" },
  ACTIVE: { label: "Connected", color: "success" },
  BLOCKED: { label: "Disconnected", color: "neutral" },
} as const;
</script>

<template>
  <div class="max-w-3xl space-y-6">
    <UAlert
      v-if="pending.length > 0"
      color="warning"
      variant="subtle"
      icon="i-lucide-shield-question"
      :title="
        pending.length === 1
          ? 'A new AI agent is waiting for your confirmation'
          : `${pending.length} new AI agents are waiting for your confirmation`
      "
      description="It can't do anything until you confirm it below. If you didn't connect it, disconnect it."
    />

    <UCard>
      <template #header>
        <div class="flex items-center justify-between gap-3">
          <h2 class="text-base font-semibold">Your AI agents</h2>
          <UButton
            v-if="anyLeft"
            color="error"
            variant="ghost"
            size="sm"
            icon="i-lucide-unplug"
            @click="confirmAllOpen = true"
          >
            Disconnect all
          </UButton>
        </div>
      </template>

      <div
        v-if="connections.length === 0"
        class="text-sm text-gray-500 dark:text-gray-400 space-y-3"
      >
        <p>
          No AI agent has connected yet. Once one does, it shows up here and
          waits for you to confirm it.
        </p>
        <UButton
          size="sm"
          variant="outline"
          icon="i-lucide-plug"
          to="/ai/setup"
        >
          How to connect one
        </UButton>
      </div>

      <ul v-else class="divide-y divide-gray-200 dark:divide-gray-800 -my-2">
        <li
          v-for="connection in connections"
          :key="connection.id"
          class="py-3 flex flex-wrap items-start gap-3"
        >
          <UIcon
            name="i-lucide-bot"
            class="w-5 h-5 mt-0.5 shrink-0 text-gray-400"
          />
          <div class="flex-1 min-w-0">
            <div class="flex flex-wrap items-center gap-2 min-w-0">
              <p class="font-medium truncate max-w-full">
                {{ aiClientLabel(connection) }}
              </p>
              <UBadge
                :color="STATUS[connection.status].color"
                variant="subtle"
                size="sm"
              >
                {{ STATUS[connection.status].label }}
              </UBadge>
            </div>
            <p
              class="text-xs text-gray-500 dark:text-gray-400 truncate"
              :title="connection.clientId"
            >
              {{ connection.clientId }}
            </p>
            <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Connected {{ formatAiDate(connection.connectedAt) }} · last used
              {{ formatAiDate(connection.lastUsedAt) }}
            </p>

            <div class="mt-3 space-y-2">
              <div
                v-for="permission in connection.permissions"
                :key="permission.scope"
                class="flex items-center justify-between gap-3"
              >
                <div class="min-w-0">
                  <p class="text-sm">
                    {{ permission.label }}
                  </p>
                  <p class="text-xs text-gray-500 dark:text-gray-400">
                    <template v-if="!permission.enabled">
                      Switched off: refused even if it asks again
                    </template>
                    <template v-else-if="permission.granted">
                      Allowed
                    </template>
                    <template v-else>
                      Not asked for yet: you decide when it first needs it
                    </template>
                  </p>
                </div>
                <USwitch
                  :model-value="permission.enabled"
                  :loading="
                    switching === `${connection.id}/${permission.scope}`
                  "
                  :aria-label="`${permission.label} for ${aiClientLabel(connection)}`"
                  @update:model-value="
                    (v: boolean) => switchPermission(connection, permission, v)
                  "
                />
              </div>
            </div>
          </div>
          <!-- Own row on phones, so a long client name never runs under the buttons. -->
          <div class="flex gap-2 shrink-0 w-full sm:w-auto justify-end">
            <UButton
              v-if="connection.status === 'PENDING'"
              size="sm"
              icon="i-lucide-check"
              :loading="busyId === connection.id"
              @click="changeStatus(connection, 'ACTIVE')"
            >
              Confirm
            </UButton>
            <UButton
              v-if="connection.status === 'BLOCKED'"
              size="sm"
              variant="outline"
              icon="i-lucide-rotate-ccw"
              :loading="busyId === connection.id"
              @click="changeStatus(connection, 'ACTIVE')"
            >
              Allow again
            </UButton>
            <UButton
              v-else
              size="sm"
              color="error"
              variant="outline"
              icon="i-lucide-unplug"
              :loading="busyId === connection.id"
              @click="changeStatus(connection, 'BLOCKED')"
            >
              Disconnect
            </UButton>
          </div>
        </li>
      </ul>

      <template v-if="setup" #footer>
        <p class="text-xs text-gray-500 dark:text-gray-400">
          Disconnecting stops an agent at once, even with a stored login. To
          also remove what you allowed it and its saved sign-in, open
          <ULink :to="setup.accountConsoleUrl" target="_blank" class="underline"
            >your account</ULink
          >
          → Applications.
        </p>
      </template>
    </UCard>

    <UModal v-model:open="confirmAllOpen" title="Disconnect every AI agent?">
      <template #body>
        <p class="text-sm">
          Every connected agent stops working at once. You can allow each one
          again here later; new agents need your confirmation anyway.
        </p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton variant="ghost" @click="confirmAllOpen = false">
            Cancel
          </UButton>
          <UButton
            color="error"
            icon="i-lucide-unplug"
            :loading="disconnectingAll"
            @click="disconnectEverything"
          >
            Disconnect all
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
