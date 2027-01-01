<script setup lang="ts">
import { apiErrorMessage, responseErrorMessage } from "~/utils/apiError";
import type {
  CommentAttachment,
  Proposal,
  TripComment,
} from "~/composables/useVacations";
import { useVacations, proposalTitle } from "~/composables/useVacations";
import { ensureFolderPath } from "~/composables/useFolderPath";
import { downscaleImage } from "~/composables/useImageDownscale";
import { linkifyText } from "~/utils/linkifyText";

/** Matches MAX_COMMENT_ATTACHMENTS in nexus-vacations. */
const MAX_PHOTOS = 4;

/** A photo already uploaded to nexus-files, waiting to be posted. */
interface StagedPhoto {
  fileId: string;
  name: string;
  previewUrl: string;
}

const props = defineProps<{
  open: boolean;
  tripId: string;
  proposal: Proposal | null;
  currentUserId: string;
  isOwner?: boolean;
  /** Other members with an unsent draft in this thread, already formatted. */
  typingLabel?: string;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  changed: [];
  /**
   * True while this viewer has something unsent here, so the rest of the trip
   * can be told. Only the transition is emitted, not every keystroke.
   */
  composing: [value: boolean];
}>();

const { listComments, addComment, deleteComment } = useVacations();
const toast = useToast();

const comments = ref<TripComment[]>([]);
const loading = ref(false);
const draft = ref("");
const posting = ref(false);

const photoInput = ref<HTMLInputElement | null>(null);
const staged = ref<StagedPhoto[]>([]);
const uploading = ref(false);
// Attachments whose file the uploader has since deleted from their own drive.
// The thread still renders; only the missing photo turns into a placeholder.
const brokenAttachments = ref(new Set<string>());

// Whether anything is unsent — the signal behind everyone else's "is typing…".
// Watched rather than emitted from the input handler so a staged photo with no
// text counts too, and so clearing the box reports the same way as posting it.
watch(
  () => draft.value.trim().length > 0 || staged.value.length > 0,
  (composing) => emit("composing", composing),
);

// ── Photo viewer ────────────────────────────────────────────────────────────

const viewerOpen = ref(false);
const viewerPhotos = ref<CommentAttachment[]>([]);
const viewerIndex = ref(0);

/**
 * Opens the tapped photo full-view, paging over that one comment's photos.
 *
 * Broken attachments are left out of the set so paging cannot land on an image
 * the thread already knows will not load.
 */
function openPhoto(comment: TripComment, attachment: CommentAttachment) {
  const photos = comment.attachments.filter(
    (a) => !brokenAttachments.value.has(a.id),
  );
  const index = photos.findIndex((a) => a.id === attachment.id);
  if (index === -1) return;
  viewerPhotos.value = photos;
  viewerIndex.value = index;
  viewerOpen.value = true;
}

function clearStaged() {
  for (const photo of staged.value) URL.revokeObjectURL(photo.previewUrl);
  staged.value = [];
}

/**
 * Uploads straight to nexus-files in the user's own session and keeps only
 * the returned id. nexus-vacations re-checks that the id belongs to us before
 * it accepts the comment.
 */
async function stagePhotos(event: Event) {
  const input = event.target as HTMLInputElement;
  const picked = Array.from(input.files ?? []);
  input.value = "";
  if (picked.length === 0) return;

  const room = MAX_PHOTOS - staged.value.length;
  if (picked.length > room) {
    toast.add({
      title: `Up to ${MAX_PHOTOS} photos per comment`,
      color: "warning",
    });
  }

  uploading.value = true;
  try {
    const folderId = await ensureFolderPath(["nexus", "vacations"]);

    for (const original of picked.slice(0, room)) {
      const file = await downscaleImage(original);
      const qs = new URLSearchParams({ filename: file.name, folderId });
      const res = await fetch(`/api/files/uploads?${qs}`, {
        method: "POST",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          "Content-Length": String(file.size),
        },
        body: file,
      });
      if (!res.ok) {
        throw new Error(
          await responseErrorMessage(
            res,
            `Upload failed with status ${res.status}`,
          ),
        );
      }
      const uploaded = (await res.json()) as { id: string };
      staged.value.push({
        fileId: uploaded.id,
        name: file.name,
        previewUrl: URL.createObjectURL(file),
      });
    }
  } catch (err: unknown) {
    toast.add({
      title: "Could not upload photo",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    uploading.value = false;
  }
}

/**
 * Drops the photo from the draft only. The file itself stays in the uploader's
 * drive, where it is theirs to delete like any other file.
 */
function unstage(index: number) {
  const [removed] = staged.value.splice(index, 1);
  if (removed) URL.revokeObjectURL(removed.previewUrl);
}

onBeforeUnmount(clearStaged);

/**
 * `silent` re-reads without the spinner, for the preview poll below — showing
 * the loading state every two seconds would blank a thread the reader is in
 * the middle of, to refresh one card.
 */
// Bumped on every load so a slow earlier request cannot overwrite a newer
// one's results — the preview poll makes overlapping loads routine.
let loadSeq = 0;

async function load(silent = false, pollAttempt = 0) {
  if (!props.proposal) return;
  const seq = ++loadSeq;
  if (!silent) loading.value = true;
  try {
    const fetched = await listComments(props.tripId, props.proposal.id);
    if (seq !== loadSeq) return;
    comments.value = fetched;
  } catch (err: unknown) {
    if (!silent) {
      toast.add({
        title: "Could not load comments",
        description: apiErrorMessage(err),
        color: "error",
      });
    }
  } finally {
    // Only the load that raised the spinner may lower it: a silent poll
    // finishing mid-load would otherwise hide it while the real load runs.
    if (!silent && seq === loadSeq) loading.value = false;
  }
  // Armed from here rather than only from post(), so a card someone *else*
  // posted resolves in front of a reader who is only watching the thread.
  if (seq === loadSeq) awaitPendingPreviews(pollAttempt);
}

watch(
  () => [props.open, props.proposal?.id],
  ([open]) => {
    if (open) {
      draft.value = "";
      clearStaged();
      brokenAttachments.value = new Set();
      load();
    }
  },
);

/**
 * Re-reads the thread while a link preview is still being unfurled.
 *
 * nexus-vacations stores the comment immediately and resolves the link in the
 * background, so a link-carrying comment lands as PENDING and would otherwise
 * sit as a spinner until the thread is closed and reopened. Every load arms
 * this, not just posting one yourself — most of the time the person watching
 * a PENDING card is not the person who posted it. A handful of polls covers
 * the second or two a typical unfurl takes; a slower site's card simply shows
 * up the next time the thread is opened.
 */
const PREVIEW_POLLS = 3;
const PREVIEW_POLL_MS = 2000;
let previewPollTimer: ReturnType<typeof setTimeout> | null = null;

function hasPendingPreview(): boolean {
  return comments.value.some((c) =>
    c.links.some((l) => l.status === "PENDING"),
  );
}

function awaitPendingPreviews(attempt = 0) {
  if (previewPollTimer) clearTimeout(previewPollTimer);
  if (attempt >= PREVIEW_POLLS || !hasPendingPreview()) return;

  // load() re-arms with the next attempt, so the chain stops after
  // PREVIEW_POLLS or as soon as nothing is PENDING any more.
  previewPollTimer = setTimeout(() => {
    if (!props.open) return;
    void load(true, attempt + 1);
  }, PREVIEW_POLL_MS);
}

onBeforeUnmount(() => {
  if (previewPollTimer) clearTimeout(previewPollTimer);
});

async function post() {
  const body = draft.value.trim();
  // A photo needs no caption, but a comment with neither is nothing.
  if ((!body && staged.value.length === 0) || !props.proposal) return;
  posting.value = true;
  try {
    await addComment(
      props.tripId,
      props.proposal.id,
      body,
      staged.value.map((p) => p.fileId),
    );
    draft.value = "";
    clearStaged();
    await load();
    emit("changed");
  } catch (err: unknown) {
    toast.add({
      title: "Could not post comment",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    posting.value = false;
  }
}

async function remove(comment: TripComment) {
  if (!props.proposal) return;
  try {
    await deleteComment(props.tripId, props.proposal.id, comment.id);
    await load();
    emit("changed");
  } catch (err: unknown) {
    toast.add({
      title: "Could not delete comment",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}

function canDelete(comment: TripComment): boolean {
  return comment.userId === props.currentUserId || !!props.isOwner;
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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
            <UIcon
              name="i-lucide-loader-circle"
              class="animate-spin text-xl text-gray-400"
            />
          </div>

          <p
            v-else-if="comments.length === 0"
            class="text-sm text-gray-500 text-center py-8"
          >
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
              <span class="text-sm font-medium truncate">{{
                comment.username
              }}</span>
              <div class="flex items-center gap-2 flex-shrink-0">
                <span class="text-xs text-gray-400">{{
                  formatWhen(comment.createdAt)
                }}</span>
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
            <!-- Segments rather than v-html: the body is written by another
                 member, so it is escaped like any other interpolated text and
                 only recognised URLs become links. -->
            <p
              v-if="comment.body"
              class="text-sm whitespace-pre-wrap break-words"
            >
              <template
                v-for="(segment, index) in linkifyText(comment.body)"
                :key="index"
              >
                <a
                  v-if="segment.href"
                  :href="segment.href"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-primary-500 hover:underline"
                  @click.stop
                  >{{ segment.text }}</a
                >
                <template v-else>{{ segment.text }}</template>
              </template>
            </p>

            <div v-if="comment.links.length" class="mt-2 space-y-2">
              <VacationsCommentLinkPreview
                v-for="link in comment.links"
                :key="link.id"
                :link="link"
              />
            </div>

            <div
              v-if="comment.attachments.length"
              class="grid grid-cols-2 gap-2"
              :class="comment.body ? 'mt-2' : ''"
            >
              <template
                v-for="attachment in comment.attachments"
                :key="attachment.id"
              >
                <!-- The uploader can delete the file from their drive at any
                     time; the rest of the thread has to survive that. -->
                <div
                  v-if="brokenAttachments.has(attachment.id)"
                  class="flex items-center justify-center gap-1 aspect-square rounded-md bg-gray-100 dark:bg-gray-900 text-xs text-gray-400"
                >
                  <UIcon name="i-lucide-image-off" />
                  <span>Unavailable</span>
                </div>
                <button
                  v-else
                  type="button"
                  :aria-label="`View ${attachment.filename}`"
                  class="block aspect-square rounded-md overflow-hidden bg-gray-100 dark:bg-gray-900"
                  @click="openPhoto(comment, attachment)"
                >
                  <img
                    :src="attachment.url"
                    :alt="attachment.filename"
                    loading="lazy"
                    class="w-full h-full object-cover"
                    @error="brokenAttachments.add(attachment.id)"
                  />
                </button>
              </template>
            </div>
          </div>
        </div>

        <div class="pt-3 mt-3 border-t border-gray-200 dark:border-gray-800">
          <p
            v-if="typingLabel"
            class="text-xs text-gray-500 mb-1.5 flex items-center gap-1.5"
          >
            <UIcon name="i-lucide-pencil-line" class="w-3 h-3 animate-pulse" />
            {{ typingLabel }}
            {{ typingLabel.includes(" and ") ? "are" : "is" }} writing…
          </p>
          <UTextarea
            v-model="draft"
            :rows="3"
            placeholder="Add a comment…"
            :maxlength="2000"
            class="w-full"
            @keydown.meta.enter="post"
            @keydown.ctrl.enter="post"
          />

          <div v-if="staged.length" class="flex flex-wrap gap-2 mt-2">
            <div
              v-for="(photo, index) in staged"
              :key="photo.fileId"
              class="relative w-16 h-16 rounded-md overflow-hidden"
            >
              <img
                :src="photo.previewUrl"
                :alt="photo.name"
                class="w-full h-full object-cover"
              />
              <UButton
                icon="i-lucide-x"
                color="neutral"
                variant="solid"
                size="xs"
                :aria-label="`Remove ${photo.name}`"
                class="absolute top-0.5 right-0.5 p-0 opacity-90"
                @click="unstage(index)"
              />
            </div>
          </div>

          <div class="flex items-center justify-between gap-2 mt-2">
            <UButton
              icon="i-lucide-image-plus"
              color="neutral"
              variant="ghost"
              size="sm"
              :loading="uploading"
              :disabled="staged.length >= MAX_PHOTOS"
              :aria-label="`Add a photo (up to ${MAX_PHOTOS})`"
              @click="photoInput?.click()"
            >
              Photo
            </UButton>
            <UButton
              :loading="posting"
              :disabled="!draft.trim() && staged.length === 0"
              size="sm"
              @click="post"
            >
              Comment
            </UButton>
          </div>
          <input
            ref="photoInput"
            type="file"
            accept="image/*"
            multiple
            class="hidden"
            @change="stagePhotos"
          />
        </div>
      </div>
    </template>
  </USlideover>

  <VacationsCommentPhotoViewer
    v-model:open="viewerOpen"
    :photos="viewerPhotos"
    :start-index="viewerIndex"
  />
</template>
