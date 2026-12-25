import type { ReactNode } from "react";

export function AuthCard({ title, description, children, footer }: { title: ReactNode; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div>
      <div className="rounded-lg border border-sand-300 bg-white p-6 shadow-card sm:p-8">
        <h1 className="text-2xl font-bold">{title}</h1>
        {description ? <p className="mt-1.5 text-sm text-text-muted">{description}</p> : null}
        <div className="mt-6">{children}</div>
      </div>
      {footer ? <div className="mt-5 text-center text-sm text-text-muted">{footer}</div> : null}
    </div>
  );
}
