import { getTranslations, setRequestLocale } from "next-intl/server";
import { CityForm } from "@/components/admin/reference-forms";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { adminListCities } from "@/server/services/catalog";

export default async function AdminCitiesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, cities] = await Promise.all([getTranslations("admin.reference"), adminListCities()]);
  return (
    <>
      <PageHeader title={t("citiesTitle")} description={t("citiesSubtitle")} />
      <Card className="mb-6">
        <CardHeader title={t("newCity")} />
        <CardBody><CityForm /></CardBody>
      </Card>
      <div className="grid gap-3">
        {cities.map((c) => (
          <details key={c.id} className="rounded-lg border border-sand-300 bg-white p-4">
            <summary className="cursor-pointer font-semibold">{c.nameFr} <span className="text-xs font-normal text-text-muted">/{c.slug}{c.isActive ? "" : ` · ${t("inactive")}`}</span></summary>
            <div className="mt-4"><CityForm city={c} /></div>
          </details>
        ))}
      </div>
    </>
  );
}
