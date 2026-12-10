"use client";

import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import { formatBytes } from "@/lib/format";
import type { TablePreview } from "@/lib/sheet/sheet";

/** The top-left corner of a spreadsheet result (first rows and columns), before the download. */
export default function ResultTable({ table, name }: { table: TablePreview; name?: string }) {
  const t = useTranslations("ToolUi");
  const shownColumns = table.rows[0]?.length ?? 0;
  const cut = table.rows.length < table.totalRows || shownColumns < table.totalColumns;
  const title = [t("tablePreview"), name, table.sheet && table.sheet !== name ? table.sheet : null].filter(Boolean).join(" · ");
  if (table.rows.length === 0) return <p className="text-sm text-muted">{t("tableEmpty")}</p>;
  return (
    <div className="flex flex-col gap-2">
      {/* Scrolls sideways inside its own box, reachable by keyboard. */}
      <div role="region" aria-label={title} tabIndex={0} className="max-h-80 overflow-auto rounded-xl border border-border">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">{title}</caption>
          <tbody>
            {table.rows.map((row, i) => (
              <tr key={i} className="border-b border-border last:border-b-0">
                {row.map((cell, j) => (
                  <td key={j} className="whitespace-nowrap px-3 py-1.5 tabular-nums">
                    <span className="block max-w-56 truncate" title={cell.length > 24 ? cell : undefined}>
                      {cell}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm font-semibold">{title}</p>
      {cut && (
        <p className="text-sm text-muted">
          {t("tableMore", { rows: table.rows.length, totalRows: table.totalRows, columns: shownColumns, totalColumns: table.totalColumns })}
        </p>
      )}
    </div>
  );
}

/** What an archive holds: names and sizes, before the download. */
export function EntryList({ entries }: { entries: { name: string; size: number }[] }) {
  const t = useTranslations("ToolUi");
  const locale = useLocale() as Locale;
  const MAX = 50;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold">{t("entriesTitle", { count: entries.length })}</p>
      <ul className="max-h-60 overflow-auto rounded-xl border border-border text-sm" tabIndex={0} aria-label={t("entriesTitle", { count: entries.length })}>
        {entries.slice(0, MAX).map((entry, i) => (
          <li key={`${i}-${entry.name}`} className="flex items-baseline justify-between gap-3 border-b border-border px-3 py-1.5 last:border-b-0">
            <span className="min-w-0 break-all">{entry.name}</span>
            <span className="shrink-0 text-muted tabular-nums">{formatBytes(entry.size, locale)}</span>
          </li>
        ))}
      </ul>
      {entries.length > MAX && <p className="text-sm text-muted">{t("entriesMore", { shown: MAX, total: entries.length })}</p>}
    </div>
  );
}
