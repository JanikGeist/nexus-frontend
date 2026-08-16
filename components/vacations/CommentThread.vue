<script setup lang="ts">
import type { Proposal, TripComment } from '~/composables/useVacations'
import { useVacations, proposalTitle } from '~/composables/useVacations'
import { errorMessage } from '~/composables/useSharing'

const props = defineProps<{
  open: boolean
  tripId: string
  proposal: Proposal | null
  currentUserId: string
  isOwner?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'changed': []
}>()

const { listComments, addComment, deleteComment } = useVacations()
const toast = useToast()

const comments = ref<TripComment[]>([])
const loading = ref(false)
const draft = ref('')
const posting = ref(false)

async function load() {
  if (!props.proposal) return
  loading.value = true
  try {
    comments.value = await listComments(props.tripId, props.proposal.id)
  }
  catch (err: unknown) {
    toast.add({ title: 'Could not load comments', description: errorMessage(err), color: 'error' })
  }
  finally {
    loading.value = false
  }
}

watch(() => [props.open, props.proposal?.id], ([open]) => {
  if (open) {
    draft.value = ''
    load()
  }
})

async function post() {
  const body = draft.value.trim()
  if (!body || !props.proposal) return
  posting.value = true
  try {
    await addComment(props.tripId, props.proposal.id, body)
    draft.value = ''
    await load()
    emit('changed')
  }
  catch (err: unknown) {
    toast.add({ title: 'Could not post comment', description: errorMessage(err), color: 'error' })
  }
  finally {
    posting.value = false
  }
}

async function remove(comment: TripComment) {
  if (!props.proposal) return
  try {
    await deleteComment(props.tripId, props.proposal.id, comment.id)
    await load()
    emit('changed')
  }
  catch (err: unknown) {
    toast.add({ title: 'Could not delete comment', description: errorMessage(err), color: 'error' })
  }
}

function canDelete(comment: TripComment): boolean {
  return comment.userId === props.currentUserId || !!props.isOwner
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}
</script>

<template>
  <USlideover
    :open="open"
    :title="proposal ? proposalTitle(proposal) : 'Comments'"
    description="Discussion stays open even after the trip is locked."
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="flex flex-col h-full">
        <div class="flex-1 overflow-y-auto space-y-3">
          <div v-if="loading" class="flex justify-center py-8">
            <UIcon name="i-lucide-loader-circle" class="animate-spin text-xl text-gray-400" />
          </div>

          <p v-else-if="comments.length === 0" class="text-sm text-gray-500 text-center py-8">
            No comments yet. Start the discussion.
          </p>

          <div
            v-for="comment in comments"
            :key="comment.id"
            class="group rounded-lg border border-gray-200 dark:border-gray-800 p-3"
          >
            <div class="flex items-center justify-between gap-2 mb-1">
              <!-- Comment authorship is always visible: anonymousVoting only
                   governs votes, never comments. -->
              <span class="text-sm font-medium truncate">{{ comment.username }}</span>
              <div class="flex items-center gap-2 flex-shrink-0">
                <span class="text-xs text-gray-400">{{ formatWhen(comment.createdAt) }}</span>
                <!-- The slot is always rendered so the timestamp lands in the
                     same place on every comment. The delete button is hidden
                     with opacity, which still occupies layout space, so without
                     a matching reservation the date shifted left on exactly the
                     comments you are allowed to delete. -->
                <div class="w-5 flex justify-end flex-shrink-0">
                  <UButton
                    v-if="canDelete(comment)"
                    icon="i-lucide-x"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    :aria-label="`Delete ${comment.username}'s comment`"
                    :ui="{ base: 'p-0' }"
                    class="transition-opacity opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                    @click="remove(comment)"
                  />
                </div>
              </div>
            </div>
            <p class="text-sm whitespace-pre-wrap break-words">
              {{ comment.body }}
            </p>
          </div>
        </div>

        <div class="pt-3 mt-3 border-t border-gray-200 dark:border-gray-800">
          <UTextarea
            v-model="draft"
            :rows="3"
            placeholder="Add a comment…"
            :maxlength="2000"
            class="w-full"
            @keydown.meta.enter="post"
            @keydown.ctrl.enter="post"
          />
          <div class="flex justify-end mt-2">
            <UButton :loading="posting" :disabled="!draft.trim()" size="sm" @click="post">
              Comment
            </UButton>
          </div>
        </div>
      </div>
    </template>
  </USlideover>
</template>
