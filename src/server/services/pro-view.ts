import "server-only";
import { asc, eq } from "drizzle-orm";
import { type Locale, pickLocalized } from "@/i18n/config";
import type { BusinessContext } from "../auth/session";
import { db } from "../db";
import { categoryAttributes } from "../db/schema";
import { businessCategoryIds, listOwnDocuments } from "./businesses";
import { getCategoryTree, listActiveCities } from "./catalog";

/** Data needed by the business profile form (localised option labels computed server-side). */
export async function profileFormData(ctx: BusinessContext | null, locale: Locale) {
  const [cities, tree, catIds, docs] = await Promise.all([
    listActiveCities(),
    getCategoryTree(),
    ctx ? businessCategoryIds(ctx.business.id) : Promise.resolve([] as string[]),
    ctx ? listOwnDocuments(ctx) : Promise.resolve([]),
  ]);
  const b = ctx?.business;
  return {
    cities: cities.map((c) => ({ id: c.id, name: pickLocalized(c, "name", locale) })),
    categories: tree.map((c) => ({ id: c.id, name: pickLocalized(c, "name", locale) })),
    docs: docs.map((d) => ({ id: d.id, fileName: d.fileName, createdAt: d.createdAt.toISOString() })),
    defaults: {
      name: b?.name ?? "",
      description: b?.description ?? null,
      cityId: b?.cityId ?? null,
      address: b?.address ?? null,
      serviceArea: b?.serviceArea ?? null,
      publicPhone: b?.publicPhone ?? null,
      whatsappPhone: b?.whatsappPhone ?? null,
      publicEmail: b?.publicEmail ?? null,
      website: b?.website ?? null,
      rentalConditions: b?.rentalConditions ?? null,
      contactPersonName: b?.contactPersonName ?? ctx?.viewer.name ?? null,
      professionalEmail: b?.professionalEmail ?? ctx?.viewer.email ?? null,
      professionalPhone: b?.professionalPhone ?? null,
      registrationNumber: b?.registrationNumber ?? null,
      categoryIds: catIds,
      hours: b?.openingHours ?? null,
    },
  };
}

export type FormAttribute = {
  key: string;
  label: string;
  type: "text" | "number" | "boolean" | "select";
  unit: string | null;
  isRequired: boolean;
  options: { value: string; label: string }[];
};

/** Category tree, cities and attribute definitions per category for the product form. */
export async function productFormData(locale: Locale) {
  const [cities, tree, attrs] = await Promise.all([
    listActiveCities(),
    getCategoryTree(),
    db.select().from(categoryAttributes).where(eq(categoryAttributes.isActive, true)).orderBy(asc(categoryAttributes.sortOrder)),
  ]);
  const toForm = (a: (typeof attrs)[number]): FormAttribute => ({
    key: a.key,
    label: pickLocalized(a, "label", locale),
    type: a.type,
    unit: a.unit,
    isRequired: a.isRequired,
    options: a.options.map((o) => ({ value: o.value, label: pickLocalized(o, "label", locale) })),
  });
  const attributesByCategory: Record<string, FormAttribute[]> = {};
  for (const root of tree) {
    const own = attrs.filter((a) => a.categoryId === root.id).map(toForm);
    attributesByCategory[root.id] = own;
    for (const child of root.children) {
      attributesByCategory[child.id] = [...attrs.filter((a) => a.categoryId === child.id).map(toForm), ...own];
    }
  }
  return {
    cities: cities.map((c) => ({ id: c.id, name: pickLocalized(c, "name", locale) })),
    categoryGroups: tree.map((r) => ({
      id: r.id,
      name: pickLocalized(r, "name", locale),
      children: r.children.map((c) => ({ id: c.id, name: pickLocalized(c, "name", locale) })),
    })),
    attributesByCategory,
  };
}
