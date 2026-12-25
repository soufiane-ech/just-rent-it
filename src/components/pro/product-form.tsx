"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { saveProductAction } from "@/app/[locale]/pro/actions";
import { useRouter } from "@/i18n/navigation";
import type { FormAttribute } from "@/server/services/pro-view";
import { ActionForm, SubmitButton, useFieldError } from "../ui/action-form";
import { CheckboxField, Fieldset, SelectField, TextAreaField, TextField } from "../ui/fields";

export type ProductDefaults = {
  id?: string;
  title: string;
  description: string;
  categoryId: string;
  cityId: string;
  condition: string;
  pricingMode: "priced" | "quote";
  priceHour: string;
  priceDay: string;
  priceWeek: string;
  totalQuantity: number;
  unavailableQuantity: number;
  minRentalHours: string;
  deposit: string;
  rentalConditions: string;
  pickupAvailable: boolean;
  deliveryAvailable: boolean;
  deliveryInfo: string;
  attributes: Record<string, string | number | boolean>;
};

function AttributeField({ a, value }: { a: FormAttribute; value: string | number | boolean | undefined }) {
  const t = useTranslations("pro.productForm");
  const name = `attr_${a.key}`;
  const label = a.unit ? `${a.label} (${a.unit})` : a.label;
  const optional = a.isRequired ? undefined : t("optional");
  if (a.type === "boolean") {
    return (
      <SelectField label={label} name={name} defaultValue={value === true ? "true" : value === false ? "false" : ""} errorName={name} optionalLabel={optional} required={a.isRequired}>
        <option value="">—</option>
        <option value="true">{t("yes")}</option>
        <option value="false">{t("no")}</option>
      </SelectField>
    );
  }
  if (a.type === "select") {
    return (
      <SelectField label={label} name={name} defaultValue={value === undefined ? "" : String(value)} optionalLabel={optional} required={a.isRequired}>
        <option value="">—</option>
        {a.options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </SelectField>
    );
  }
  return (
    <TextField
      label={label}
      name={name}
      type={a.type === "number" ? "number" : "text"}
      step={a.type === "number" ? "any" : undefined}
      defaultValue={value === undefined ? "" : String(value)}
      optionalLabel={optional}
      required={a.isRequired}
      maxLength={120}
    />
  );
}

function FulfillmentError() {
  const t = useTranslations("validation");
  const e = useFieldError("pickupAvailable");
  return e ? <p className="text-sm font-medium text-danger-700">{t(e as never)}</p> : null;
}

export function ProductForm({
  defaults,
  cities,
  categoryGroups,
  attributesByCategory,
  disabled,
}: {
  defaults: ProductDefaults;
  cities: { id: string; name: string }[];
  categoryGroups: { id: string; name: string; children: { id: string; name: string }[] }[];
  attributesByCategory: Record<string, FormAttribute[]>;
  disabled?: boolean;
}) {
  const t = useTranslations("pro.productForm");
  const router = useRouter();
  const [categoryId, setCategoryId] = useState(defaults.categoryId);
  const [mode, setMode] = useState(defaults.pricingMode);
  const attrs = attributesByCategory[categoryId] ?? [];
  return (
    <ActionForm action={saveProductAction} onSuccess={() => router.refresh()} className="grid gap-8">
      {defaults.id ? <input type="hidden" name="productId" value={defaults.id} /> : null}
      <fieldset disabled={disabled} className="grid gap-8 disabled:opacity-70">
        <Fieldset legend={t("basics")}>
          <TextField label={t("title")} name="title" defaultValue={defaults.title} required maxLength={120} hint={t("titleHint")} />
          <TextAreaField label={t("description")} name="description" defaultValue={defaults.description} rows={6} required maxLength={5000} hint={t("descriptionHint")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label={t("category")} name="categoryId" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
              <option value="" disabled>{t("chooseCategory")}</option>
              {categoryGroups.map((g) => (
                <optgroup key={g.id} label={g.name}>
                  <option value={g.id}>{g.name}</option>
                  {g.children.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </optgroup>
              ))}
            </SelectField>
            <SelectField label={t("city")} name="cityId" defaultValue={defaults.cityId} required>
              <option value="" disabled>{t("chooseCity")}</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </SelectField>
            <SelectField label={t("condition")} name="condition" defaultValue={defaults.condition} optionalLabel={t("optional")}>
              <option value="">—</option>
              {(["new", "like_new", "good", "fair"] as const).map((c) => (
                <option key={c} value={c}>{t(`conditions.${c}`)}</option>
              ))}
            </SelectField>
          </div>
        </Fieldset>

        {attrs.length ? (
          <Fieldset legend={t("specs")} description={t("specsHint")}>
            <div className="grid gap-4 sm:grid-cols-2">
              {attrs.map((a) => (
                <AttributeField key={`${categoryId}-${a.key}`} a={a} value={defaults.attributes[a.key]} />
              ))}
            </div>
          </Fieldset>
        ) : null}

        <fieldset>
          <legend className="text-base font-semibold">{t("pricing")}</legend>
          <p className="mt-0.5 text-sm text-text-muted">{t("pricingHint")}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {(["priced", "quote"] as const).map((m) => (
              <label key={m} className="flex cursor-pointer gap-3 rounded-md border border-sand-300 p-3 has-[:checked]:border-ink-700 has-[:checked]:bg-ink-50">
                <input type="radio" name="pricingMode" value={m} checked={mode === m} onChange={() => setMode(m)} className="mt-1 accent-ink-800" />
                <span>
                  <span className="block text-sm font-semibold">{t(`mode.${m}`)}</span>
                  <span className="block text-xs text-text-muted">{t(`mode.${m}Hint`)}</span>
                </span>
              </label>
            ))}
          </div>
          {mode === "priced" ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <TextField label={t("priceHour")} name="priceHour" inputMode="decimal" defaultValue={defaults.priceHour} optionalLabel={t("optional")} />
              <TextField label={t("priceDay")} name="priceDay" inputMode="decimal" defaultValue={defaults.priceDay} optionalLabel={t("optional")} />
              <TextField label={t("priceWeek")} name="priceWeek" inputMode="decimal" defaultValue={defaults.priceWeek} optionalLabel={t("optional")} />
            </div>
          ) : null}
        </fieldset>

        <Fieldset legend={t("stock")} description={t("stockHint")}>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField label={t("totalQuantity")} name="totalQuantity" type="number" min={1} max={100000} defaultValue={defaults.totalQuantity} required />
            <TextField label={t("unavailableQuantity")} name="unavailableQuantity" type="number" min={0} max={100000} defaultValue={defaults.unavailableQuantity} hint={t("unavailableHint")} />
            <TextField label={t("minRentalHours")} name="minRentalHours" type="number" min={1} max={8760} defaultValue={defaults.minRentalHours} optionalLabel={t("optional")} />
          </div>
        </Fieldset>

        <Fieldset legend={t("terms")}>
          <TextField label={t("deposit")} name="deposit" inputMode="decimal" defaultValue={defaults.deposit} optionalLabel={t("optional")} hint={t("depositHint")} />
          <TextAreaField label={t("rentalConditions")} name="rentalConditions" defaultValue={defaults.rentalConditions} rows={3} maxLength={3000} optionalLabel={t("optional")} hint={t("conditionsHint")} />
          <div className="grid gap-2">
            <CheckboxField name="pickupAvailable" label={t("pickup")} defaultChecked={defaults.pickupAvailable} />
            <CheckboxField name="deliveryAvailable" label={t("delivery")} defaultChecked={defaults.deliveryAvailable} />
            <FulfillmentError />
          </div>
          <TextField label={t("deliveryInfo")} name="deliveryInfo" defaultValue={defaults.deliveryInfo} maxLength={500} optionalLabel={t("optional")} hint={t("deliveryInfoHint")} />
        </Fieldset>
      </fieldset>
      {!disabled ? (
        <div>
          <SubmitButton>{defaults.id ? t("save") : t("create")}</SubmitButton>
        </div>
      ) : null}
    </ActionForm>
  );
}
