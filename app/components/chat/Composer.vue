<script setup lang="ts">
import type { Message } from "~/composables/useChat";

const props = defineProps<{
  replyTo?: Message | null;
  editing?: Message | null;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  send: [string];
  save: [Message, string];
  /** True while there is an unsent draft — drives the typing indicator. */
  composing: [boolean];
  cancel: [];
}>();

const body = ref("");
const textarea = ref<HTMLTextAreaElement | null>(null);

/** Grows with the text up to a cap, so a long message is not typed through a slit. */
function autoGrow() {
  const el = textarea.value;
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
}

// An edit loads the existing text rather than opening an empty box beside it.
watch(
  () => props.editing,
  async (message) => {
    body.value = message?.body ?? "";
    await nextTick();
    autoGrow();
    if (message) textarea.value?.focus();
  },
);

watch(body, () => void nextTick(autoGrow));

/**
 * Reported as a level, not an event.
 *
 * The server holds "composing" until the next heartbeat says otherwise, so this
 * only fires on the transitions — emitting per keystroke would put a POST on
 * every character.
 */
watch(
  () => body.value.trim().length > 0,
  (hasDraft) => emit("composing", hasDraft),
);

function submit() {
  const text = body.value.trim();
  if (!text || props.disabled) return;

  if (props.editing) emit("save", props.editing, text);
  else emit("send", text);

  body.value = "";
  emit("composing", false);
  void nextTick(autoGrow);
}

function onKeydown(event: KeyboardEvent) {
  // Enter sends and Shift+Enter breaks the line on a physical keyboard. On a
  // touch keyboard Enter must insert a newline instead: phones have no Shift
  // chord, so sending on Enter would make a multi-line message impossible.
  if (event.key !== "Enter" || event.shiftKey) {
    if (event.key === "Escape" && (props.editing || props.replyTo)) cancel();
    return;
  }
  const touch = window.matchMedia("(hover: none)").matches;
  if (touch) return;
  event.preventDefault();
  submit();
}

function cancel() {
  body.value = "";
  emit("composing", false);
  emit("cancel");
}
</script>

<template>
  <div
    class="border-t border-gray-200 bg-white/80 px-3 pt-3 backdrop-blur dark:border-white/10 dark:bg-gray-900/60"
    style="padding-bottom: calc(0.75rem + env(safe-area-inset-bottom))"
  >
    <div
      v-if="replyTo || editing"
      class="mb-2 flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-1.5 text-xs dark:bg-gray-800"
    >
      <UIcon
        :name="editing ? 'i-lucide-pencil' : 'i-lucide-reply'"
        class="h-3.5 w-3.5 shrink-0 text-gray-400"
      />
      <span class="truncate text-gray-600 dark:text-gray-300">
        {{
          editing ? "Editing message" : `Replying to: ${replyTo?.body ?? ""}`
        }}
      </span>
      <UButton
        icon="i-lucide-x"
        variant="ghost"
        color="neutral"
        size="xs"
        class="ml-auto shrink-0"
        @click="cancel"
      />
    </div>

    <div class="flex items-end gap-2">
      <textarea
        ref="textarea"
        v-model="body"
        rows="1"
        :disabled="disabled"
        :placeholder="
          disabled ? 'You cannot post in this room' : 'Write a message…'
        "
        class="max-h-40 min-h-[2.5rem] flex-1 resize-none rounded-2xl border border-gray-200 bg-white px-3.5 py-2 text-base outline-none transition focus:border-primary-400 disabled:opacity-50 sm:text-sm dark:border-white/10 dark:bg-gray-800"
        @keydown="onKeydown"
      />
      <UButton
        icon="i-lucide-send"
        color="primary"
        size="lg"
        class="shrink-0 rounded-full"
        :disabled="disabled || !body.trim()"
        aria-label="Send"
        @click="submit"
      />
    </div>
  </div>
</template>
