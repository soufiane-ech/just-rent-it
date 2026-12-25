import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ZodError, type z } from "zod";
import { TransitionError } from "@/domain/state-machines";
import type { ActionState } from "@/lib/action-state";
import { AppError, mapDatabaseError } from "../errors";
import { logger } from "../logger";
import { fieldErrorsOf } from "../validation";

/** Converts FormData into a plain object (repeated keys become arrays). */
export function formToObject(form: FormData): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value !== "string") continue;
    const existing = out[key];
    if (existing === undefined) out[key] = value;
    else out[key] = Array.isArray(existing) ? [...existing, value] : [existing, value];
  }
  return out;
}

export function parseForm<S extends z.ZodType>(schema: S, form: FormData | Record<string, unknown>): z.infer<S> {
  const data = form instanceof FormData ? formToObject(form) : form;
  return schema.parse(data);
}

/**
 * Uniform error handling for Server Actions: validation and business errors become stable,
 * localisable codes; unexpected errors are logged server-side and never leak details.
 */
export async function runAction(fn: () => Promise<Omit<NonNullable<ActionState>, "ok"> | void>): Promise<ActionState> {
  try {
    const result = await fn();
    return { ok: true, ...(result ?? {}), nonce: Date.now() };
  } catch (err) {
    unstable_rethrow(err); // let redirect()/notFound() propagate
    if (err instanceof ZodError) return { ok: false, error: "validation", fieldErrors: fieldErrorsOf(err), nonce: Date.now() };
    if (err instanceof AppError) return { ok: false, error: err.code, fieldErrors: err.fieldErrors, nonce: Date.now() };
    if (err instanceof TransitionError) return { ok: false, error: "invalid_transition", nonce: Date.now() };
    const mapped = mapDatabaseError(err);
    if (mapped) return { ok: false, error: mapped.code, nonce: Date.now() };
    logger.error("action.unexpected_error", { error: err instanceof Error ? err.message : "unknown", stack: process.env.NODE_ENV === "production" ? undefined : (err as Error)?.stack });
    return { ok: false, error: "unexpected", nonce: Date.now() };
  }
}
