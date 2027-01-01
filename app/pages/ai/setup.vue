<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
const toast = useToast();
const api = useConnectedAi();
const { setup, notice } = useConnectedAiState();

const accepting = ref(false);

const clients = [
  {
    name: "claude.ai and Claude Desktop",
    steps:
      "Settings → Connectors → Add custom connector, paste the URL, then sign in to Nexus when asked.",
  },
  {
    name: "Claude Code",
    command: (url: string) => `claude mcp add --transport http nexus ${url}`,
    steps:
      "Run the command, then /mcp in Claude Code and choose nexus to sign in.",
  },
];

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.add({ title: "Copied", color: "success" });
  } catch {
    toast.add({
      title: "Copy failed: select the text and copy it yourself",
      color: "error",
    });
  }
}

async function acceptNotice() {
  if (!notice.value) return;
  accepting.value = true;
  try {
    notice.value = await api.accept(notice.value.currentVersion);
  } catch (err) {
    toast.add({
      title: "Could not save that",
      description: apiErrorMessage(err),
      color: "error",
    });
    notice.value = await api.fetchAcknowledgment().catch(() => notice.value);
  } finally {
    accepting.value = false;
  }
}
</script>

<template>
  <div class="max-w-3xl space-y-6">
    <UCard v-if="notice">
      <template #header>
        <div class="flex items-center justify-between gap-3">
          <h2 class="text-base font-semibold">Before you connect</h2>
          <UBadge
            v-if="notice.accepted"
            color="success"
            variant="subtle"
            icon="i-lucide-check"
          >
            Accepted
          </UBadge>
        </div>
      </template>

      <ul class="list-disc pl-5 space-y-2 text-sm">
        <li v-for="(paragraph, i) in notice.notice" :key="i">
          {{ paragraph }}
        </li>
      </ul>

      <template #footer>
        <p
          v-if="notice.accepted && notice.acceptedAt"
          class="text-sm text-gray-500 dark:text-gray-400"
        >
          You accepted this on {{ formatAiDate(notice.acceptedAt) }}.
        </p>
        <div v-else class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm text-gray-500 dark:text-gray-400">
            No AI agent can use Nexus for you until you accept this.
          </p>
          <UButton
            :loading="accepting"
            icon="i-lucide-check"
            @click="acceptNotice"
          >
            I understand
          </UButton>
        </div>
      </template>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="text-base font-semibold">Connect an AI agent</h2>
      </template>

      <div class="space-y-4">
        <div>
          <p class="text-sm font-medium mb-1.5">Connector URL</p>
          <div class="flex gap-2">
            <UInput
              :model-value="setup?.connectorUrl"
              readonly
              class="flex-1 font-mono"
              aria-label="Connector URL"
            />
            <UButton
              icon="i-lucide-copy"
              variant="outline"
              aria-label="Copy the connector URL"
              @click="copy(setup?.connectorUrl ?? '')"
            />
          </div>
        </div>

        <div v-for="client in clients" :key="client.name" class="space-y-1.5">
          <p class="text-sm font-medium">
            {{ client.name }}
          </p>
          <p class="text-sm text-gray-500 dark:text-gray-400">
            {{ client.steps }}
          </p>
          <div v-if="client.command && setup" class="flex gap-2">
            <code
              class="flex-1 min-w-0 overflow-x-auto whitespace-nowrap rounded-md bg-gray-100 dark:bg-gray-800 px-3 py-2 text-xs"
              >{{ client.command(setup.connectorUrl) }}</code
            >
            <UButton
              icon="i-lucide-copy"
              variant="outline"
              aria-label="Copy the command"
              @click="copy(client.command(setup.connectorUrl))"
            />
          </div>
        </div>

        <p class="text-xs text-gray-500 dark:text-gray-400">
          The first time an agent connects, you sign in to Nexus and choose what
          it may do. It can only act after you accepted the notice above and
          confirmed it on the Agents tab.
        </p>
      </div>
    </UCard>
  </div>
</template>
