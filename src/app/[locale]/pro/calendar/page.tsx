import { ChevronLeft, ChevronRight } from "lucide-react";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { BlockForm, CancelBlockButton } from "@/components/pro/block-forms";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { DateRange } from "@/components/ui/date-range";
import { Notice } from "@/components/ui/notice";
import { utcToZonedLocalInput, zonedLocalToUtc } from "@/domain/time";
import type { Locale } from "@/i18n/config";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { requireBusinessPage } from "@/server/auth/session";
import { availabilityGrid, listCalendar } from "@/server/services/availability";
import { listBusinessProducts } from "@/server/services/products";

const DAYS = 14;

function addDays(isoDate: string, n: number) {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export default async function CalendarPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await requireBusinessPage(locale as Locale);
  const sp = await searchParams;
  const today = utcToZonedLocalInput(new Date()).slice(0, 10);
  const from = sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : today;
  const to = addDays(from, DAYS);
  const fromUtc = zonedLocalToUtc(`${from}T00:00`) ?? new Date();
  const toUtc = zonedLocalToUtc(`${to}T00:00`) ?? new Date();
  const [t, format, grid, entries, products] = await Promise.all([
    getTranslations("pro.calendar"),
    getFormatter(),
    availabilityGrid(ctx, from, DAYS),
    listCalendar(ctx, fromUtc, toUtc),
    listBusinessProducts(ctx),
  ]);
  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i));
  const rows = new Map<string, { title: string; capacity: number; cells: Map<string, number> }>();
  for (const g of grid) {
    const row = rows.get(g.product_id) ?? { title: g.title, capacity: Number(g.capacity), cells: new Map() };
    row.cells.set(g.day, Number(g.available));
    rows.set(g.product_id, row);
  }
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <Card>
        <CardHeader
          title={t("gridTitle")}
          description={t("gridHint")}
          actions={
            <div className="flex items-center gap-1">
              <Link href={{ pathname: "/pro/calendar", query: { from: addDays(from, -DAYS) } }} className="grid h-9 w-9 place-items-center rounded-md border border-sand-300 hover:bg-sand-100" aria-label={t("previous")}>
                <ChevronLeft className="rtl-flip h-4 w-4" aria-hidden />
              </Link>
              <Link href="/pro/calendar" className="rounded-md border border-sand-300 px-3 py-1.5 text-sm hover:bg-sand-100">{t("today")}</Link>
              <Link href={{ pathname: "/pro/calendar", query: { from: addDays(from, DAYS) } }} className="grid h-9 w-9 place-items-center rounded-md border border-sand-300 hover:bg-sand-100" aria-label={t("next")}>
                <ChevronRight className="rtl-flip h-4 w-4" aria-hidden />
              </Link>
            </div>
          }
        />
        <CardBody className="overflow-x-auto p-0">
          {rows.size ? (
            <table className="w-full min-w-[56rem] border-collapse text-xs">
              <caption className="sr-only">{t("gridCaption")}</caption>
              <thead>
                <tr>
                  <th scope="col" className="sticky start-0 bg-white px-3 py-2 text-start font-semibold">{t("product")}</th>
                  {days.map((d) => {
                    const date = new Date(`${d}T12:00:00Z`);
                    return (
                      <th key={d} scope="col" className={cn("px-1 py-2 text-center font-medium", d === today && "text-clay-700")}>
                        <span className="block">{format.dateTime(date, { weekday: "short", timeZone: "UTC" })}</span>
                        <span className="block">{format.dateTime(date, { day: "numeric", month: "numeric", timeZone: "UTC" })}</span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {[...rows.entries()].map(([id, row]) => (
                  <tr key={id} className="border-t border-sand-200">
                    <th scope="row" className="sticky start-0 max-w-48 truncate bg-white px-3 py-2 text-start font-medium">
                      <Link href={`/pro/products/${id}`} className="hover:underline">{row.title}</Link>
                    </th>
                    {days.map((d) => {
                      const a = row.cells.get(d) ?? row.capacity;
                      const tone = a === 0 ? "bg-danger-50 text-danger-700" : a < row.capacity ? "bg-warning-50 text-warning-700" : "bg-leaf-100 text-leaf-700";
                      return (
                        <td key={d} className="p-0.5 text-center">
                          <span className={cn("block rounded py-1.5 font-semibold tabular-nums", tone)} title={t("cellTitle", { available: a, capacity: row.capacity })}>
                            {a}
                            <span className="sr-only"> / {row.capacity}</span>
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-5 text-sm text-text-muted">{t("noProducts")}</p>
          )}
        </CardBody>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("agendaTitle")} description={t("agendaHint")} />
          <CardBody>
            {entries.length ? (
              <ul className="divide-y divide-sand-200 text-sm">
                {entries.map((e) => (
                  <li key={`${e.kind}-${e.id}`} className="flex items-start justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="font-medium">{e.quantity} × {e.productTitle}</p>
                      <p className="text-xs text-text-muted"><DateRange start={e.start} end={e.end} /></p>
                      <p className="text-xs">
                        {e.kind === "reservation" ? (
                          <Link href={`/pro/reservations/${e.reservationId}`} className="underline">{t("reservation")} {e.reference} · {e.customerName ?? "—"}</Link>
                        ) : (
                          <span className="text-text-muted">{t(`kinds.${e.blockKind}`)}{e.note ? ` · ${e.note}` : ""}</span>
                        )}
                      </p>
                    </div>
                    {e.kind === "block" && ctx.can.manageAvailability ? <CancelBlockButton id={e.id} /> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-muted">{t("noEntries")}</p>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("blockTitle")} description={t("blockSubtitle")} />
          <CardBody>
            {ctx.can.manageAvailability ? (
              <BlockForm products={products.map((p) => ({ id: p.id, title: p.title }))} minLocal={`${from}T08:00`} />
            ) : (
              <Notice tone="info">{t("notApproved")}</Notice>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
