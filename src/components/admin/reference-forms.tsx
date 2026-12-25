"use client";

import { useTranslations } from "next-intl";
import { saveAttributeAction, saveCategoryAction, saveCityAction, savePlanAction } from "@/app/[locale]/admin/actions";
import { useRouter } from "@/i18n/navigation";
import { CATEGORY_ICONS } from "../category-icon";
import { ActionForm, SubmitButton } from "../ui/action-form";
import { CheckboxField, SelectField, TextAreaField, TextField } from "../ui/fields";

type Cat = { id?: string; parentId: string | null; slug: string; nameFr: string; nameAr: string; nameEn: string; descriptionFr: string | null; descriptionAr: string | null; descriptionEn: string | null; icon: string; sortOrder: number; isActive: boolean };

export function CategoryForm({ category, parents }: { category?: Cat; parents: { id: string; name: string }[] }) {
  const t = useTranslations("admin.reference");
  const router = useRouter();
  const c = category;
  return (
    <ActionForm action={saveCategoryAction} onSuccess={() => router.refresh()} resetOnSuccess={!c} className="grid gap-3">
      {c?.id ? <input type="hidden" name="id" value={c.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField label={t("slug")} name="slug" defaultValue={c?.slug} required dir="ltr" />
        <SelectField label={t("parent")} name="parentId" defaultValue={c?.parentId ?? ""}>
          <option value="">{t("root")}</option>
          {parents.filter((p) => p.id !== c?.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </SelectField>
        <SelectField label={t("icon")} name="icon" defaultValue={c?.icon ?? "package"}>
          {Object.keys(CATEGORY_ICONS).map((k) => <option key={k} value={k}>{k}</option>)}
        </SelectField>
        <TextField label={t("nameFr")} name="nameFr" defaultValue={c?.nameFr} required />
        <TextField label={t("nameAr")} name="nameAr" defaultValue={c?.nameAr} required dir="rtl" />
        <TextField label={t("nameEn")} name="nameEn" defaultValue={c?.nameEn} required />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <TextAreaField label={t("descriptionFr")} name="descriptionFr" defaultValue={c?.descriptionFr ?? ""} rows={2} maxLength={500} />
        <TextAreaField label={t("descriptionAr")} name="descriptionAr" defaultValue={c?.descriptionAr ?? ""} rows={2} maxLength={500} dir="rtl" />
        <TextAreaField label={t("descriptionEn")} name="descriptionEn" defaultValue={c?.descriptionEn ?? ""} rows={2} maxLength={500} />
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <TextField label={t("sortOrder")} name="sortOrder" type="number" min={0} defaultValue={c?.sortOrder ?? 0} className="w-28" />
        <CheckboxField label={t("active")} name="isActive" defaultChecked={c?.isActive ?? true} />
        <SubmitButton size="sm">{c?.id ? t("save") : t("create")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

type Attr = { id?: string; key: string; labelFr: string; labelAr: string; labelEn: string; type: string; options: string; unit: string | null; isRequired: boolean; isFilterable: boolean; sortOrder: number; isActive: boolean };

export function AttributeForm({ categoryId, attribute }: { categoryId: string; attribute?: Attr }) {
  const t = useTranslations("admin.reference");
  const router = useRouter();
  const a = attribute;
  return (
    <ActionForm action={saveAttributeAction} onSuccess={() => router.refresh()} resetOnSuccess={!a} className="grid gap-3">
      <input type="hidden" name="categoryId" value={categoryId} />
      {a?.id ? <input type="hidden" name="id" value={a.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField label={t("key")} name="key" defaultValue={a?.key} required dir="ltr" hint={t("keyHint")} />
        <SelectField label={t("type")} name="type" defaultValue={a?.type ?? "text"}>
          {(["text", "number", "boolean", "select"] as const).map((k) => <option key={k} value={k}>{t(`types.${k}`)}</option>)}
        </SelectField>
        <TextField label={t("unit")} name="unit" defaultValue={a?.unit ?? ""} maxLength={12} />
        <TextField label={t("labelFr")} name="labelFr" defaultValue={a?.labelFr} required />
        <TextField label={t("labelAr")} name="labelAr" defaultValue={a?.labelAr} required dir="rtl" />
        <TextField label={t("labelEn")} name="labelEn" defaultValue={a?.labelEn} required />
      </div>
      <TextAreaField label={t("options")} name="options" defaultValue={a?.options ?? ""} rows={3} hint={t("optionsHint")} dir="ltr" />
      <div className="flex flex-wrap items-end gap-4">
        <TextField label={t("sortOrder")} name="sortOrder" type="number" min={0} defaultValue={a?.sortOrder ?? 0} className="w-28" />
        <CheckboxField label={t("required")} name="isRequired" defaultChecked={a?.isRequired ?? false} />
        <CheckboxField label={t("filterable")} name="isFilterable" defaultChecked={a?.isFilterable ?? false} />
        <CheckboxField label={t("active")} name="isActive" defaultChecked={a?.isActive ?? true} />
        <SubmitButton size="sm">{a?.id ? t("save") : t("create")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

type City = { id?: string; slug: string; nameFr: string; nameAr: string; nameEn: string; region: string | null; sortOrder: number; isActive: boolean };

export function CityForm({ city }: { city?: City }) {
  const t = useTranslations("admin.reference");
  const router = useRouter();
  const c = city;
  return (
    <ActionForm action={saveCityAction} onSuccess={() => router.refresh()} resetOnSuccess={!c} className="grid gap-3">
      {c?.id ? <input type="hidden" name="id" value={c.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField label={t("slug")} name="slug" defaultValue={c?.slug} required dir="ltr" />
        <TextField label={t("region")} name="region" defaultValue={c?.region ?? ""} />
        <TextField label={t("sortOrder")} name="sortOrder" type="number" min={0} defaultValue={c?.sortOrder ?? 0} />
        <TextField label={t("nameFr")} name="nameFr" defaultValue={c?.nameFr} required />
        <TextField label={t("nameAr")} name="nameAr" defaultValue={c?.nameAr} required dir="rtl" />
        <TextField label={t("nameEn")} name="nameEn" defaultValue={c?.nameEn} required />
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <CheckboxField label={t("active")} name="isActive" defaultChecked={c?.isActive ?? true} />
        <SubmitButton size="sm">{c?.id ? t("save") : t("create")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

type Plan = { id?: string; code: string; nameFr: string; nameAr: string; nameEn: string; price: string; billingInterval: string; trialDays: number; maxPublishedProducts: string; featuredPlacement: boolean; isActive: boolean; sortOrder: number };

export function PlanForm({ plan }: { plan?: Plan }) {
  const t = useTranslations("admin.reference");
  const router = useRouter();
  const p = plan;
  return (
    <ActionForm action={savePlanAction} onSuccess={() => router.refresh()} resetOnSuccess={!p} className="grid gap-3">
      {p?.id ? <input type="hidden" name="id" value={p.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-4">
        <TextField label={t("code")} name="code" defaultValue={p?.code} required dir="ltr" />
        <TextField label={t("nameFr")} name="nameFr" defaultValue={p?.nameFr} required />
        <TextField label={t("nameAr")} name="nameAr" defaultValue={p?.nameAr} required dir="rtl" />
        <TextField label={t("nameEn")} name="nameEn" defaultValue={p?.nameEn} required />
        <TextField label={t("price")} name="price" defaultValue={p?.price ?? ""} inputMode="decimal" hint={t("priceHint")} />
        <SelectField label={t("interval")} name="billingInterval" defaultValue={p?.billingInterval ?? ""}>
          <option value="">—</option>
          <option value="month">{t("month")}</option>
          <option value="year">{t("year")}</option>
        </SelectField>
        <TextField label={t("trialDays")} name="trialDays" type="number" min={0} max={365} defaultValue={p?.trialDays ?? 0} />
        <TextField label={t("maxProducts")} name="maxPublishedProducts" type="number" min={0} defaultValue={p?.maxPublishedProducts ?? ""} hint={t("maxProductsHint")} />
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <TextField label={t("sortOrder")} name="sortOrder" type="number" min={0} defaultValue={p?.sortOrder ?? 0} className="w-28" />
        <CheckboxField label={t("featured")} name="featuredPlacement" defaultChecked={p?.featuredPlacement ?? false} />
        <CheckboxField label={t("active")} name="isActive" defaultChecked={p?.isActive ?? true} />
        <SubmitButton size="sm">{p?.id ? t("save") : t("create")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
