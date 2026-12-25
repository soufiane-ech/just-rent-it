import { SearchX, SlidersHorizontal } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ProductCard, ProductGrid } from "../product/product-card";
import { EmptyState } from "../ui/empty-state";
import { Notice } from "../ui/notice";
import { Pagination } from "../ui/pagination";
import type { ProductCardData } from "@/server/services/products";

/** Shared results layout for /search and category landing pages. */
export async function SearchLayout({
  filters,
  items,
  total,
  page,
  pageCount,
  pathname,
  query,
  favorites,
  dateError,
  header,
}: {
  filters: (idPrefix: string) => ReactNode;
  items: ProductCardData[];
  total: number;
  page: number;
  pageCount: number;
  pathname: string;
  query: Record<string, string>;
  favorites: Set<string>;
  dateError: string | null;
  header: ReactNode;
}) {
  const t = await getTranslations("search");
  return (
    <div className="container-page py-6 sm:py-10">
      {header}
      <div className="mt-6 grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside>
          <details className="rounded-lg border border-sand-300 bg-white lg:hidden">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-semibold">
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              {t("filters")}
            </summary>
            <div className="px-4 pb-4">{filters("m")}</div>
          </details>
          <div className="hidden lg:block">{filters("d")}</div>
        </aside>
        <section aria-labelledby="results-h" className="min-w-0">
          <h2 id="results-h" className="mb-4 text-sm font-semibold text-text-muted" aria-live="polite">
            {t("resultCount", { count: total })}
          </h2>
          {dateError ? (
            <Notice tone="warning" className="mb-4">{t(`dateErrors.${dateError}` as never)}</Notice>
          ) : null}
          {items.length ? (
            <>
              <ProductGrid>
                {items.map((p, i) => (
                  <ProductCard key={p.id} product={p} favorite={favorites.has(p.id)} priority={i < 4} />
                ))}
              </ProductGrid>
              <Pagination page={page} pageCount={pageCount} pathname={pathname} query={query} />
            </>
          ) : (
            <EmptyState icon={SearchX} title={t("emptyTitle")} description={t("emptyBody")} />
          )}
        </section>
      </div>
    </div>
  );
}

/** Flattens Next.js search params to a string record (first value wins, except multi-value keys). */
export function toQuery(params: Record<string, string | string[] | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (k === "page") continue;
    const value = Array.isArray(v) ? v.join(",") : v;
    if (value) out[k] = value.slice(0, 120);
  }
  return out;
}
