"use client";

import type { ComponentProps, ReactNode } from "react";
import { useRouter } from "@/i18n/navigation";
import type { ActionState } from "@/lib/action-state";
import { ActionForm } from "../ui/action-form";

type Action = (s: ActionState, f: FormData) => Promise<ActionState>;

/** ActionForm that refreshes server data after success (admin & dashboard tables). */
export function RefreshForm({
  action,
  children,
  confirm,
  ...rest
}: Omit<ComponentProps<"form">, "action" | "onSubmit"> & { action: Action; children: ReactNode; confirm?: string; resetOnSuccess?: boolean; showSuccess?: boolean }) {
  const router = useRouter();
  return (
    <ActionForm
      action={action}
      onSuccess={() => router.refresh()}
      onSubmitCapture={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      {...rest}
    >
      {children}
    </ActionForm>
  );
}
