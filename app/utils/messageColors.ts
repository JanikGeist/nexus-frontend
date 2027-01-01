/**
 * The text colours a share message may use: the editor's swatches, and the
 * only colours the sanitizer lets through. A message stores the colour as an
 * inline `style="color: …"` (TipTap's Color extension); on display the style
 * is dropped and the colour becomes the matching class, so no author-written
 * CSS ever reaches a public share page (TKT-127).
 *
 * `rgb` is how a browser reports the hex once TipTap has re-parsed stored
 * content, so both spellings are recognised.
 */
export const MESSAGE_COLORS = [
  {
    label: "Red",
    hex: "#ef4444",
    rgb: "rgb(239, 68, 68)",
    class: "text-red-500 dark:text-red-400",
  },
  {
    label: "Amber",
    hex: "#f59e0b",
    rgb: "rgb(245, 158, 11)",
    class: "text-amber-500 dark:text-amber-400",
  },
  {
    label: "Green",
    hex: "#10b981",
    rgb: "rgb(16, 185, 129)",
    class: "text-emerald-500 dark:text-emerald-400",
  },
  {
    label: "Blue",
    hex: "#3b82f6",
    rgb: "rgb(59, 130, 246)",
    class: "text-blue-500 dark:text-blue-400",
  },
  {
    label: "Purple",
    hex: "#8b5cf6",
    rgb: "rgb(139, 92, 246)",
    class: "text-violet-500 dark:text-violet-400",
  },
] as const;

/**
 * The class for an inline style's text colour, or null when the style isn't
 * exactly one palette colour.
 */
export function messageColorClass(style: string): string | null {
  const match = /^\s*color\s*:\s*([^;]+?)\s*;?\s*$/i.exec(style);
  if (!match) return null;
  const value = match[1]!.toLowerCase().replace(/\s+/g, "");
  const color = MESSAGE_COLORS.find(
    (c) => c.hex === value || c.rgb.replace(/\s+/g, "") === value,
  );
  return color?.class ?? null;
}
