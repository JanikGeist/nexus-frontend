<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
const { user, fetchMe } = useAuth();
const toast = useToast();

const saving = ref(false);
const saveError = ref<string | null>(null);
const uploading = ref(false);
const uploadError = ref<string | null>(null);
const avatarInput = ref<HTMLInputElement | null>(null);

const form = ref({
  firstName: "",
  lastName: "",
  email: "",
  age: "" as string | number,
});

watch(
  user,
  (u) => {
    if (u) {
      form.value = {
        firstName: u.firstName ?? "",
        lastName: u.lastName ?? "",
        email: u.email,
        age: u.age ?? "",
      };
    }
  },
  { immediate: true },
);

async function saveProfile() {
  saving.value = true;
  saveError.value = null;
  try {
    // PATCH: an emptied name or age is sent as null, which clears it.
    await $fetch("/api/user/me", {
      method: "PATCH",
      body: {
        firstName: form.value.firstName || null,
        lastName: form.value.lastName || null,
        email: form.value.email || undefined,
        age: form.value.age !== "" ? Number(form.value.age) : null,
      },
    });
    await fetchMe();
    toast.add({ title: "Profile updated", color: "success" });
  } catch (err: unknown) {
    saveError.value = apiErrorMessage(err, "Failed to save");
  } finally {
    saving.value = false;
  }
}

async function onAvatarSelected(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  uploading.value = true;
  uploadError.value = null;
  try {
    const formData = new FormData();
    formData.append("avatar", file);
    await $fetch("/api/user/me/avatar", { method: "POST", body: formData });
    await fetchMe();
    toast.add({ title: "Avatar updated", color: "success" });
  } catch (err: unknown) {
    uploadError.value = apiErrorMessage(err, "Failed to upload avatar");
  } finally {
    uploading.value = false;
    if (avatarInput.value) avatarInput.value.value = "";
  }
}
</script>

<template>
  <div class="max-w-lg mx-auto">
    <h1 class="text-2xl font-bold mb-6">Profile</h1>

    <div class="flex flex-col items-center mb-6 gap-3">
      <button
        type="button"
        class="relative group focus:outline-none"
        :disabled="uploading"
        @click="avatarInput?.click()"
      >
        <UAvatar
          :src="user?.avatarUrl ? `/api/user${user.avatarUrl}` : undefined"
          :alt="
            [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
            user?.username ||
            ''
          "
          size="2xl"
          class="ring-2 ring-offset-2 ring-gray-200 dark:ring-gray-700"
        />
        <div
          class="absolute inset-0 rounded-full flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <UIcon
            v-if="!uploading"
            name="i-lucide-camera"
            class="text-white text-lg"
          />
          <UIcon
            v-else
            name="i-lucide-loader-circle"
            class="text-white text-lg animate-spin"
          />
        </div>
      </button>
      <p class="text-xs text-gray-500">Click to change avatar</p>
      <input
        ref="avatarInput"
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        class="hidden"
        @change="onAvatarSelected"
      />
      <UAlert
        v-if="uploadError"
        color="error"
        :title="uploadError"
        class="w-full"
      />
    </div>

    <UCard>
      <form class="space-y-4" @submit.prevent="saveProfile">
        <UAlert v-if="saveError" color="error" :title="saveError" />

        <UFormField label="Username">
          <UInput :model-value="user?.username" disabled />
        </UFormField>

        <div class="grid grid-cols-2 gap-3">
          <UFormField label="First name">
            <UInput v-model="form.firstName" />
          </UFormField>
          <UFormField label="Last name">
            <UInput v-model="form.lastName" />
          </UFormField>
        </div>

        <UFormField label="Email">
          <UInput v-model="form.email" type="email" />
        </UFormField>

        <UFormField label="Age">
          <UInput v-model.number="form.age" type="number" min="0" />
        </UFormField>

        <div class="pt-1">
          <p class="text-sm text-gray-500 mb-1.5">Roles</p>
          <div class="flex flex-wrap gap-1">
            <UBadge
              v-for="role in user?.roles"
              :key="role"
              size="sm"
              variant="subtle"
            >
              {{ role }}
            </UBadge>
          </div>
        </div>

        <div class="flex justify-end pt-2">
          <UButton type="submit" :loading="saving"> Save </UButton>
        </div>
      </form>
    </UCard>
  </div>
</template>
