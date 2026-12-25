import { cn } from "@/lib/cn";

/**
 * The founders' Just Rent It logo (swirl + "Just Rent it"), taken from their original
 * presentation. Source files: public/brand/logo.png (full, 439×160) and
 * public/brand/logo-mark.png (swirl only, 256×256); favicons in src/app/icon.png and
 * src/app/apple-icon.png. To change the logo, replace these files (an SVG version can be dropped
 * in the same way). The wordmark is part of the image, so `alt` carries the brand name.
 */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return <img src="/brand/logo-mark.png" alt={title ?? ""} width={256} height={256} className={cn("h-8 w-8 shrink-0", className)} />;
}

/** `inverted`: for dark backgrounds — the logo's dark lettering is set on a light rounded plate. */
export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn("inline-flex items-center", inverted && "rounded-md bg-white px-2.5 py-1.5", className)} dir="ltr">
      <img src="/brand/logo.png" alt="Just Rent It" width={439} height={160} className="h-10 w-auto" />
    </span>
  );
}
