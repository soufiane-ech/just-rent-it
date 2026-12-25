"use client";

import { useTranslations } from "next-intl";
import { type ComponentProps, createContext, type ReactNode, useActionState, useContext, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/cn";
import { Button, type ButtonSize, type ButtonVariant } from "./button";
import { Notice } from "./notice";

const FormStateContext = createContext<ActionState>(null);
export const useFormState = () => useContext(FormStateContext);

type Action = (state: ActionState, form: FormData) => Promise<ActionState>;

/**
 * Progressive-enhancement form bound to a Server Action. Works without JavaScript (native form
 * post); with JavaScript it shows pending state, field errors and status messages (aria-live).
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  showSuccess = true,
  onSuccess,
  ...rest
}: Omit<ComponentProps<"form">, "action" | "onSubmit"> & {
  action: Action;
  children: ReactNode;
  resetOnSuccess?: boolean;
  showSuccess?: boolean;
  onSuccess?: (state: ActionState) => void;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const handled = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!state || state.nonce === handled.current) return;
    handled.current = state.nonce;
    if (state.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.(state);
    } else {
      // Move focus to the first invalid field for keyboard and screen-reader users.
      const first = ref.current?.querySelector<HTMLElement>("[aria-invalid='true']");
      first?.focus();
    }
  }, [state, resetOnSuccess, onSuccess]);

  return (
    <FormStateContext.Provider value={state}>
      <form ref={ref} action={formAction} className={className} noValidate {...rest}>
        {children}
        <FormMessage showSuccess={showSuccess} />
      </form>
    </FormStateContext.Provider>
  );
}

function FormMessage({ showSuccess }: { showSuccess: boolean }) {
  const state = useFormState();
  const t = useTranslations();
  return (
    <div aria-live="polite" className="empty:hidden">
      {state && !state.ok && state.error ? (
        <Notice tone="danger" role="alert" className="mt-4">
          {t(`errors.${state.error}` as never)}
        </Notice>
      ) : null}
      {state?.ok && showSuccess && state.message ? (
        <Notice tone="success" role="status" className="mt-4">
          {t(`success.${state.message}` as never)}
        </Notice>
      ) : null}
    </div>
  );
}

export function SubmitButton({ children, variant = "primary", size = "md", className, name, value, pendingLabel }: { children: ReactNode; variant?: ButtonVariant; size?: ButtonSize; className?: string; name?: string; value?: string; pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size={size} className={className} disabled={pending} aria-busy={pending} name={name} value={value}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}

/** Field-level error for `name`, linked via aria-describedby. */
export function useFieldError(name: string): string | undefined {
  const state = useFormState();
  return state?.fieldErrors?.[name];
}

export function FieldErrorText({ id, code, className }: { id: string; code?: string; className?: string }) {
  const t = useTranslations("validation");
  if (!code) return null;
  return (
    <p id={id} className={cn("mt-1.5 text-sm font-medium text-danger-700", className)}>
      {t(code as never)}
    </p>
  );
}
