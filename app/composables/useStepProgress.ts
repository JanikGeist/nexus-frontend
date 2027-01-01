// Which steps of a recipe are done, kept in this browser only (localStorage,
// one entry per recipe). It survives reloads; "Start over" clears it. When the
// steps themselves change (the recipe was edited), the saved progress no
// longer applies and starts empty.

interface Saved {
  /** Fingerprint of the step texts the progress belongs to. */
  steps: string;
  done: number[];
}

const keyFor = (recipeId: string) => `meals:steps:${recipeId}`;

/** Small, stable fingerprint (djb2) — enough to notice edited steps. */
function fingerprint(steps: string[]): string {
  let h = 5381;
  for (const ch of JSON.stringify(steps))
    h = ((h << 5) + h + ch.charCodeAt(0)) | 0;
  return String(h >>> 0);
}

function read(recipeId: string): Saved | null {
  try {
    const raw = localStorage.getItem(keyFor(recipeId));
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

function write(recipeId: string, value: Saved | null) {
  try {
    if (value) localStorage.setItem(keyFor(recipeId), JSON.stringify(value));
    else localStorage.removeItem(keyFor(recipeId));
  } catch {
    // Private mode or a full quota: progress just isn't remembered.
  }
}

export function useStepProgress(
  recipeId: Ref<string | null>,
  steps: Ref<string[]>,
) {
  const done = ref<number[]>([]);

  // Client only: localStorage doesn't exist during SSR, and applying it after
  // mount keeps hydration clean.
  function load() {
    if (!import.meta.client || !recipeId.value) return;
    const saved = read(recipeId.value);
    const current = fingerprint(steps.value);
    done.value =
      saved && saved.steps === current
        ? saved.done.filter((i) => i < steps.value.length)
        : [];
  }

  function persist() {
    if (!recipeId.value) return;
    write(
      recipeId.value,
      done.value.length
        ? { steps: fingerprint(steps.value), done: done.value }
        : null,
    );
  }

  function isDone(i: number) {
    return done.value.includes(i);
  }

  function toggle(i: number) {
    done.value = isDone(i)
      ? done.value.filter((d) => d !== i)
      : [...done.value, i].sort((a, b) => a - b);
    persist();
  }

  function reset() {
    done.value = [];
    persist();
  }

  watch([recipeId, steps], load);
  onMounted(load);

  return {
    done,
    isDone,
    toggle,
    reset,
    count: computed(() => done.value.length),
    total: computed(() => steps.value.length),
  };
}
