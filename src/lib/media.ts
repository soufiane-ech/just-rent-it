/**
 * Public image URL helpers (safe for client and server). Images are stored as pre-optimised
 * WebP variants: `${key}-${width}.webp`.
 */
export const PRODUCT_IMAGE_WIDTHS = [480, 960, 1600] as const;
export const LOGO_WIDTHS = [128, 256] as const;
export const COVER_WIDTHS = [960, 1600] as const;

const base = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? "").replace(/\/$/, "") || "/media";

export function mediaUrl(key: string, width: number): string {
  return `${base}/${key}-${width}.webp`;
}

export function mediaSrcSet(key: string, widths: readonly number[]): string {
  return widths.map((w) => `${mediaUrl(key, w)} ${w}w`).join(", ");
}
