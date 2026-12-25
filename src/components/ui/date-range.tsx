import { useFormatter } from "next-intl";

/** Displays a rental interval in Africa/Casablanca time (configured in i18n/request.ts). */
export function DateRange({ start, end, className }: { start: Date; end: Date; className?: string }) {
  const format = useFormatter();
  return (
    <span className={className}>
      {format.dateTimeRange(start, end, { dateStyle: "medium", timeStyle: "short" })}
    </span>
  );
}

export function DateTime({ value, className, dateOnly = false }: { value: Date; className?: string; dateOnly?: boolean }) {
  const format = useFormatter();
  return (
    <time dateTime={value.toISOString()} className={className}>
      {format.dateTime(value, dateOnly ? { dateStyle: "medium" } : { dateStyle: "medium", timeStyle: "short" })}
    </time>
  );
}

export function RelativeTime({ value, className }: { value: Date; className?: string }) {
  const format = useFormatter();
  return (
    <time dateTime={value.toISOString()} className={className} title={format.dateTime(value, { dateStyle: "medium", timeStyle: "short" })}>
      {format.relativeTime(value)}
    </time>
  );
}
