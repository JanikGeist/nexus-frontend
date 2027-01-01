// Data layer for the nexus-todos service (/api/todos/*).
// Thin $fetch wrappers, same-origin cookie auth (no tokens).
// Dates on the wire are date-only "YYYY-MM-DD" strings (see utils/todoDate.ts).

export interface Label {
  id: string;
  ownerUserId: string;
  name: string;
  color: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TodoStatus = "OPEN" | "DONE";

export interface Todo {
  id: string;
  ownerUserId: string;
  title: string;
  /** Absent in list rows; GET /api/todos/:id has it. */
  description?: string | null;
  dueDate: string | null;
  priority: number;
  status: TodoStatus;
  completedAt: string | null;
  recurringTodoId: string | null;
  createdAt: string;
  updatedAt: string;
  labels: Label[];
}

export type Frequency = "DAILY" | "WEEKLY" | "MONTHLY";

export interface RecurringTodo {
  id: string;
  ownerUserId: string;
  title: string;
  description: string | null;
  priority: number;
  frequency: Frequency;
  interval: number;
  byWeekday: number[];
  dayOfMonth: number | null;
  startDate: string;
  endDate: string | null;
  active: boolean;
  lastMaterializedDate: string | null;
  createdAt: string;
  updatedAt: string;
  labels: Label[];
}

export interface TodoQuery {
  day?: string;
  from?: string;
  to?: string;
  status?: TodoStatus;
  priority?: number;
  labelId?: string;
  /** true: only todos without a due day (the backlog). */
  undated?: boolean;
}

export interface CreateTodoDto {
  title: string;
  description?: string;
  dueDate?: string | null;
  priority?: number;
  labelIds?: string[];
}

export interface UpdateTodoDto {
  title?: string;
  description?: string | null;
  dueDate?: string | null;
  priority?: number;
  labelIds?: string[];
}

export interface CreateRecurringDto {
  title: string;
  description?: string;
  priority?: number;
  frequency: Frequency;
  interval?: number;
  byWeekday?: number[];
  dayOfMonth?: number;
  startDate: string;
  endDate?: string | null;
  labelIds?: string[];
}

export interface UpdateRecurringDto {
  title?: string;
  description?: string | null;
  priority?: number;
  frequency?: Frequency;
  interval?: number;
  byWeekday?: number[];
  dayOfMonth?: number;
  startDate?: string;
  endDate?: string | null;
  active?: boolean;
  labelIds?: string[];
}

export interface CreateLabelDto {
  name: string;
  color?: string;
}

export interface UpdateLabelDto {
  name?: string;
  color?: string | null;
}

export function useTodos() {
  // Labels are shared across every view/component so chips stay colour-consistent
  // without each one refetching. useState gives one instance per app.
  const labels = useState<Label[]>("todos-labels", () => []);

  // ── Todos ─────────────────────────────────────────────────────────────────
  const fetchTodos = (query: TodoQuery = {}) =>
    fetchAllPages<Todo>("/api/todos", { ...query });
  const getTodo = (id: string) => $fetch<Todo>(`/api/todos/${id}`);
  const createTodo = (dto: CreateTodoDto) =>
    $fetch<Todo>("/api/todos", { method: "POST", body: dto });
  const updateTodo = (id: string, dto: UpdateTodoDto) =>
    $fetch<Todo>(`/api/todos/${id}`, { method: "PATCH", body: dto });
  const deleteTodo = (id: string) =>
    $fetch(`/api/todos/${id}`, { method: "DELETE" });
  const completeTodo = (id: string) =>
    $fetch<Todo>(`/api/todos/${id}/complete`, { method: "POST" });
  const uncompleteTodo = (id: string) =>
    $fetch<Todo>(`/api/todos/${id}/uncomplete`, { method: "POST" });

  // ── Recurring templates ─────────────────────────────────────────────────────
  const fetchRecurring = () =>
    fetchAllPages<RecurringTodo>("/api/todos/recurring");
  const createRecurring = (dto: CreateRecurringDto) =>
    $fetch<RecurringTodo>("/api/todos/recurring", {
      method: "POST",
      body: dto,
    });
  const updateRecurring = (id: string, dto: UpdateRecurringDto) =>
    $fetch<RecurringTodo>(`/api/todos/recurring/${id}`, {
      method: "PATCH",
      body: dto,
    });
  const deleteRecurring = (id: string, purgeFuture = false) =>
    $fetch(`/api/todos/recurring/${id}`, {
      method: "DELETE",
      query: { purgeFuture },
    });

  // ── Labels ────────────────────────────────────────────────────────────────
  async function fetchLabels(): Promise<Label[]> {
    labels.value = await fetchAllPages<Label>("/api/todos/labels");
    return labels.value;
  }
  async function ensureLabels(): Promise<void> {
    if (labels.value.length === 0) await fetchLabels();
  }
  const createLabel = (dto: CreateLabelDto) =>
    $fetch<Label>("/api/todos/labels", { method: "POST", body: dto });
  const updateLabel = (id: string, dto: UpdateLabelDto) =>
    $fetch<Label>(`/api/todos/labels/${id}`, { method: "PATCH", body: dto });
  const deleteLabel = (id: string) =>
    $fetch(`/api/todos/labels/${id}`, { method: "DELETE" });

  return {
    labels,
    fetchTodos,
    getTodo,
    createTodo,
    updateTodo,
    deleteTodo,
    completeTodo,
    uncompleteTodo,
    fetchRecurring,
    createRecurring,
    updateRecurring,
    deleteRecurring,
    fetchLabels,
    ensureLabels,
    createLabel,
    updateLabel,
    deleteLabel,
  };
}
