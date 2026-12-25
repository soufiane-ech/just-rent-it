import { ArrowLeft, ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { moderateProductAction } from "@/app/[locale]/admin/actions";
import { RefreshForm } from "@/components/admin/refresh-form";
import { SubmitButton } from "@/components/ui/action-form";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { TextAreaField } from "@/components/ui/fields";
import { Money } from "@/components/ui/money";
import { StatusBadge } from "@/components/ui/status-badge";
import { Link } from "@/i18n/navigation";
import { mediaUrl } from "@/lib/media";
import { adminGetProduct } from "@/server/services/products";
import { uuidSchema } from "@/server/validation";

export default async function AdminProductPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!uuidSchema.safeParse(id).success) notFound();
  const [t, data] = await Promise.all([getTranslations("admin.products"), adminGetProduct(id)]);
  if (!data) notFound();
  const p = data.product;
  return (
    <>
      <PageHeader
        back={<Link href="/admin/products" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-700"><ArrowLeft className="rtl-flip h-4 w-4" aria-hidden />{t("backToList")}</Link>}
        title={p.title}
        description={<><Link href={`/admin/businesses/${data.business.id}`} className="underline">{data.business.name}</Link> · {data.category.nameFr} · {data.city.nameFr}</>}
        actions={
          <div className="flex items-center gap-3">
            <StatusBadge kind="product" status={p.status} />
            {p.status === "published" && data.business.status === "approved" ? <ButtonLink href={`/products/${p.slug}`} variant="secondary" size="sm" target="_blank"><ExternalLink className="h-4 w-4" aria-hidden />{t("viewPublic")}</ButtonLink> : null}
          </div>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader title={t("images", { count: data.images.length })} />
            <CardBody>
              {data.images.length ? (
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {data.images.map((i) => (
                     
                    <li key={i.id}><img src={mediaUrl(i.storageKey, 480)} alt={i.altText ?? ""} className="aspect-[4/3] w-full rounded-md object-cover" /></li>
                  ))}
                </ul>
              ) : <p className="text-sm text-text-muted">{t("noImages")}</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t("content")} />
            <CardBody className="grid gap-3 text-sm">
              <p className="whitespace-pre-line">{p.description}</p>
              <dl className="grid gap-2 sm:grid-cols-2">
                <div><dt className="text-text-muted">{t("pricing")}</dt><dd>{p.pricingMode === "quote" ? t("quoteOnly") : data.prices.map((x) => <span key={x.unit} className="me-3"><Money cents={x.amountCents} /> / {x.unit}</span>)}</dd></div>
                <div><dt className="text-text-muted">{t("quantity")}</dt><dd>{p.totalQuantity} ({t("outOfService", { count: p.unavailableQuantity })})</dd></div>
                {p.depositAmountCents ? <div><dt className="text-text-muted">{t("deposit")}</dt><dd><Money cents={p.depositAmountCents} /></dd></div> : null}
                <div><dt className="text-text-muted">{t("attributes")}</dt><dd className="break-words">{Object.entries(p.attributes).map(([k, v]) => `${k}: ${String(v)}`).join(" · ") || "—"}</dd></div>
              </dl>
              {p.rentalConditions ? <p className="whitespace-pre-line text-text-muted">{p.rentalConditions}</p> : null}
              {p.moderationNote ? <p className="rounded-md bg-sand-100 p-3"><strong>{t("lastNote")}:</strong> {p.moderationNote}</p> : null}
            </CardBody>
          </Card>
        </div>
        <aside className="grid content-start gap-4">
          <Card>
            <CardHeader title={t("moderation")} description={t("moderationHint")} />
            <CardBody>
              <RefreshForm action={moderateProductAction} className="grid gap-3">
                <input type="hidden" name="productId" value={p.id} />
                <TextAreaField label={t("note")} name="note" rows={3} maxLength={1500} hint={t("noteHint")} />
                <div className="flex flex-wrap gap-2">
                  {p.status === "pending_review" ? <SubmitButton name="to" value="published">{t("approve")}</SubmitButton> : null}
                  {p.status === "pending_review" ? <SubmitButton name="to" value="rejected" variant="danger">{t("reject")}</SubmitButton> : null}
                  {p.status === "published" ? <SubmitButton name="to" value="unpublished" variant="danger">{t("unpublish")}</SubmitButton> : null}
                </div>
                {!["pending_review", "published"].includes(p.status) ? <p className="text-sm text-text-muted">{t("noAction")}</p> : null}
              </RefreshForm>
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}
