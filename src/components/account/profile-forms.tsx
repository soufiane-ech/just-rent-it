"use client";

import { useTranslations } from "next-intl";
import { updatePreferencesAction, updateProfileAction } from "@/app/[locale]/account/actions";
import { ActionForm, SubmitButton } from "../ui/action-form";
import { CheckboxField, SelectField, TextField } from "../ui/fields";

export function ProfileForm({ name, phone, locale, email }: { name: string; phone: string | null; locale: string; email: string }) {
  const t = useTranslations("account.profile");
  return (
    <ActionForm action={updateProfileAction} className="grid max-w-lg gap-4">
      <TextField label={t("email")} name="emailDisplay" value={email} disabled hint={t("emailHint")} />
      <TextField label={t("name")} name="name" defaultValue={name} required maxLength={80} autoComplete="name" />
      <TextField label={t("phone")} name="phone" defaultValue={phone ?? ""} type="tel" autoComplete="tel" hint={t("phoneHint")} optionalLabel={t("optional")} dir="ltr" />
      <SelectField label={t("language")} name="locale" defaultValue={locale}>
        <option value="fr">Français</option>
        <option value="ar">العربية</option>
        <option value="en">English</option>
      </SelectField>
      <div>
        <SubmitButton>{t("save")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function PreferencesForm({ prefs }: { prefs: { emailRequests: boolean; emailMessages: boolean; emailReservations: boolean; emailReviews: boolean } }) {
  const t = useTranslations("account.preferences");
  return (
    <ActionForm action={updatePreferencesAction} className="grid max-w-lg gap-3">
      <CheckboxField name="emailRequests" label={t("requests")} defaultChecked={prefs.emailRequests} />
      <CheckboxField name="emailMessages" label={t("messages")} defaultChecked={prefs.emailMessages} />
      <CheckboxField name="emailReservations" label={t("reservations")} defaultChecked={prefs.emailReservations} />
      <CheckboxField name="emailReviews" label={t("reviews")} defaultChecked={prefs.emailReviews} />
      <p className="text-xs text-text-muted">{t("securityNote")}</p>
      <div>
        <SubmitButton variant="secondary">{t("save")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
