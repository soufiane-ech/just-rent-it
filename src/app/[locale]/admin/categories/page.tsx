import { getTranslations, setRequestLocale } from "next-intl/server";
import { CategoryForm } from "@/components/admin/reference-forms";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { adminListCategories, categoryProductCounts } from "@/server/services/catalog";

export default async function AdminCategoriesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, all, counts] = await Promise.all([getTranslations("admin.reference"), adminListCategories(), categoryProductCounts()]);
  const roots = all.filter((c) => !c.parentId);
  return (
    <>
      <PageHeader title={t("categoriesTitle")} description={t("categoriesSubtitle")} />
      <Card className="mb-6">
        <CardHeader title={t("newCategory")} />
        <CardBody><CategoryForm parents={roots.map((r) => ({ id: r.id, name: r.nameFr }))} /></CardBody>
      </Card>
      <ul className="grid gap-3">
        {roots.map((r) => (
          <li key={r.id} className="rounded-lg border border-sand-300 bg-white p-4">
            <Link href={`/admin/categories/${r.id}`} className="font-semibold hover:underline">{r.nameFr}</Link>
            <span className="ms-2 text-xs text-text-muted">/{r.slug} · {t("listingsN", { count: counts.get(r.id) ?? 0 })}{r.isActive ? "" : ` · ${t("inactive")}`}</span>
            <ul className="mt-2 flex flex-wrap gap-2">
              {all.filter((c) => c.parentId === r.id).map((c) => (
                <li key={c.id}>
                  <Link href={`/admin/categories/${c.id}`} className={c.isActive ? "inline-block rounded-full bg-sand-100 px-3 py-1 text-sm hover:bg-sand-200" : "inline-block rounded-full bg-sand-100 px-3 py-1 text-sm text-text-subtle line-through"}>
                    {c.nameFr} ({counts.get(c.id) ?? 0})
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}
