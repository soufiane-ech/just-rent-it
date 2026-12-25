import { cn } from "@/lib/cn";

/**
 * Just Rent It mark — "the loop": a ring that opens and returns on itself (rent → return →
 * rent again), echoing the historical circular symbol. The terracotta arc is the moment of use;
 * the teal ring is the trusted business that keeps the object in circulation.
 */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("shrink-0", className)} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title ? <title>{title}</title> : null}
      <circle cx="20" cy="20" r="20" fill="#0F4C45" />
      <path d="M20 8.5a11.5 11.5 0 1 1-10.9 7.8" fill="none" stroke="#F6F3EE" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M9.1 16.3A11.5 11.5 0 0 1 20 8.5" fill="none" stroke="#D9622B" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M5.6 13.2l3.6 3.3 3.8-3" fill="none" stroke="#D9622B" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="20" cy="20" r="3.4" fill="#D9622B" />
    </svg>
  );
}

export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)} dir="ltr">
      <LogoMark className="h-8 w-8" />
      <span className={cn("text-[1.2rem] leading-none tracking-tight", inverted ? "text-white" : "text-ink-800")}>
        <span className="font-medium">just</span>
        <span className="font-bold">rent</span>
        <span className="font-medium">it</span>
      </span>
    </span>
  );
}
