import DOMPurify, { type DOMPurify as DOMPurifyInstance } from "dompurify";
import { messageColorClass } from "./messageColors";

// An instance of its own, so the colour hook below never runs for other
// sanitizers (renderMarkdown hooks the default instance).
let purifier: DOMPurifyInstance | null = null;

function messagePurifier(): DOMPurifyInstance {
  if (purifier) return purifier;
  purifier = DOMPurify(window);
  // `style` is only let through to be read here: a palette colour becomes its
  // class, and the style itself is always removed. `class` isn't allowed on
  // input, so the only classes in the output are palette ones.
  purifier.addHook("afterSanitizeAttributes", (node) => {
    const style = node.getAttribute("style");
    if (style === null) return;
    node.removeAttribute("style");
    const cls = node.tagName === "SPAN" ? messageColorClass(style) : null;
    if (cls) node.setAttribute("class", cls);
  });
  return purifier;
}

/**
 * Sanitizes a rich-text share message before rendering with v-html.
 *
 * The message is authored by the share creator but displayed to anyone who
 * opens the link (including unauthenticated visitors), so it must be treated as
 * untrusted. We allow only the inline formatting the editor can produce
 * (bold / italic / underline / strikethrough / palette-coloured spans) and
 * drop everything else, including every inline style (TKT-127).
 *
 * Runs client-side only — DOMPurify needs a DOM. Returns '' during SSR; the
 * message is always fetched client-side so it renders after hydration.
 */
export function sanitizeMessageHtml(html: string | null | undefined): string {
  if (!html) return "";
  if (!import.meta.client) return "";
  return messagePurifier().sanitize(html, {
    ALLOWED_TAGS: ["p", "br", "strong", "b", "em", "i", "u", "s", "span"],
    ALLOWED_ATTR: ["style"],
  });
}
