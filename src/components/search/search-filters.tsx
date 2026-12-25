import { SlidersHorizontal } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { type Locale, pickLocalized } from "@/i18n/config";
import type { CategoryAttribute, CategoryNode, City } from "@/server/services/catalog";
import type { ParsedSearch } from "@/server/services/search";

const input =
  "block h-10 w-full rounded-md border border-sand-400 bg-white px-3 text-sm focus:border-ink-700 focus:outline-none focus:ring-2 focus:ring-ink-700/20";
const label = "mb-1 block text-sm font-semibold";

/**
 * Search filters as a plain GET form: works without JavaScript, every state is a shareable URL,
 * and the server re-validates every parameter (see parseSearchParams).
 */
export async function SearchFilters({
  s,
  tree,
  cities,
  attributes,
  action,
  fixedCategory,
  fixedCity,
  idPrefix = "f",
}: {
  s: ParsedSearch;
  tree: CategoryNode[];
  cities: City[];
  attributes: CategoryAttribute[];
  action: string;
  fixedCategory?: string;
  fixedCity?: string;
  idPrefix?: string;
}) {
  const t = await getTranslations("search");
  const locale = (await getLocale()) as Locale;
  const filterable = attributes.filter((a) => a.isFilterable && (a.type === "select" || a.type === "boolean"));
  return (
    <form action={action} method="get" className="grid gap-5" aria-label={t("filters")}>
      <div>
        <label htmlFor={`${idPrefix}-q`} className={label}>{t("keywordLabel")}</label>
        <input id={`${idPrefix}-q`} name="q" type="search" defaultValue={s.q} maxLength={100} placeholder={t("keywordPlaceholder")} className={input} />
      </div>
      {fixedCategory ? null : (
        <div>
          <label htmlFor={`${idPrefix}-cat`} className={label}>{t("category")}</label>
          <select id={`${idPrefix}-cat`} name="category" defaultValue={s.category} className={input}>
            <option value="">{t("allCategories")}</option>
            {tree.map((c) => (
              <optgroup key={c.id} label={pickLocalized(c, "name", locale)}>
                <option value={c.slug}>{t("allIn", { name: pickLocalized(c, "name", locale) })}</option>
                {c.children.map((ch) => (
                  <option key={ch.id} value={ch.slug}>{pickLocalized(ch, "name", locale)}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      )}
      {fixedCity ? null : (
        <div>
          <label htmlFor={`${idPrefix}-city`} className={label}>{t("city")}</label>
          <select id={`${idPrefix}-city`} name="city" defaultValue={s.city} className={input}>
            <option value="">{t("allCities")}</option>
            {cities.map((c) => (
              <option key={c.id} value={c.slug}>{pickLocalized(c, "name", locale)}</option>
            ))}
          </select>
        </div>
      )}

      <fieldset className="grid gap-3 rounded-md border border-sand-300 p-3">
        <legend className="px-1 text-sm font-semibold">{t("dates")}</legend>
        <div>
          <label htmlFor={`${idPrefix}-start`} className="mb-1 block text-xs text-text-muted">{t("start")}</label>
          <input id={`${idPrefix}-start`} name="start" type="datetime-local" defaultValue={s.start} className={input} step={900} />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-end`} className="mb-1 block text-xs text-text-muted">{t("end")}</label>
          <input id={`${idPrefix}-end`} name="end" type="datetime-local" defaultValue={s.end} className={input} step={900} />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-qty`} className="mb-1 block text-xs text-text-muted">{t("quantity")}</label>
          <input id={`${idPrefix}-qty`} name="qty" type="number" min={1} max={100000} defaultValue={s.quantity} className={input} inputMode="numeric" />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="available" value="1" defaultChecked={s.available} className="h-4 w-4 accent-ink-800" />
          {t("onlyAvailable")}
        </label>
        <p className="text-xs text-text-muted">{t("timezoneNote")}</p>
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-semibold">{t("price")}</legend>
        <select name="unit" defaultValue={s.unit} className={input} aria-label={t("priceUnit")}>
          <option value="">{t("anyUnit")}</option>
          <option value="hour">{t("perHour")}</option>
          <option value="day">{t("perDay")}</option>
          <option value="week">{t("perWeek")}</option>
        </select>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor={`${idPrefix}-min`} className="mb-1 block text-xs text-text-muted">{t("minPrice")}</label>
            <input id={`${idPrefix}-min`} name="min" inputMode="decimal" defaultValue={s.minPrice} className={input} maxLength={12} />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-max`} className="mb-1 block text-xs text-text-muted">{t("maxPrice")}</label>
            <input id={`${idPrefix}-max`} name="max" inputMode="decimal" defaultValue={s.maxPrice} className={input} maxLength={12} />
          </div>
        </div>
      </fieldset>

      {filterable.length ? (
        <fieldset className="grid gap-3">
          <legend className="mb-1 text-sm font-semibold">{t("characteristics")}</legend>
          {filterable.map((a) =>
            a.type === "boolean" ? (
              <label key={a.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name={`a_${a.key}`} value="1" defaultChecked={s.attrs[a.key] === "1"} className="h-4 w-4 accent-ink-800" />
                {pickLocalized(a, "label", locale)}
              </label>
            ) : (
              <div key={a.id}>
                <label htmlFor={`${idPrefix}-a-${a.key}`} className="mb-1 block text-xs text-text-muted">{pickLocalized(a, "label", locale)}</label>
                <select id={`${idPrefix}-a-${a.key}`} name={`a_${a.key}`} defaultValue={s.attrs[a.key] ?? ""} className={input}>
                  <option value="">{t("any")}</option>
                  {a.options.map((o) => (
                    <option key={o.value} value={o.value}>{pickLocalized(o, "label", locale)}</option>
                  ))}
                </select>
              </div>
            ),
          )}
        </fieldset>
      ) : null}

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-semibold">{t("condition")}</legend>
        {(["new", "like_new", "good", "fair"] as const).map((c) => (
          <label key={c} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="condition" value={c} defaultChecked={s.condition.includes(c)} className="h-4 w-4 accent-ink-800" />
            {t(`conditions.${c}`)}
          </label>
        ))}
      </fieldset>

      <div className="grid gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="verified" value="1" defaultChecked={s.verified} className="h-4 w-4 accent-ink-800" />
          {t("verifiedOnly")}
        </label>
        <div>
          <label htmlFor={`${idPrefix}-rating`} className={label}>{t("minRating")}</label>
          <select id={`${idPrefix}-rating`} name="rating" defaultValue={String(s.rating || "")} className={input}>
            <option value="">{t("anyRating")}</option>
            {[4, 3, 2].map((r) => (
              <option key={r} value={r}>{t("ratingAtLeast", { value: r })}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-sort`} className={label}>{t("sort")}</label>
        <select id={`${idPrefix}-sort`} name="sort" defaultValue={s.sort} className={input}>
          {(["relevance", "price_asc", "price_desc", "rating", "newest"] as const).map((o) => (
            <option key={o} value={o}>{t(`sorts.${o}`)}</option>
          ))}
        </select>
      </div>

      <button type="submit" className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-ink-800 font-semibold text-white hover:bg-ink-900">
        <SlidersHorizontal className="h-4 w-4" aria-hidden />
        {t("apply")}
      </button>
      <a href={action} className="text-center text-sm font-semibold text-ink-700 underline underline-offset-4">{t("reset")}</a>
    </form>
  );
}
