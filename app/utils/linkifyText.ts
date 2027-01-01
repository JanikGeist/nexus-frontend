/** One piece of a comment body: either plain text or a URL to link. */
export interface TextSegment {
  text: string;
  href: string | null;
}

// Mirrors extractFirstUrl in nexus-vacations, so the link the card points at
// and the link in the body text are the same string. Any change here belongs
// in src/link-preview/extract-urls.ts too.
const URL_PATTERN = /https?:\/\/[^\s<>"']+/gi;

/** Closers that might end the URL, paired with the opener that keeps them. */
const BRACKETS: Record<string, string> = {
  ")": "(",
  "）": "（",
  "]": "[",
  "}": "{",
  ">": "<",
};

const SENTENCE_PUNCTUATION = new Set([".", ",", ";", ":", "!", "?", "'", '"']);

/**
 * Splits a comment body into text and link segments.
 *
 * Rendered with v-for rather than v-html on purpose: a comment body is written
 * by another member, so building HTML from it would mean trusting it. Segments
 * go through Vue's normal text interpolation, which escapes everything, and
 * only the href is ever treated as a URL — and only after it has parsed as an
 * http(s) one.
 *
 * This matters even when a link has a preview card: an unfurl that fails still
 * leaves the URL sitting in the body, and dead text is worse than what the
 * thread did before previews existed.
 */
export function linkifyText(body: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let cursor = 0;

  for (const match of body.matchAll(URL_PATTERN)) {
    const start = match.index ?? 0;
    const raw = match[0];
    const url = trimTrailingPunctuation(raw);

    if (start > cursor) {
      segments.push({ text: body.slice(cursor, start), href: null });
    }

    segments.push({ text: url, href: safeHref(url) });

    const trailing = raw.slice(url.length);
    if (trailing) segments.push({ text: trailing, href: null });

    cursor = start + raw.length;
  }

  if (cursor < body.length) {
    segments.push({ text: body.slice(cursor), href: null });
  }

  return segments;
}

/**
 * Strips punctuation that ended the sentence rather than the URL.
 *
 * A trailing bracket only goes when nothing in the URL opened it, so
 * "see https://x.test/a)" loses it but
 * "https://en.wikipedia.org/wiki/Lisbon_(disambiguation)" keeps it — a
 * disambiguation page is a plausible thing to paste into a trip thread, and
 * eating its bracket turns the link into a 404.
 */
function trimTrailingPunctuation(url: string): string {
  let end = url.length;

  while (end > 0) {
    const char = url[end - 1] as string;

    if (SENTENCE_PUNCTUATION.has(char)) {
      end--;
      continue;
    }

    const opener = BRACKETS[char];
    if (opener !== undefined) {
      const slice = url.slice(0, end);
      // More closers than openers means this one is not ours.
      if (slice.split(char).length > slice.split(opener).length) {
        end--;
        continue;
      }
    }

    break;
  }

  return url.slice(0, end);
}

/** Null for anything that is not an absolute http(s) URL. */
function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? url
      : null;
  } catch {
    return null;
  }
}
