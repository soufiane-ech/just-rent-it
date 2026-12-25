"use client";

import { useTranslations } from "next-intl";
import { cancelBlockAction, createBlockAction } from "@/app/[locale]/pro/actions";
import { useRouter } from "@/i18n/navigation";
import { ActionForm, SubmitButton } from "../ui/action-form";
import { SelectField, TextField } from "../ui/fields";

export function BlockForm({ products, minLocal }: { products: { id: string; title: string }[]; minLocal: string }) {
  const t = useTranslations("pro.calendar");
  const router = useRouter();
  return (
    <ActionForm action={createBlockAction} onSuccess={() => router.refresh()} resetOnSuccess className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label={t("product")} name="productId" required defaultValue="">
          <option value="" disabled>{t("chooseProduct")}</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </SelectField>
        <SelectField label={t("kind")} name="kind" defaultValue="external_reservation">
          {(["external_reservation", "maintenance", "blocked"] as const).map((k) => (
            <option key={k} value={k}>{t(`kinds.${k}`)}</option>
          ))}
        </SelectField>
        <TextField label={t("start")} name="startsAt" type="datetime-local" required step={900} defaultValue={minLocal} />
        <TextField label={t("end")} name="endsAt" type="datetime-local" required step={900} />
        <TextField label={t("quantity")} name="quantity" type="number" min={1} defaultValue={1} required />
        <TextField label={t("note")} name="note" maxLength={300} optionalLabel={t("optional")} />
      </div>
      <p className="text-xs text-text-muted">{t("blockHint")}</p>
      <div>
        <SubmitButton>{t("addBlock")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function CancelBlockButton({ id }: { id: string }) {
  const t = useTranslations("pro.calendar");
  const router = useRouter();
  return (
    <ActionForm action={cancelBlockAction} onSuccess={() => router.refresh()} showSuccess={false}>
      <input type="hidden" name="id" value={id} />
      <SubmitButton variant="link" size="sm" className="text-danger-700">{t("removeBlock")}</SubmitButton>
    </ActionForm>
  );
}
