import { ImageOff, Package, Plus } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PriceTag } from "@/components/ui/money";
import { StatusBadge } from "@/components/ui/status-badge";
import type { ProductStatus } from "@/domain/state-machines";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { mediaUrl } from "@/lib/media";
import { requireBusinessPage } from "@/server/auth/session";
import { listBusinessProducts } from "@/server/services/products";

const FILTERS = ["all", "draft", "pending_review", "published", "unpublished", "rejected", "archived"] as const;

export default async function ProProductsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await requireBusinessPage(locale as Locale);
  const sp = await searchParams;
  const filter = (FILTERS as readonly string[]).includes(sp.status ?? "") ? (sp.status as (typeof FILTERS)[number]) : "all";
  const [t, ts, items] = await Promise.all([
    getTranslations("pro.products"),
    getTranslations("status.product"),
    listBusinessProducts(ctx, filter === "all" ? undefined : (filter as ProductStatus)),
  ]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={ctx.can.manageDraftProducts ? <ButtonLink href="/pro/products/new"><Plus className="h-4 w-4" aria-hidden />{t("new")}</ButtonLink> : null}
      />
      <nav aria-label={t("filterLabel")} className="mb-4 flex gap-1 overflow-x-auto">
        {FILTERS.map((f) => (
          <Link
            key={f}
            href={f === "all" ? "/pro/products" : { pathname: "/pro/products", query: { status: f } }}
            aria-current={filter === f ? "page" : undefined}
            className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm font-medium", filter === f ? "bg-ink-800 text-white" : "bg-white text-text hover:bg-sand-200")}
          >
            {f === "all" ? t("all") : ts(f)}
          </Link>
        ))}
      </nav>
      {items.length ? (
        <ul className="grid gap-3">
          {items.map((p) => (
            <li key={p.id}>
              <Link href={`/pro/products/${p.id}`} className="flex items-center gap-4 rounded-lg border border-sand-300 bg-white p-3 hover:border-ink-700">
                {p.imageKey ? (
                   
                  <img src={mediaUrl(p.imageKey, 480)} alt="" className="h-16 w-20 shrink-0 rounded-md object-cover" loading="lazy" />
                ) : (
                  <span className="grid h-16 w-20 shrink-0 place-items-center rounded-md bg-sand-200 text-text-subtle"><ImageOff className="h-5 w-5" aria-hidden /></span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.title}</span>
                  <span className="block text-sm text-text-muted">
                    <PriceTag cents={p.displayPriceCents} unit={p.displayPriceUnit} pricingMode={p.pricingMode} from /> · {t("units", { count: p.totalQuantity - p.unavailableQuantity })}
                  </span>
                  {p.status === "rejected" && p.moderationNote ? <span className="mt-0.5 block truncate text-xs text-danger-700">{p.moderationNote}</span> : null}
                </span>
                <StatusBadge kind="product" status={p.status} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={Package} title={t("emptyTitle")} description={t("emptyBody")} action={ctx.can.manageDraftProducts ? <ButtonLink href="/pro/products/new">{t("new")}</ButtonLink> : undefined} />
      )}
    </>
  );
}
