import DOMPurify from "dompurify";

/**
 * Sanitizes a rich-text share message before rendering with v-html.
 *
 * The message is authored by the share creator but displayed to anyone who
 * opens the link (including unauthenticated visitors), so it must be treated as
 * untrusted. We allow only the inline formatting the editor can produce
 * (bold / italic / underline / strikethrough / colored spans) and drop
 * everything else. DOMPurify additionally strips dangerous CSS from `style`.
 *
 * Runs client-side only — DOMPurify needs a DOM. Returns '' during SSR; the
 * message is always fetched client-side so it renders after hydration.
 */
export function sanitizeMessageHtml(html: string | null | undefined): string {
  if (!html) return "";
  if (!import.meta.client) return "";
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ["p", "br", "strong", "b", "em", "i", "u", "s", "span"],
    ALLOWED_ATTR: ["style"],
  });
}
