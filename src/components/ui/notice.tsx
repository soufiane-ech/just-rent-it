import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "info" | "success" | "warning" | "danger";

const tones: Record<Tone, { box: string; Icon: typeof Info }> = {
  info: { box: "border-info-700/25 bg-info-50 text-info-700", Icon: Info },
  success: { box: "border-leaf-700/25 bg-leaf-100 text-leaf-700", Icon: CheckCircle2 },
  warning: { box: "border-warning-700/25 bg-warning-50 text-warning-700", Icon: AlertTriangle },
  danger: { box: "border-danger-700/25 bg-danger-50 text-danger-700", Icon: XCircle },
};

/** Inline status message. Icons + text: status is never conveyed by colour alone. */
export function Notice({ tone = "info", title, children, className, role }: { tone?: Tone; title?: ReactNode; children?: ReactNode; className?: string; role?: "status" | "alert" }) {
  const { box, Icon } = tones[tone];
  return (
    <div role={role} className={cn("flex gap-3 rounded-md border px-4 py-3 text-sm", box, className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 text-text">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn(title ? "mt-0.5" : "", "text-text-muted [&_a]:underline")}>{children}</div> : null}
      </div>
    </div>
  );
}
