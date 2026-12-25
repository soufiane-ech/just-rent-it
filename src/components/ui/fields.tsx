"use client";

import { type ComponentProps, type ReactNode, useId } from "react";
import { cn } from "@/lib/cn";
import { FieldErrorText, useFieldError } from "./action-form";

const control =
  "block w-full rounded-md border bg-white px-3 text-[0.95rem] text-text placeholder:text-text-subtle transition-colors focus:border-ink-700 focus:outline-none focus:ring-2 focus:ring-ink-700/20 disabled:bg-sand-100 disabled:text-text-subtle aria-[invalid=true]:border-danger-600";

type BaseProps = { label: ReactNode; name: string; hint?: ReactNode; className?: string; optionalLabel?: string; errorName?: string };

function useField(name: string, errorName?: string) {
  const id = useId();
  const error = useFieldError(errorName ?? name);
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return { id, error, hintId, errorId };
}

function Label({ htmlFor, children, optionalLabel, required }: { htmlFor: string; children: ReactNode; optionalLabel?: string; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline gap-2 text-sm font-semibold text-text">
      <span>{children}</span>
      {!required && optionalLabel ? <span className="text-xs font-normal text-text-subtle">{optionalLabel}</span> : null}
    </label>
  );
}

export function TextField({ label, name, hint, className, optionalLabel, errorName, ...input }: BaseProps & Omit<ComponentProps<"input">, "name">) {
  const f = useField(name, errorName);
  return (
    <div className={className}>
      <Label htmlFor={f.id} optionalLabel={optionalLabel} required={input.required}>{label}</Label>
      <input
        id={f.id}
        name={name}
        className={cn(control, "h-11")}
        aria-invalid={f.error ? true : undefined}
        aria-describedby={cn(hint ? f.hintId : "", f.error ? f.errorId : "") || undefined}
        {...input}
      />
      {hint ? <p id={f.hintId} className="mt-1.5 text-xs text-text-muted">{hint}</p> : null}
      <FieldErrorText id={f.errorId} code={f.error} />
    </div>
  );
}

export function TextAreaField({ label, name, hint, className, optionalLabel, errorName, ...input }: BaseProps & Omit<ComponentProps<"textarea">, "name">) {
  const f = useField(name, errorName);
  return (
    <div className={className}>
      <Label htmlFor={f.id} optionalLabel={optionalLabel} required={input.required}>{label}</Label>
      <textarea
        id={f.id}
        name={name}
        rows={input.rows ?? 4}
        className={cn(control, "py-2.5 leading-relaxed")}
        aria-invalid={f.error ? true : undefined}
        aria-describedby={cn(hint ? f.hintId : "", f.error ? f.errorId : "") || undefined}
        {...input}
      />
      {hint ? <p id={f.hintId} className="mt-1.5 text-xs text-text-muted">{hint}</p> : null}
      <FieldErrorText id={f.errorId} code={f.error} />
    </div>
  );
}

export function SelectField({ label, name, hint, className, optionalLabel, errorName, children, ...input }: BaseProps & Omit<ComponentProps<"select">, "name">) {
  const f = useField(name, errorName);
  return (
    <div className={className}>
      <Label htmlFor={f.id} optionalLabel={optionalLabel} required={input.required}>{label}</Label>
      <select
        id={f.id}
        name={name}
        className={cn(control, "h-11 pe-8")}
        aria-invalid={f.error ? true : undefined}
        aria-describedby={cn(hint ? f.hintId : "", f.error ? f.errorId : "") || undefined}
        {...input}
      >
        {children}
      </select>
      {hint ? <p id={f.hintId} className="mt-1.5 text-xs text-text-muted">{hint}</p> : null}
      <FieldErrorText id={f.errorId} code={f.error} />
    </div>
  );
}

export function CheckboxField({ label, name, hint, className, errorName, ...input }: Omit<BaseProps, "optionalLabel"> & Omit<ComponentProps<"input">, "name" | "type">) {
  const f = useField(name, errorName);
  return (
    <div className={className}>
      <div className="flex items-start gap-3">
        <input
          id={f.id}
          type="checkbox"
          name={name}
          className="mt-0.5 h-5 w-5 shrink-0 rounded border-sand-400 accent-ink-800"
          aria-invalid={f.error ? true : undefined}
          aria-describedby={cn(hint ? f.hintId : "", f.error ? f.errorId : "") || undefined}
          {...input}
        />
        <label htmlFor={f.id} className="text-sm text-text">
          {label}
          {hint ? <span id={f.hintId} className="mt-0.5 block text-xs text-text-muted">{hint}</span> : null}
        </label>
      </div>
      <FieldErrorText id={f.errorId} code={f.error} />
    </div>
  );
}

/** Groups related inputs with an accessible legend. */
export function Fieldset({ legend, description, children, className }: { legend: ReactNode; description?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="text-base font-semibold text-text">{legend}</legend>
      {description ? <p className="mt-0.5 text-sm text-text-muted">{description}</p> : null}
      <div className="mt-4 grid gap-4">{children}</div>
    </fieldset>
  );
}
