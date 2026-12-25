import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AttributeForm, CategoryForm } from "@/components/admin/reference-forms";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { adminListAttributes, adminListCategories } from "@/server/services/catalog";
import { uuidSchema } from "@/server/validation";

export default async function AdminCategoryPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!uuidSchema.safeParse(id).success) notFound();
  const [t, all, attrs] = await Promise.all([getTranslations("admin.reference"), adminListCategories(), adminListAttributes(id)]);
  const c = all.find((x) => x.id === id);
  if (!c) notFound();
  const roots = all.filter((x) => !x.parentId);
  return (
    <>
      <PageHeader
        back={<Link href="/admin/categories" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700"><ArrowLeft className="rtl-flip h-4 w-4" aria-hidden />{t("backToCategories")}</Link>}
        title={c.nameFr}
      />
      <div className="grid gap-6">
        <Card>
          <CardHeader title={t("editCategory")} />
          <CardBody><CategoryForm category={c} parents={roots.map((r) => ({ id: r.id, name: r.nameFr }))} /></CardBody>
        </Card>
        <Card>
          <CardHeader title={t("attributes")} description={t("attributesHint")} />
          <CardBody className="grid gap-6">
            {attrs.map((a) => (
              <div key={a.id} className="rounded-md border border-sand-200 p-3">
                <AttributeForm
                  categoryId={c.id}
                  attribute={{ ...a, options: a.options.map((o) => [o.value, o.labelFr, o.labelAr, o.labelEn].join("|")).join("\n") }}
                />
              </div>
            ))}
            <div>
              <h3 className="mb-3 font-semibold">{t("newAttribute")}</h3>
              <AttributeForm categoryId={c.id} />
            </div>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
