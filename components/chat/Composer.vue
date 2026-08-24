<script setup lang="ts">
import type { Message } from '~/composables/useChat'

const props = defineProps<{
  replyTo?: Message | null
  editing?: Message | null
  disabled?: boolean
}>()

const emit = defineEmits<{
  send: [string]
  save: [Message, string]
  /** True while there is an unsent draft — drives the typing indicator. */
  composing: [boolean]
  cancel: []
}>()

const body = ref('')
const textarea = ref<HTMLTextAreaElement | null>(null)

// An edit loads the existing text rather than opening an empty box next to it.
watch(
  () => props.editing,
  (message) => {
    body.value = message?.body ?? ''
    if (message) void nextTick(() => textarea.value?.focus())
  },
)

/**
 * Reported as a level, not an event.
 *
 * The server holds "composing" until the next heartbeat says otherwise, so this
 * only has to fire on the transitions — emitting per keystroke would put a POST
 * on every character.
 */
watch(
  () => body.value.trim().length > 0,
  hasDraft => emit('composing', hasDraft),
)

function submit() {
  const text = body.value.trim()
  if (!text || props.disabled) return

  if (props.editing) emit('save', props.editing, text)
  else emit('send', text)

  body.value = ''
  emit('composing', false)
}

function onKeydown(event: KeyboardEvent) {
  // Enter sends, Shift+Enter breaks the line — the convention every chat has,
  // and the one people's hands already expect.
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    submit()
  }
  if (event.key === 'Escape' && (props.editing || props.replyTo)) {
    body.value = ''
    emit('cancel')
  }
}

function cancel() {
  body.value = ''
  emit('composing', false)
  emit('cancel')
}
</script>

<template>
  <div class="border-t border-gray-200 bg-white/80 p-3 backdrop-blur dark:border-white/10 dark:bg-gray-900/60">
    <div
      v-if="replyTo || editing"
      class="mb-2 flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-1.5 text-xs dark:bg-gray-800"
    >
      <UIcon
        :name="editing ? 'i-lucide-pencil' : 'i-lucide-reply'"
        class="h-3.5 w-3.5 shrink-0 text-gray-400"
      />
      <span class="truncate text-gray-600 dark:text-gray-300">
        {{ editing ? 'Editing' : `Replying to: ${replyTo?.body ?? ''}` }}
      </span>
      <button
        type="button"
        class="ml-auto shrink-0 text-gray-400 hover:text-gray-600"
        @click="cancel"
      >
        <UIcon name="i-lucide-x" class="h-3.5 w-3.5" />
      </button>
    </div>

    <div class="flex items-end gap-2">
      <textarea
        ref="textarea"
        v-model="body"
        rows="1"
        :disabled="disabled"
        :placeholder="disabled ? 'You cannot post in this room' : 'Write a message…'"
        class="max-h-40 flex-1 resize-none rounded-2xl border border-gray-200 bg-white px-3.5 py-2 text-sm outline-none transition focus:border-primary-400 disabled:opacity-50 dark:border-white/10 dark:bg-gray-800"
        @keydown="onKeydown"
      />
      <UButton
        icon="i-lucide-send"
        color="primary"
        :disabled="disabled || !body.trim()"
        @click="submit"
      />
    </div>
  </div>
</template>
