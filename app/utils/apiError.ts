/**
 * The one place that turns an API error into something to show. Every service
 * answers with RFC 9457 Problem Details (`type`, `title`, `status`, `detail`,
 * validation `errors`); the legacy shapes (`{ message }`, `{ error }`) are still
 * read so this works against services that haven't been released with it yet.
 */

const PROBLEM_TYPE_BASE = "https://nexusofconstructs.de/problems/";

export interface FieldError {
  /** Path to the field, e.g. `title` or `ingredients[2].unit`. */
  field: string;
  message: string;
}

type ErrorBody = Record<string, unknown>;

/** The response body of a failed $fetch, if it has one. */
export function apiErrorBody(err: unknown): ErrorBody | null {
  const data = (err as { data?: unknown } | null)?.data;
  return data && typeof data === "object" ? (data as ErrorBody) : null;
}

/** The HTTP status of a failed $fetch, if it got a response. */
export function apiErrorStatus(err: unknown): number | undefined {
  const e = err as { statusCode?: unknown; status?: unknown } | null;
  const status = e?.statusCode ?? e?.status;
  return typeof status === "number" ? status : undefined;
}

/**
 * A human-readable message: the problem's `detail`, else its `title`, else whatever the error carries.
 * For a validation problem with several invalid fields, `detail` is only a count ("2 fields are invalid"),
 * so the field messages themselves are shown instead.
 */
export function apiErrorMessage(
  err: unknown,
  fallback = "Something went wrong",
): string {
  const text = bodyMessage(apiErrorBody(err));
  if (text) return text;
  const message = (err as { message?: unknown } | null)?.message;
  return typeof message === "string" && message ? message : fallback;
}

/**
 * The same for a failed raw `fetch()` (streamed uploads, deletes with an access token), whose body
 * isn't parsed for us: reads the response body and falls back to `fallback`.
 */
export async function responseErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  return (
    bodyMessage(
      body && typeof body === "object" ? (body as ErrorBody) : null,
    ) ?? fallback
  );
}

/**
 * The invalid fields of a 400. Legacy bodies list messages like
 * "ingredients.2.unit is required"; their first word is taken as the path.
 */
export function apiFieldErrors(err: unknown): FieldError[] {
  const body = apiErrorBody(err);
  if (Array.isArray(body?.errors)) {
    return body.errors.filter(isFieldError);
  }
  const legacy = body?.message;
  const messages = Array.isArray(legacy) ? legacy : [];
  return messages
    .filter((m): m is string => typeof m === "string")
    .map((message) => ({
      field: (message.split(" ")[0] ?? "").replace(/\.(\d+)(?=\.|$)/g, "[$1]"),
      message,
    }));
}

/**
 * Whether the error is a specific problem, e.g. `isProblem(err, 'slot-has-entries')`.
 * `legacyCode` matches the `code` field services sent before Problem Details.
 */
export function isProblem(
  err: unknown,
  slug: string,
  legacyCode?: string,
): boolean {
  const body = apiErrorBody(err);
  if (body?.type === PROBLEM_TYPE_BASE + slug) return true;
  return legacyCode !== undefined && body?.code === legacyCode;
}

function bodyMessage(body: ErrorBody | null): string | undefined {
  const errors = Array.isArray(body?.errors)
    ? body.errors.filter(isFieldError)
    : [];
  if (errors.length > 1)
    return [...new Set(errors.map((e) => e.message))].join(", ");
  return firstString(
    body?.detail,
    body?.title,
    legacyMessage(body),
    body?.error,
  );
}

function legacyMessage(body: ErrorBody | null): string | undefined {
  const message = body?.message;
  if (Array.isArray(message))
    return message.filter((m) => typeof m === "string").join(", ") || undefined;
  return typeof message === "string" ? message : undefined;
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value) return value;
  }
  return undefined;
}

function isFieldError(value: unknown): value is FieldError {
  const v = value as Partial<FieldError> | null;
  return typeof v?.field === "string" && typeof v?.message === "string";
}
