<script setup lang="ts">
// WYSIWYG editor for recipe descriptions. The model value is Markdown: the
// editor only offers what Markdown can express and the recipe page renders
// (bold, italic, h2/h3, lists, links), so a description round-trips unchanged.
import { useEditor, EditorContent } from "@tiptap/vue-3";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";

const props = defineProps<{ modelValue: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();

// What the editor itself last emitted. The watcher below runs after the parent
// re-renders, by which time more keystrokes may have landed: comparing against
// the live content would treat our own echo as an outside change and reset the
// editor to a stale value, eating characters.
let lastEmitted = props.modelValue || "";

const editor = useEditor({
  content: props.modelValue || "",
  contentType: "markdown",
  extensions: [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      // Not expressible in Markdown, or not rendered by the recipe page.
      underline: false,
      strike: false,
      code: false,
      codeBlock: false,
      blockquote: false,
      horizontalRule: false,
      link: {
        openOnClick: false,
        autolink: true,
        protocols: ["http", "https", "mailto"],
      },
    }),
    Markdown,
  ],
  editorProps: {
    attributes: {
      class:
        "recipe-markdown min-h-32 max-h-96 overflow-y-auto px-3 py-2 focus:outline-none text-sm",
    },
  },
  onUpdate: ({ editor }) => {
    lastEmitted = editor.isEmpty ? "" : editor.getMarkdown().trim();
    emit("update:modelValue", lastEmitted);
  },
});

// Keep the editor in sync when the bound value changes from outside (e.g. the
// recipe finished loading after the editor mounted).
watch(
  () => props.modelValue,
  (value) => {
    if (!editor.value || (value || "") === lastEmitted) return;
    lastEmitted = value || "";
    editor.value.commands.setContent(lastEmitted, {
      emitUpdate: false,
      contentType: "markdown",
    });
  },
);

onBeforeUnmount(() => editor.value?.destroy());

// ── Links ────────────────────────────────────────────────────────────────────
const linkOpen = ref(false);
const linkUrl = ref("");

function openLink() {
  linkUrl.value = editor.value?.getAttributes("link").href ?? "";
  linkOpen.value = true;
}

function applyLink() {
  if (!editor.value) return;
  let url = linkUrl.value.trim();
  if (url && !/^(https?:|mailto:)/i.test(url)) url = `https://${url}`;
  const chain = editor.value.chain().focus().extendMarkRange("link");
  if (url) chain.setLink({ href: url }).run();
  else chain.unsetLink().run();
  linkOpen.value = false;
}

type Action = {
  icon: string;
  label: string;
  active: () => boolean;
  run: () => void;
};
const actions = computed<Action[]>(() => {
  const e = editor.value;
  if (!e) return [];
  return [
    {
      icon: "i-lucide-bold",
      label: "Bold",
      active: () => e.isActive("bold"),
      run: () => e.chain().focus().toggleBold().run(),
    },
    {
      icon: "i-lucide-italic",
      label: "Italic",
      active: () => e.isActive("italic"),
      run: () => e.chain().focus().toggleItalic().run(),
    },
    {
      icon: "i-lucide-heading-2",
      label: "Heading",
      active: () => e.isActive("heading", { level: 2 }),
      run: () => e.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      icon: "i-lucide-heading-3",
      label: "Subheading",
      active: () => e.isActive("heading", { level: 3 }),
      run: () => e.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      icon: "i-lucide-list",
      label: "Bullet list",
      active: () => e.isActive("bulletList"),
      run: () => e.chain().focus().toggleBulletList().run(),
    },
    {
      icon: "i-lucide-list-ordered",
      label: "Numbered list",
      active: () => e.isActive("orderedList"),
      run: () => e.chain().focus().toggleOrderedList().run(),
    },
  ];
});
</script>

<template>
  <div
    class="rounded-md border border-gray-300 dark:border-gray-700 focus-within:border-primary-500 focus-within:ring-1 focus-within:ring-primary-500 bg-white dark:bg-gray-900 overflow-hidden"
  >
    <!-- mousedown.prevent keeps focus (and the selection) in the editor, so the
         first keystroke after a toolbar click isn't lost. -->
    <div
      v-if="editor"
      class="flex flex-wrap items-center gap-1 border-b border-gray-200 dark:border-gray-800 px-1.5 py-1 bg-gray-50 dark:bg-gray-800/50"
      @mousedown.prevent
    >
      <UButton
        v-for="action in actions"
        :key="action.label"
        size="xs"
        variant="ghost"
        :icon="action.icon"
        :color="action.active() ? 'primary' : 'neutral'"
        :class="action.active() ? 'bg-primary-100 dark:bg-primary-900/40' : ''"
        :title="action.label"
        :aria-label="action.label"
        @click="action.run()"
      />
      <UPopover v-model:open="linkOpen">
        <UButton
          size="xs"
          variant="ghost"
          icon="i-lucide-link"
          :color="editor.isActive('link') ? 'primary' : 'neutral'"
          :class="
            editor.isActive('link')
              ? 'bg-primary-100 dark:bg-primary-900/40'
              : ''
          "
          title="Link"
          aria-label="Link"
          @click="openLink"
        />
        <template #content>
          <div class="flex gap-2 p-2 w-80">
            <UInput
              v-model="linkUrl"
              placeholder="https://…"
              class="flex-1"
              autofocus
              @keydown.enter.prevent="applyLink"
            />
            <UButton size="sm" @click="applyLink">
              {{ linkUrl.trim() ? "Apply" : "Remove" }}
            </UButton>
          </div>
        </template>
      </UPopover>
    </div>
    <EditorContent :editor="editor" />
  </div>
</template>
