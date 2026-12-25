import { twMerge } from "tailwind-merge";

/**
 * Joins class names and resolves Tailwind conflicts: when a caller's `className` overrides a
 * component's base classes (e.g. `absolute` vs `relative`, `text-clay-700` vs `text-white`), the
 * LAST one wins. Without this, the winner depended on stylesheet order (real bugs: hidden
 * favourite button, invisible CTA label).
 */
export function cn(...parts: (string | false | null | undefined)[]): string {
  return twMerge(parts.filter(Boolean).join(" "));
}
