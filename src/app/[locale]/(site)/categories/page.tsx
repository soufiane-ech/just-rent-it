import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CategoryIcon } from "@/components/category-icon";
import { type Locale, pickLocalized } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { alternates } from "@/server/seo";
import { getCategoryTree } from "@/server/services/catalog";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "categories" });
  return { title: t("title"), description: t("metaDescription"), alternates: alternates(locale as Locale, "/categories") };
}

export default async function CategoriesPage({ params }: Props) {
  const { locale: l } = await params;
  const locale = l as Locale;
  setRequestLocale(locale);
  const [t, tree] = await Promise.all([getTranslations("categories"), getCategoryTree()]);
  return (
    <div className="container-page py-8 sm:py-12">
      <h1 className="text-2xl font-bold sm:text-3xl">{t("title")}</h1>
      <p className="mt-1 text-text-muted">{t("subtitle")}</p>
      {/* Centred wrapping rows: an incomplete last row stays centred (e.g. 4 + 3), never 6 + 1. */}
      <ul className="mt-8 flex flex-wrap justify-center gap-4">
        {tree.map((c) => (
          <li key={c.id} className="w-full rounded-lg border border-sand-300 bg-white p-5 shadow-card sm:w-[calc(50%-0.5rem)] lg:w-[calc(25%-0.75rem)]">
            <Link href={`/categories/${c.slug}`} className="flex items-center gap-3 font-semibold hover:underline">
              <span className="grid h-10 w-10 place-items-center rounded-md bg-ink-50 text-ink-800">
                <CategoryIcon name={c.icon} className="h-5 w-5" />
              </span>
              {pickLocalized(c, "name", locale)}
            </Link>
            {c.children.length ? (
              <ul className="mt-3 flex flex-wrap gap-2">
                {c.children.map((ch) => (
                  <li key={ch.id}>
                    <Link href={`/categories/${ch.slug}`} className="inline-block rounded-full bg-sand-100 px-3 py-1 text-sm hover:bg-sand-200">
                      {pickLocalized(ch, "name", locale)}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
