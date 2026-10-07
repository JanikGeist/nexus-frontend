<script setup lang="ts">
import { useEditor, EditorContent } from "@tiptap/vue-3";
import StarterKit from "@tiptap/starter-kit";
import { TextStyle, Color } from "@tiptap/extension-text-style";

const props = defineProps<{
  modelValue: string;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

// Preset swatches for the colour picker. `null` resets to the default text colour.
const colors: { label: string; value: string | null }[] = [
  { label: "Default", value: null },
  { label: "Red", value: "#ef4444" },
  { label: "Amber", value: "#f59e0b" },
  { label: "Green", value: "#10b981" },
  { label: "Blue", value: "#3b82f6" },
  { label: "Purple", value: "#8b5cf6" },
];

const editor = useEditor({
  content: props.modelValue || "",
  extensions: [
    StarterKit.configure({
      heading: false,
      blockquote: false,
      bulletList: false,
      orderedList: false,
      listItem: false,
      codeBlock: false,
      code: false,
      horizontalRule: false,
    }),
    TextStyle,
    Color,
  ],
  editorProps: {
    attributes: {
      class:
        "prose-message min-h-24 max-h-64 overflow-y-auto px-3 py-2 focus:outline-none text-sm",
    },
  },
  onUpdate: ({ editor }) => {
    emit("update:modelValue", editor.isEmpty ? "" : editor.getHTML());
  },
});

// Keep the editor in sync when the bound value changes externally (e.g. modal reopened).
watch(
  () => props.modelValue,
  (value) => {
    if (!editor.value) return;
    if ((value || "") !== editor.value.getHTML()) {
      editor.value.commands.setContent(value || "", { emitUpdate: false });
    }
  },
);

function setColor(value: string | null) {
  if (!editor.value) return;
  if (value) editor.value.chain().focus().setColor(value).run();
  else editor.value.chain().focus().unsetColor().run();
}

onBeforeUnmount(() => editor.value?.destroy());
</script>

<template>
  <div
    class="rounded-md border border-gray-300 dark:border-gray-700 focus-within:border-primary-500 focus-within:ring-1 focus-within:ring-primary-500 bg-white dark:bg-gray-900 overflow-hidden"
  >
    <!-- Toolbar -->
    <div
      v-if="editor"
      class="flex items-center gap-1 border-b border-gray-200 dark:border-gray-800 px-1.5 py-1 bg-gray-50 dark:bg-gray-800/50"
    >
      <UButton
        size="xs"
        variant="ghost"
        icon="i-lucide-bold"
        :color="editor.isActive('bold') ? 'primary' : 'neutral'"
        :class="
          editor.isActive('bold') ? 'bg-primary-100 dark:bg-primary-900/40' : ''
        "
        title="Bold (Ctrl+B)"
        aria-label="Bold"
        @click="editor.chain().focus().toggleBold().run()"
      />
      <UButton
        size="xs"
        variant="ghost"
        icon="i-lucide-italic"
        :color="editor.isActive('italic') ? 'primary' : 'neutral'"
        :class="
          editor.isActive('italic')
            ? 'bg-primary-100 dark:bg-primary-900/40'
            : ''
        "
        title="Italic (Ctrl+I)"
        aria-label="Italic"
        @click="editor.chain().focus().toggleItalic().run()"
      />
      <UButton
        size="xs"
        variant="ghost"
        icon="i-lucide-underline"
        :color="editor.isActive('underline') ? 'primary' : 'neutral'"
        :class="
          editor.isActive('underline')
            ? 'bg-primary-100 dark:bg-primary-900/40'
            : ''
        "
        title="Underline (Ctrl+U)"
        aria-label="Underline"
        @click="editor.chain().focus().toggleUnderline().run()"
      />

      <div class="w-px h-4 bg-gray-300 dark:bg-gray-700 mx-1" />

      <!-- Colour swatches -->
      <div class="flex items-center gap-1">
        <button
          v-for="c in colors"
          :key="c.label"
          type="button"
          class="w-4 h-4 rounded-full border border-gray-300 dark:border-gray-600 transition-transform hover:scale-110"
          :class="c.value === null ? 'flex items-center justify-center' : ''"
          :style="c.value ? { backgroundColor: c.value } : {}"
          :title="c.label"
          :aria-label="`Text colour: ${c.label}`"
          @click="setColor(c.value)"
        >
          <UIcon
            v-if="c.value === null"
            name="i-lucide-ban"
            class="w-3 h-3 text-gray-400"
          />
        </button>
      </div>
    </div>

    <EditorContent :editor="editor" />
  </div>
</template>

<style scoped>
.prose-message :deep(strong) {
  font-weight: 600;
}
.prose-message :deep(em) {
  font-style: italic;
}
.prose-message :deep(p) {
  margin: 0;
}
.prose-message :deep(p + p) {
  margin-top: 0.5rem;
}
</style>
