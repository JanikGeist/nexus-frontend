import DOMPurify from "dompurify";
import { marked } from "marked";

// Recipe descriptions are Markdown written by the recipe's owner. They are
// rendered with v-html, so the output is sanitised against an explicit
// allowlist: no images, no raw HTML beyond these tags, and links only to
// http(s) and mailto.
const ALLOWED_TAGS = [
  "p",
  "br",
  "strong",
  "em",
  "h2",
  "h3",
  "ul",
  "ol",
  "li",
  "a",
];
const ALLOWED_ATTR = ["href", "target", "rel"];
const ALLOWED_URI_REGEXP = /^(?:https?:|mailto:)/i;

let hookInstalled = false;

// DOMPurify drops `target` by default; links open in a new tab, so it is set
// after sanitising, together with rel to cut the opener reference.
function installLinkHook() {
  if (hookInstalled) return;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "A" && node.hasAttribute("href")) {
      node.setAttribute("target", "_blank");
      node.setAttribute("rel", "noopener noreferrer");
    }
  });
  hookInstalled = true;
}

/**
 * Markdown → sanitised HTML. Client only (DOMPurify needs a DOM): returns ''
 * during SSR, so render the result inside <ClientOnly> to avoid a hydration
 * mismatch.
 */
export function renderMarkdown(markdown: string | null | undefined): string {
  if (!markdown) return "";
  if (!import.meta.client) return "";
  installLinkHook();
  const html = marked.parse(markdown, {
    async: false,
    gfm: true,
    breaks: true,
  });
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP,
  });
}
