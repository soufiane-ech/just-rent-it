import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";

/** Metric tile. Values always come from real records; "—" when there is no data yet. */
export function Stat({ label, value, icon: Icon, href, hint }: { label: string; value: ReactNode; icon: LucideIcon; href?: string; hint?: string }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-text-muted">{label}</p>
        <Icon className="h-4 w-4 text-clay-600" aria-hidden />
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-text-subtle">{hint}</p> : null}
    </>
  );
  return href ? (
    <Link href={href as never} className="block rounded-lg border border-sand-300 bg-white p-4 shadow-card hover:border-ink-700">{body}</Link>
  ) : (
    <div className="rounded-lg border border-sand-300 bg-white p-4 shadow-card">{body}</div>
  );
}
