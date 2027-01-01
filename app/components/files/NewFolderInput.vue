<script setup lang="ts">
defineProps<{
  loading: boolean;
}>();

const emit = defineEmits<{
  create: [name: string];
  cancel: [];
}>();

const name = ref("");
const inputRef = ref<HTMLInputElement | null>(null);

onMounted(() => {
  nextTick(() => inputRef.value?.focus());
});

function submit() {
  if (!name.value.trim()) return;
  emit("create", name.value.trim());
  name.value = "";
}

function cancel() {
  name.value = "";
  emit("cancel");
}
</script>

<template>
  <UCard class="mb-4">
    <form class="flex gap-2" @submit.prevent="submit">
      <UInput
        ref="inputRef"
        v-model="name"
        placeholder="Folder name"
        class="flex-1"
        :disabled="loading"
      />
      <UButton type="submit" :loading="loading" :disabled="!name.trim()">
        Create
      </UButton>
      <UButton variant="ghost" :disabled="loading" @click="cancel">
        Cancel
      </UButton>
    </form>
  </UCard>
</template>
