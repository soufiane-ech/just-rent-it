"use client";

import { useTranslations } from "next-intl";
import { saveBusinessProfileAction } from "@/app/[locale]/pro/actions";
import { useRouter } from "@/i18n/navigation";
import { ActionForm, SubmitButton, useFieldError } from "../ui/action-form";
import { Fieldset, SelectField, TextAreaField, TextField } from "../ui/fields";

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export type ProfileDefaults = {
  name: string;
  description: string | null;
  cityId: string | null;
  address: string | null;
  serviceArea: string | null;
  publicPhone: string | null;
  whatsappPhone: string | null;
  publicEmail: string | null;
  website: string | null;
  rentalConditions: string | null;
  contactPersonName: string | null;
  professionalEmail: string | null;
  professionalPhone: string | null;
  registrationNumber: string | null;
  categoryIds: string[];
  hours: Partial<Record<(typeof DAYS)[number], { open: string; close: string } | null>> | null;
};

function CategoryError() {
  const t = useTranslations("validation");
  const e = useFieldError("categoryIds");
  return e ? <p className="text-sm font-medium text-danger-700">{t(e as never)}</p> : null;
}

export function BusinessProfileForm({
  defaults,
  cities,
  categories,
  disabled,
}: {
  defaults: ProfileDefaults;
  cities: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  disabled?: boolean;
}) {
  const t = useTranslations("pro.profileForm");
  const router = useRouter();
  return (
    <ActionForm action={saveBusinessProfileAction} onSuccess={() => router.refresh()} className="grid gap-8">
      <fieldset disabled={disabled} className="grid gap-8 disabled:opacity-70">
        <Fieldset legend={t("publicSection")} description={t("publicHint")}>
          <TextField label={t("name")} name="name" defaultValue={defaults.name} required maxLength={80} />
          <TextAreaField label={t("description")} name="description" defaultValue={defaults.description ?? ""} rows={5} maxLength={3000} hint={t("descriptionHint")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label={t("city")} name="cityId" defaultValue={defaults.cityId ?? ""} required>
              <option value="" disabled>{t("chooseCity")}</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </SelectField>
            <TextField label={t("address")} name="address" defaultValue={defaults.address ?? ""} maxLength={200} optionalLabel={t("optional")} />
          </div>
          <TextField label={t("serviceArea")} name="serviceArea" defaultValue={defaults.serviceArea ?? ""} maxLength={200} optionalLabel={t("optional")} hint={t("serviceAreaHint")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label={t("publicPhone")} name="publicPhone" type="tel" defaultValue={defaults.publicPhone ?? ""} dir="ltr" hint={t("phoneHint")} />
            <TextField label={t("whatsappPhone")} name="whatsappPhone" type="tel" defaultValue={defaults.whatsappPhone ?? ""} dir="ltr" optionalLabel={t("optional")} />
            <TextField label={t("publicEmail")} name="publicEmail" type="email" defaultValue={defaults.publicEmail ?? ""} optionalLabel={t("optional")} />
            <TextField label={t("website")} name="website" type="url" defaultValue={defaults.website ?? ""} placeholder="https://" optionalLabel={t("optional")} dir="ltr" />
          </div>
          <TextAreaField label={t("rentalConditions")} name="rentalConditions" defaultValue={defaults.rentalConditions ?? ""} rows={4} maxLength={3000} optionalLabel={t("optional")} hint={t("conditionsHint")} />
        </Fieldset>

        <fieldset>
          <legend className="text-base font-semibold">{t("categories")}</legend>
          <p className="mt-0.5 text-sm text-text-muted">{t("categoriesHint")}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => (
              <label key={c.id} className="flex items-center gap-2 rounded-md border border-sand-300 px-3 py-2 text-sm has-[:checked]:border-ink-700 has-[:checked]:bg-ink-50">
                <input type="checkbox" name="categoryIds" value={c.id} defaultChecked={defaults.categoryIds.includes(c.id)} className="h-4 w-4 accent-ink-800" />
                {c.name}
              </label>
            ))}
          </div>
          <CategoryError />
        </fieldset>

        <fieldset>
          <legend className="text-base font-semibold">{t("hours")}</legend>
          <p className="mt-0.5 text-sm text-text-muted">{t("hoursHint")}</p>
          <div className="mt-3 grid gap-2">
            {DAYS.map((d) => (
              <div key={d} className="grid grid-cols-[6rem_1fr_1fr] items-center gap-2 text-sm sm:max-w-md">
                <span className="font-medium">{t(`days.${d}`)}</span>
                <label className="sr-only" htmlFor={`h-${d}-o`}>{t("opensAt", { day: t(`days.${d}`) })}</label>
                <input id={`h-${d}-o`} type="time" name={`hours_${d}_open`} defaultValue={defaults.hours?.[d]?.open ?? ""} className="h-10 rounded-md border border-sand-400 px-2" />
                <label className="sr-only" htmlFor={`h-${d}-c`}>{t("closesAt", { day: t(`days.${d}`) })}</label>
                <input id={`h-${d}-c`} type="time" name={`hours_${d}_close`} defaultValue={defaults.hours?.[d]?.close ?? ""} className="h-10 rounded-md border border-sand-400 px-2" />
              </div>
            ))}
          </div>
        </fieldset>

        <Fieldset legend={t("privateSection")} description={t("privateHint")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label={t("contactPersonName")} name="contactPersonName" defaultValue={defaults.contactPersonName ?? ""} required maxLength={80} />
            <TextField label={t("professionalEmail")} name="professionalEmail" type="email" defaultValue={defaults.professionalEmail ?? ""} required />
            <TextField label={t("professionalPhone")} name="professionalPhone" type="tel" defaultValue={defaults.professionalPhone ?? ""} required dir="ltr" />
            <TextField label={t("registrationNumber")} name="registrationNumber" defaultValue={defaults.registrationNumber ?? ""} maxLength={40} optionalLabel={t("optional")} hint={t("registrationHint")} />
          </div>
        </Fieldset>
      </fieldset>
      {!disabled ? (
        <div>
          <SubmitButton>{t("save")}</SubmitButton>
        </div>
      ) : null}
    </ActionForm>
  );
}
