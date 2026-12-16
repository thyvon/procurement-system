"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { reportingSpentReportLines } from "@/lib/api/spent-report/spent-report";
import type {
  ReportingSpentReportLines200DataItem,
  ReportingSpentReportLinesInvoiceType,
} from "@/lib/api/model";
import { unwrap, withAuth } from "@/lib/api-client";
import { formatDate, formatMoney, formatQty } from "@/lib/utils";
import {
  LineItemsTable,
  type LineItemsColumn,
} from "@/components/line-items-table";
import { Skeleton } from "@/components/ui/skeleton";

/** Row shape of the lines endpoint — the spec types rows as a bare map. */
type SpentReportLine = {
  id: string;
  invoiceCode: string;
  invoiceDate: string | null;
  itemCode: string | null;
  description: string;
  vendor: string;
  qty: number;
  uom: string | null;
  unitPriceUsd: number;
  discountUsd: number;
  vatUsd: number;
  amountUsd: number;
  allocatedPaidUsd: number;
};

export function SpentReportLines({
  cashRequestId,
  invoiceType,
}: {
  cashRequestId: string;
  /** Sub-report scope: only the lines of this invoice type are shown. */
  invoiceType?: Exclude<ReportingSpentReportLinesInvoiceType, null>;
}) {
  const t = useTranslations("reports.lines");

  const query = useQuery({
    queryKey: ["spent-report", "lines", cashRequestId, invoiceType],
    queryFn: async (): Promise<SpentReportLine[]> => {
      const response = await reportingSpentReportLines(
        cashRequestId,
        invoiceType ? { invoice_type: invoiceType } : undefined,
        withAuth()
      );
      const rows = unwrap<ReportingSpentReportLines200DataItem[]>(response);
      return (rows ?? []) as SpentReportLine[];
    },
  });

  if (query.isPending) {
    return (
      <div className="space-y-2 p-4">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-2/3" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <p className="p-4 text-sm text-destructive">
        {query.error instanceof Error && query.error.message
          ? query.error.message
          : t("loadFailed")}
      </p>
    );
  }

  const lines = query.data ?? [];

  if (lines.length === 0) {
    return (
      <p className="p-4 text-sm text-muted-foreground">{t("noLines")}</p>
    );
  }

  const totalAmount = lines.reduce(
    (sum, line) => sum + Number(line.amountUsd),
    0
  );
  const totalPaid = lines.reduce(
    (sum, line) => sum + Number(line.allocatedPaidUsd),
    0
  );

  const columns: LineItemsColumn<SpentReportLine>[] = [
    {
      key: "invoiceCode",
      label: t("invoice"),
      width: "w-28",
      cell: (line) => (
        <span className="flex h-6 items-center font-mono text-xs">
          {line.invoiceCode}
        </span>
      ),
    },
    {
      key: "invoiceDate",
      label: t("date"),
      width: "w-24",
      cell: (line) => (
        <span className="flex h-6 items-center text-xs whitespace-nowrap">
          {formatDate(line.invoiceDate)}
        </span>
      ),
    },
    {
      key: "itemCode",
      label: t("itemCode"),
      width: "w-32",
      cell: (line) => (
        <span className="flex h-6 items-center text-xs whitespace-nowrap">
          {line.itemCode || "—"}
        </span>
      ),
    },
    {
      key: "description",
      label: t("description"),
      minWidth: 280,
      cell: (line) => (
        <span
          className="flex min-h-6 items-center py-0.5 text-xs whitespace-pre-wrap break-words"
          title={line.description}
        >
          {line.description}
        </span>
      ),
    },
    {
      key: "vendor",
      label: t("vendor"),
      width: "w-48",
      cell: (line) => (
        <span
          className="flex min-h-6 items-center py-0.5 text-xs whitespace-pre-wrap break-words"
          title={line.vendor}
        >
          {line.vendor}
        </span>
      ),
    },
    {
      key: "qty",
      label: t("qty"),
      width: "w-20",
      align: "right",
      cell: (line) => (
        <span className="flex h-6 items-center justify-end text-xs tabular-nums">
          {formatQty(line.qty)}
        </span>
      ),
    },
    {
      key: "uom",
      label: t("uom"),
      width: "w-24",
      cell: (line) => (
        <span className="flex h-6 items-center text-xs">
          {line.uom || "—"}
        </span>
      ),
    },
    {
      key: "unitPriceUsd",
      label: t("unitPriceUsd"),
      width: "w-28",
      align: "right",
      cell: (line) => (
        <span className="flex h-6 items-center justify-end text-xs tabular-nums">
          {formatMoney(Number(line.unitPriceUsd), "USD")}
        </span>
      ),
    },
    {
      key: "discountUsd",
      label: t("discountUsd"),
      width: "w-28",
      align: "right",
      cell: (line) => (
        <span className="flex h-6 items-center justify-end text-xs tabular-nums">
          {formatMoney(Number(line.discountUsd), "USD")}
        </span>
      ),
    },
    {
      key: "vatUsd",
      label: t("vatUsd"),
      width: "w-24",
      align: "right",
      cell: (line) => (
        <span className="flex h-6 items-center justify-end text-xs tabular-nums">
          {formatMoney(Number(line.vatUsd), "USD")}
        </span>
      ),
    },
    {
      key: "amountUsd",
      label: t("amountUsd"),
      width: "w-28",
      align: "right",
      cell: (line) => (
        <span className="flex h-6 items-center justify-end text-xs tabular-nums">
          {formatMoney(Number(line.amountUsd), "USD")}
        </span>
      ),
    },
    {
      key: "allocatedPaidUsd",
      label: t("allocatedPaidUsd"),
      width: "w-28",
      align: "right",
      cell: (line) => (
        <span className="flex h-6 items-center justify-end text-xs tabular-nums">
          {formatMoney(Number(line.allocatedPaidUsd), "USD")}
        </span>
      ),
    },
  ];

  return (
    <div className="p-4">
      <LineItemsTable
        columns={columns}
        rows={lines}
        rowKey={(line) => line.id}
        showIndex
        summary={[
          {
            key: "amount",
            label: t("amountUsd"),
            value: formatMoney(totalAmount, "USD"),
          },
          {
            key: "paid",
            label: t("allocatedPaidUsd"),
            value: formatMoney(totalPaid, "USD"),
            strong: true,
          },
        ]}
      />
    </div>
  );
}
