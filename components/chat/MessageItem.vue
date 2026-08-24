<script setup lang="ts">
import type { Message } from '~/composables/useChat'

const props = defineProps<{
  message: Message
  isSelf: boolean
  /** The message this one replies to, if it is still on screen. */
  replyTo?: Message | null
  senderName: string
  /** Everyone who has read this far. Empty renders as "sent". */
  readBy: string[]
  editable: boolean
}>()

defineEmits<{ edit: [Message]; remove: [Message] }>()

const time = computed(() =>
  new Date(props.message.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  }),
)
</script>

<template>
  <div class="flex gap-2" :class="isSelf ? 'flex-row-reverse' : ''">
    <div class="group max-w-[75%]">
      <div
        v-if="!isSelf"
        class="mb-0.5 px-1 text-xs font-medium text-gray-500 dark:text-gray-400"
      >
        {{ senderName }}
      </div>

      <div
        class="rounded-2xl px-3.5 py-2 text-sm"
        :class="isSelf
          ? 'bg-primary-500 text-white'
          : 'bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-100'"
      >
        <!-- A quoted stub rather than the full parent: enough to know what is
             being answered, without the thread turning into nested copies. -->
        <div
          v-if="replyTo"
          class="mb-1 truncate border-l-2 pl-2 text-xs opacity-70"
          :class="isSelf ? 'border-white/50' : 'border-gray-400'"
        >
          {{ replyTo.body ?? 'Deleted message' }}
        </div>

        <span v-if="message.deletedAt" class="italic opacity-60">
          This message was deleted
        </span>
        <span v-else class="whitespace-pre-wrap break-words">{{ message.body }}</span>
      </div>

      <div
        class="mt-0.5 flex items-center gap-1.5 px-1 text-[11px] text-gray-400"
        :class="isSelf ? 'justify-end' : ''"
      >
        <span>{{ time }}</span>
        <span v-if="message.editedAt && !message.deletedAt">· edited</span>

        <!-- Receipts are shown only on your own messages: "who has seen mine"
             is the useful question, and marking up everyone else's would just
             be noise on every line. -->
        <template v-if="isSelf && !message.deletedAt">
          <span v-if="readBy.length" :title="readBy.join(', ')">
            · <UIcon name="i-lucide-check-check" class="inline h-3 w-3 text-primary-400" />
            {{ readBy.length }}
          </span>
          <span v-else>· <UIcon name="i-lucide-check" class="inline h-3 w-3" /></span>
        </template>

        <template v-if="editable && !message.deletedAt">
          <button
            type="button"
            class="opacity-0 transition group-hover:opacity-100 hover:text-gray-600"
            @click="$emit('edit', message)"
          >
            Edit
          </button>
          <button
            type="button"
            class="opacity-0 transition group-hover:opacity-100 hover:text-red-500"
            @click="$emit('remove', message)"
          >
            Delete
          </button>
        </template>
      </div>
    </div>
  </div>
</template>
