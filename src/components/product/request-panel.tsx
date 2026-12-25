"use client";

import { CalendarCheck, CalendarX, Loader2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import { createRequestAction } from "@/app/[locale]/(site)/actions";
import { cn } from "@/lib/cn";
import { ActionForm, SubmitButton } from "../ui/action-form";
import { SelectField, TextAreaField, TextField } from "../ui/fields";

type Check =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "error"; code: string }
  | { state: "done"; available: boolean; remaining: number; totalCents: number | null };

function randomKey() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 32);
}

/**
 * Rental request / quote request form. The availability check and price shown here are
 * informational; the server re-validates everything and the business confirms the request.
 */
export function RequestPanel({
  productId,
  pricingMode,
  pickup,
  delivery,
  maxQuantity,
  minLocal,
}: {
  productId: string;
  pricingMode: "priced" | "quote";
  pickup: boolean;
  delivery: boolean;
  maxQuantity: number;
  minLocal: string;
}) {
  const t = useTranslations("request");
  const format = useFormatter();
  const [type, setType] = useState<"reservation" | "quote">(pricingMode === "quote" ? "quote" : "reservation");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [qty, setQty] = useState("1");
  const [checkState, setCheck] = useState<Check>({ state: "idle" });
  const [idempotencyKey] = useState(randomKey);
  const statusId = useId();

  useEffect(() => {
    if (!start || !end) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setCheck({ state: "loading" });
      try {
        const qs = new URLSearchParams({ productId, start, end, qty: qty || "1" });
        const res = await fetch(`/api/availability?${qs}`, { signal: ctrl.signal });
        const json = (await res.json()) as { error?: string; available?: boolean; remaining?: number; estimate?: { totalCents: number } | null };
        if (json.error) setCheck({ state: "error", code: json.error });
        else setCheck({ state: "done", available: Boolean(json.available), remaining: json.remaining ?? 0, totalCents: json.estimate?.totalCents ?? null });
      } catch (err) {
        if ((err as Error).name !== "AbortError") setCheck({ state: "error", code: "network" });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [productId, start, end, qty]);

  // Without both dates there is nothing to check (derived, not stored, state).
  const check: Check = start && end ? checkState : { state: "idle" };
  const unavailable = check.state === "done" && !check.available;

  return (
    <ActionForm action={createRequestAction} className="grid gap-4">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input type="hidden" name="type" value={type} />
      {pricingMode === "priced" ? (
        <div role="radiogroup" aria-label={t("typeLabel")} className="grid grid-cols-2 gap-1 rounded-md bg-sand-200 p-1">
          {(["reservation", "quote"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={type === v}
              onClick={() => setType(v)}
              className={cn("rounded px-3 py-2 text-sm font-semibold", type === v ? "bg-white shadow-card" : "text-text-muted hover:text-text")}
            >
              {t(`type.${v}`)}
            </button>
          ))}
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <TextField label={t("start")} name="startsAt" type="datetime-local" required min={minLocal} value={start} onChange={(e) => setStart(e.target.value)} step={900} />
        <TextField label={t("end")} name="endsAt" type="datetime-local" required min={start || minLocal} value={end} onChange={(e) => setEnd(e.target.value)} step={900} />
      </div>
      <p className="-mt-2 text-xs text-text-muted">{t("timezoneNote")}</p>
      <TextField label={t("quantity")} name="quantity" type="number" inputMode="numeric" min={1} max={maxQuantity} required value={qty} onChange={(e) => setQty(e.target.value)} />
      {pickup && delivery ? (
        <SelectField label={t("fulfillment")} name="fulfillment" defaultValue="either">
          <option value="either">{t("fulfillmentOptions.either")}</option>
          <option value="pickup">{t("fulfillmentOptions.pickup")}</option>
          <option value="delivery">{t("fulfillmentOptions.delivery")}</option>
        </SelectField>
      ) : (
        <input type="hidden" name="fulfillment" value={delivery ? "delivery" : "pickup"} />
      )}

      <div id={statusId} aria-live="polite" className="min-h-6 text-sm">
        {check.state === "loading" ? (
          <span className="inline-flex items-center gap-2 text-text-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            {t("checking")}
          </span>
        ) : null}
        {check.state === "error" ? <span className="font-medium text-danger-700">{t(`dateErrors.${check.code}` as never)}</span> : null}
        {check.state === "done" && check.available ? (
          <div className="rounded-md bg-leaf-100 p-3">
            <p className="inline-flex items-center gap-2 font-semibold text-leaf-700">
              <CalendarCheck className="h-4 w-4" aria-hidden />
              {t("available")}
            </p>
            {check.totalCents !== null && type === "reservation" ? (
              <p className="mt-1 text-text">
                {t("estimate")} <strong>{format.number(check.totalCents / 100, "mad")}</strong>
                <span className="block text-xs text-text-muted">{t("estimateNote")}</span>
              </p>
            ) : null}
          </div>
        ) : null}
        {unavailable ? (
          <p className="inline-flex items-center gap-2 rounded-md bg-danger-50 p-3 font-semibold text-danger-700">
            <CalendarX className="h-4 w-4" aria-hidden />
            {check.remaining > 0 ? t("onlyRemaining", { count: check.remaining }) : t("unavailable")}
          </p>
        ) : null}
      </div>

      <TextAreaField label={t("message")} name="message" rows={3} maxLength={1500} optionalLabel={t("optional")} hint={t("messageHint")} />
      <SubmitButton className="w-full" size="lg">
        {type === "quote" ? t("submitQuote") : t("submitReservation")}
      </SubmitButton>
      <p className="text-center text-xs text-text-muted">{t("noPaymentNote")}</p>
    </ActionForm>
  );
}
