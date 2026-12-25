"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { respondToRequestAction, sendQuoteAction } from "@/app/[locale]/pro/actions";
import { useRouter } from "@/i18n/navigation";
import { ActionForm, SubmitButton } from "../ui/action-form";
import { Button } from "../ui/button";
import { SelectField, TextAreaField, TextField } from "../ui/fields";

export function RespondForm({ requestId, canAccept }: { requestId: string; canAccept: boolean }) {
  const t = useTranslations("pro.requests");
  const router = useRouter();
  return (
    <ActionForm action={respondToRequestAction} onSuccess={() => router.refresh()} className="grid gap-4">
      <input type="hidden" name="requestId" value={requestId} />
      <TextAreaField label={t("note")} name="note" rows={3} maxLength={1500} optionalLabel={t("optional")} hint={t("noteHint")} />
      <div className="flex flex-wrap gap-2">
        {canAccept ? <SubmitButton name="action" value="accept">{t("accept")}</SubmitButton> : null}
        <SubmitButton name="action" value="request_info" variant="secondary">{t("requestInfo")}</SubmitButton>
        <SubmitButton name="action" value="reject" variant="danger">{t("reject")}</SubmitButton>
      </div>
      <p className="text-xs text-text-muted">{t("acceptNote")}</p>
    </ActionForm>
  );
}

type Item = { key: number; productId: string; quantity: string; amount: string };
type Fee = { key: number; label: string; amount: string };

export function QuoteForm({
  requestId,
  products,
  defaults,
}: {
  requestId: string;
  products: { id: string; title: string }[];
  defaults: { startsAt: string; endsAt: string; productId: string; quantity: number; amount: string };
}) {
  const t = useTranslations("pro.quoteForm");
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([{ key: 0, productId: defaults.productId, quantity: String(defaults.quantity), amount: defaults.amount }]);
  const [fees, setFees] = useState<Fee[]>([]);
  const [seq, setSeq] = useState(1);
  return (
    <ActionForm action={sendQuoteAction} onSuccess={() => router.refresh()} className="grid gap-5">
      <input type="hidden" name="requestId" value={requestId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label={t("start")} name="startsAt" type="datetime-local" defaultValue={defaults.startsAt} required step={900} />
        <TextField label={t("end")} name="endsAt" type="datetime-local" defaultValue={defaults.endsAt} required step={900} />
      </div>
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-semibold">{t("items")}</legend>
        {items.map((it, i) => (
          <div key={it.key} className="grid items-end gap-2 rounded-md border border-sand-300 p-3 sm:grid-cols-[1fr_6rem_8rem_auto]">
            <SelectField label={t("product")} name="item_productId" defaultValue={it.productId} required>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </SelectField>
            <TextField label={t("quantity")} name="item_quantity" type="number" min={1} defaultValue={it.quantity} required />
            <TextField label={t("lineAmount")} name="item_amount" inputMode="decimal" defaultValue={it.amount} required hint={i === 0 ? t("lineAmountHint") : undefined} />
            {items.length > 1 ? (
              <Button variant="ghost" size="sm" onClick={() => setItems(items.filter((x) => x.key !== it.key))} aria-label={t("removeItem")}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </Button>
            ) : <span />}
          </div>
        ))}
        {items.length < 10 ? (
          <div>
            <Button variant="secondary" size="sm" onClick={() => { setItems([...items, { key: seq, productId: products[0]?.id ?? "", quantity: "1", amount: "" }]); setSeq(seq + 1); }}>
              <Plus className="h-4 w-4" aria-hidden />
              {t("addItem")}
            </Button>
          </div>
        ) : null}
      </fieldset>
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-semibold">{t("fees")}</legend>
        {fees.map((f) => (
          <div key={f.key} className="grid items-end gap-2 sm:grid-cols-[1fr_8rem_auto]">
            <TextField label={t("feeLabel")} name="fee_label" defaultValue={f.label} maxLength={80} required />
            <TextField label={t("feeAmount")} name="fee_amount" inputMode="decimal" defaultValue={f.amount} required />
            <Button variant="ghost" size="sm" onClick={() => setFees(fees.filter((x) => x.key !== f.key))} aria-label={t("removeFee")}>
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        ))}
        {fees.length < 5 ? (
          <div>
            <Button variant="secondary" size="sm" onClick={() => { setFees([...fees, { key: seq, label: "", amount: "" }]); setSeq(seq + 1); }}>
              <Plus className="h-4 w-4" aria-hidden />
              {t("addFee")}
            </Button>
          </div>
        ) : null}
      </fieldset>
      <TextAreaField label={t("conditions")} name="conditions" rows={3} maxLength={3000} optionalLabel={t("optional")} />
      <TextField label={t("validDays")} name="validDays" type="number" min={1} max={30} defaultValue={7} required className="max-w-40" />
      <div>
        <SubmitButton>{t("send")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
