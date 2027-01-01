<script setup lang="ts">
import type { ContextMenuItem } from "@nuxt/ui";
import type { Message } from "~/composables/useChat";

const props = defineProps<{
  message: Message;
  isSelf: boolean;
  /** The message this one replies to, if it is still on screen. */
  replyTo?: Message | null;
  senderName: string;
  /** Hidden when the previous message is from the same person, minutes apart. */
  showSender: boolean;
  /** Everyone who has read this far. Empty renders as "sent". */
  readBy: string[];
}>();

const emit = defineEmits<{
  edit: [Message];
  remove: [Message];
  reply: [Message];
}>();

const toast = useToast();
const bubble = ref<HTMLElement | null>(null);
const deleted = computed(() => props.message.deletedAt !== null);

const time = computed(() =>
  new Date(props.message.createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  }),
);

/**
 * Copy is offered because long-press is being taken over.
 *
 * On a phone that gesture normally raises the selection handles, so overriding
 * it without giving the text back another way would remove the ability to copy
 * a message at all.
 */
async function copyText() {
  if (!props.message.body) return;
  try {
    await navigator.clipboard.writeText(props.message.body);
    toast.add({ title: "Copied", color: "success" });
  } catch {
    toast.add({ title: "Could not copy", color: "error" });
  }
}

const items = computed<ContextMenuItem[][]>(() => {
  const common: ContextMenuItem[] = [
    {
      label: "Reply",
      icon: "i-lucide-reply",
      onSelect: () => emit("reply", props.message),
    },
    {
      label: "Copy text",
      icon: "i-lucide-copy",
      onSelect: () => void copyText(),
    },
  ];
  if (!props.isSelf) return [common];

  return [
    common,
    [
      {
        label: "Edit",
        icon: "i-lucide-pencil",
        onSelect: () => emit("edit", props.message),
      },
      {
        label: "Delete",
        icon: "i-lucide-trash-2",
        color: "error" as const,
        onSelect: () => emit("remove", props.message),
      },
    ],
  ];
});

/**
 * Opens the menu as though the bubble had been right-clicked.
 *
 * The trigger listens for `contextmenu`, so long-press and the keyboard both
 * reach it by raising that same event rather than needing a second code path.
 */
function openMenu(clientX: number, clientY: number) {
  bubble.value?.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX,
      clientY,
    }),
  );
}

let pressTimer: ReturnType<typeof setTimeout> | null = null;

function startPress(event: TouchEvent) {
  const touch = event.touches[0];
  if (!touch) return;
  const { clientX, clientY } = touch;
  pressTimer = setTimeout(() => {
    pressTimer = null;
    // A short buzz, where the device does them, so the menu does not appear to
    // come out of nowhere under a stationary thumb.
    navigator.vibrate?.(10);
    openMenu(clientX, clientY);
  }, 450);
}

/** Any movement means a scroll or a text selection, not a press. */
function cancelPress() {
  if (!pressTimer) return;
  clearTimeout(pressTimer);
  pressTimer = null;
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== "Enter" && event.key !== " " && event.key !== "ContextMenu")
    return;
  event.preventDefault();
  const box = bubble.value?.getBoundingClientRect();
  openMenu(
    box ? box.left + box.width / 2 : 0,
    box ? box.top + box.height / 2 : 0,
  );
}

onBeforeUnmount(cancelPress);

const bubbleClass = computed(() => [
  "rounded-2xl px-3.5 py-2 text-sm",
  props.isSelf
    ? "bg-primary-500 text-white dark:text-gray-950 rounded-br-md"
    : "bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-100 rounded-bl-md",
]);
</script>

<template>
  <div class="flex" :class="isSelf ? 'justify-end' : 'justify-start'">
    <div
      class="flex min-w-0 max-w-[85%] flex-col sm:max-w-[75%]"
      :class="isSelf ? 'items-end' : 'items-start'"
    >
      <div
        v-if="showSender && !isSelf"
        class="mb-0.5 px-1 text-xs font-medium text-gray-500 dark:text-gray-400"
      >
        {{ senderName }}
      </div>

      <!-- A tombstone has nothing to act on: no text to copy, and quoting it
           would say nothing. So it is the one bubble with no menu. -->
      <div v-if="deleted" :class="bubbleClass">
        <span class="italic opacity-60">This message was deleted</span>
      </div>

      <!-- Otherwise the bubble is the trigger. No button hangs off the row:
           right-click, long-press and the context-menu key all reach the same
           menu, which is how every chat client already behaves. -->
      <UContextMenu v-else :items="items">
        <div
          ref="bubble"
          role="button"
          tabindex="0"
          :aria-label="`Message from ${senderName}. Open actions.`"
          :class="bubbleClass"
          class="cursor-default select-text [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
          @touchstart.passive="startPress"
          @touchend="cancelPress"
          @touchmove.passive="cancelPress"
          @touchcancel="cancelPress"
          @keydown="onKeydown"
        >
          <!-- A quoted stub, not the full parent: enough to know what is being
               answered without the thread becoming nested copies. -->
          <div
            v-if="replyTo"
            class="mb-1 truncate border-l-2 pl-2 text-xs opacity-70"
            :class="isSelf ? 'border-white/50' : 'border-gray-400'"
          >
            {{ replyTo.body ?? "Deleted message" }}
          </div>

          <span class="whitespace-pre-wrap break-words">{{
            message.body
          }}</span>
        </div>
      </UContextMenu>

      <div
        class="mt-0.5 flex items-center gap-1 px-1 text-[11px] text-gray-400"
      >
        <span>{{ time }}</span>
        <span v-if="message.editedAt && !deleted">· edited</span>

        <!-- Receipts only on your own messages: "who has seen mine" is the
             useful question, and marking every line would just be noise. -->
        <template v-if="isSelf && !deleted">
          <UTooltip v-if="readBy.length" :text="`Read by ${readBy.join(', ')}`">
            <span class="flex items-center gap-0.5">
              ·
              <UIcon
                name="i-lucide-check-check"
                class="h-3 w-3 text-primary-500"
              />
              {{ readBy.length }}
            </span>
          </UTooltip>
          <span v-else class="flex items-center">
            · <UIcon name="i-lucide-check" class="h-3 w-3" />
          </span>
        </template>
      </div>
    </div>
  </div>
</template>
