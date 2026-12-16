"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState, type ComponentType } from "react";
import { useTranslations } from "next-intl";
import { createColumnHelper, type ColumnDef } from "@tanstack/react-table";
import { format } from "date-fns";
import {
  Banknote,
  ChevronRight,
  PiggyBank,
  ReceiptText,
  Wallet,
  XIcon,
} from "lucide-react";
import {
  reportingSpentReportIndex,
  reportingSpentReportSummary,
} from "@/lib/api/spent-report/spent-report";
import type {
  ReportingSpentReportIndexInvoiceType,
  ReportingSpentReportIndexParams,
  ReportingSpentReportIndexStatus,
  ReportingSpentReportIndexType,
  ReportingSpentReportSummary200Data,
} from "@/lib/api/model";
import { unwrap, unwrapWithMeta, withAuth } from "@/lib/api-client";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { cn, formatDate, formatMoney } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { DataTableColumnHeader } from "@/components/ui/data-table-column-header";
import { DataTableSkeleton } from "@/components/ui/data-table-skeleton";
import { DatePicker } from "@/components/ui/date-picker";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { type DataTableFeatures } from "@/components/ui/data-table-features";
import { CashRequestStatusBadge } from "@/features/payments/components/cash-request-status-badge";
import { SpentReportLines } from "./components/spent-report-lines";

type SpentReportRow = {
  id: string;
  code: string;
  type: string;
  status: string;
  campus: string;
  division: string;
  department: string;
  requestDate: string | null;
  requestedUsd: number;
  invoicedUsd: number;
  spentUsd: number;
  remainingUsd: number;
};

type SpentReportPageData = {
  data: SpentReportRow[];
  meta?: { page: number; perPage: number; total: number };
};

/** Non-null invoice-type scope of the sub-reports (overview has none). */
type SpentReportScope = Exclude<ReportingSpentReportIndexInvoiceType, null>;

const TYPE_KEYS: Record<string, true> = {
  petty_cash: true,
  advance: true,
  cash: true,
};

const columnHelper = createColumnHelper<DataTableFeatures, SpentReportRow>();

function useSpentReportColumns(): ColumnDef<
  DataTableFeatures,
  SpentReportRow
>[] {
  const tc = useTranslations("reports.columns");
  const tl = useTranslations("reports.lines");
  const tt = useTranslations("reports.types");

  return [
    columnHelper.display({
      id: "expand",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => row.toggleExpanded()}
          aria-expanded={row.getIsExpanded()}
          aria-controls={`sub-${row.id}`}
          aria-label={row.getIsExpanded() ? tl("collapse") : tl("expand")}
          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <ChevronRight
            className={cn(
              "size-4 transition-transform",
              row.getIsExpanded() && "rotate-90"
            )}
          />
        </button>
      ),
    }),
    columnHelper.accessor("code", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("code")} />
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.getValue("code")}</span>
      ),
    }),
    columnHelper.accessor("type", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("type")} />
      ),
      cell: ({ row }) => {
        const type = row.getValue("type") as string;
        return (
          <span className="text-muted-foreground">
            {TYPE_KEYS[type] ? tt(type) : type}
          </span>
        );
      },
    }),
    columnHelper.accessor("status", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("status")} />
      ),
      cell: ({ row }) => (
        <CashRequestStatusBadge status={row.getValue("status") as string} />
      ),
    }),
    columnHelper.accessor("campus", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("campus")} />
      ),
      cell: ({ row }) => row.getValue("campus") || "—",
    }),
    columnHelper.accessor("division", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("division")} />
      ),
      cell: ({ row }) => row.getValue("division") || "—",
    }),
    columnHelper.accessor("department", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("department")} />
      ),
      cell: ({ row }) => row.getValue("department") || "—",
    }),
    columnHelper.accessor("requestDate", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("requestDate")} />
      ),
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {formatDate(row.getValue("requestDate"))}
        </span>
      ),
    }),
    columnHelper.accessor("requestedUsd", {
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={tc("requestedUsd")}
          className="justify-end"
        />
      ),
      cell: ({ row }) => (
        <span className="block text-right tabular-nums">
          {formatMoney(Number(row.getValue("requestedUsd")), "USD")}
        </span>
      ),
    }),
    columnHelper.accessor("invoicedUsd", {
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={tc("invoicedUsd")}
          className="justify-end"
        />
      ),
      cell: ({ row }) => (
        <span className="block text-right tabular-nums">
          {formatMoney(Number(row.getValue("invoicedUsd")), "USD")}
        </span>
      ),
    }),
    columnHelper.accessor("spentUsd", {
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={tc("spentUsd")}
          className="justify-end"
        />
      ),
      cell: ({ row }) => (
        <span className="block text-right font-medium tabular-nums">
          {formatMoney(Number(row.getValue("spentUsd")), "USD")}
        </span>
      ),
    }),
    columnHelper.accessor("remainingUsd", {
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={tc("remainingUsd")}
          className="justify-end"
        />
      ),
      cell: ({ row }) => (
        <span className="block text-right tabular-nums">
          {formatMoney(Number(row.getValue("remainingUsd")), "USD")}
        </span>
      ),
    }),
  ] as ColumnDef<DataTableFeatures, SpentReportRow>[];
}

function SummaryCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number;
  icon: ComponentType<{ className?: string }>;
}) {
  return (
    <Card className="rounded-2xl shadow-xs ring-foreground/6 transition-all duration-300 hover:shadow-md">
      <CardContent className="space-y-3.5 pt-1">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">
            {label}
          </span>
          <div className="flex size-9 items-center justify-center rounded-full bg-primary/8 text-primary">
            <Icon className="size-4" />
          </div>
        </div>
        <div className="text-2xl font-semibold tracking-tight tabular-nums">
          {formatMoney(value, "USD")}
        </div>
      </CardContent>
    </Card>
  );
}

function SummaryCardSkeleton() {
  return (
    <Card className="rounded-2xl shadow-xs ring-foreground/6">
      <CardContent className="space-y-3.5 pt-1" aria-busy="true">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="size-9 rounded-full" />
        </div>
        <Skeleton className="h-7 w-32" />
      </CardContent>
    </Card>
  );
}

export function SpentReportPage({
  invoiceType,
}: {
  /** Sub-reports pass their invoice-type scope; the overview stays unscoped. */
  invoiceType?: SpentReportScope;
}) {
  const t = useTranslations("reports");
  const tt = useTranslations("payments.table");
  const ts = useTranslations("reports.summary");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState<Date>();
  const [dateTo, setDateTo] = useState<Date>();
  const [page, setPage] = useState(0);
  const [perPage, setPerPage] = useState(20);

  const debouncedSearch = useDebouncedValue(search, 300);

  const baseParams: ReportingSpentReportIndexParams = {
    search: debouncedSearch || undefined,
    type:
      typeFilter === "all"
        ? undefined
        : (typeFilter as ReportingSpentReportIndexType),
    invoice_type: invoiceType,
    status:
      statusFilter === "all"
        ? undefined
        : (statusFilter as ReportingSpentReportIndexStatus),
    date_from: dateFrom ? format(dateFrom, "yyyy-MM-dd") : undefined,
    date_to: dateTo ? format(dateTo, "yyyy-MM-dd") : undefined,
  };

  const rowsQuery = useQuery({
    queryKey: [
      "spent-report",
      "rows",
      invoiceType,
      debouncedSearch,
      typeFilter,
      statusFilter,
      dateFrom,
      dateTo,
      page,
      perPage,
    ],
    queryFn: async (): Promise<SpentReportPageData> => {
      const response = await reportingSpentReportIndex(
        { ...baseParams, page: page + 1, per_page: perPage },
        withAuth()
      );
      const envelope = unwrapWithMeta<
        unknown,
        { page: number; perPage: number; total: number }
      >(response);
      return {
        data: (envelope.data ?? []) as SpentReportRow[],
        meta: envelope.meta,
      };
    },
    placeholderData: keepPreviousData,
  });

  const summaryQuery = useQuery({
    queryKey: [
      "spent-report",
      "summary",
      invoiceType,
      debouncedSearch,
      typeFilter,
      statusFilter,
      dateFrom,
      dateTo,
    ],
    queryFn: async () => {
      const response = await reportingSpentReportSummary(baseParams, withAuth());
      return unwrap<ReportingSpentReportSummary200Data>(response);
    },
    placeholderData: keepPreviousData,
  });

  const columns = useSpentReportColumns();

  const filtersTouched =
    debouncedSearch !== "" ||
    typeFilter !== "all" ||
    statusFilter !== "all" ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const clearFilters = () => {
    setSearch("");
    setTypeFilter("all");
    setStatusFilter("all");
    setDateFrom(undefined);
    setDateTo(undefined);
    setPage(0);
  };

  if (rowsQuery.isPending) {
    return <DataTableSkeleton columns={12} actions={0} />;
  }

  if (rowsQuery.isError) {
    return (
      <div className="mt-1 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        {rowsQuery.error instanceof Error && rowsQuery.error.message
          ? rowsQuery.error.message
          : t("loadFailed")}
      </div>
    );
  }

  const meta = rowsQuery.data?.meta ?? { page: page + 1, perPage, total: 0 };
  const rows = rowsQuery.data?.data ?? [];
  const summary = summaryQuery.data;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {invoiceType ? t(`titles.${invoiceType}`) : t("titles.overview")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        {invoiceType && (
          <Badge variant="outline">
            {t(`types.${invoiceType}`)}
          </Badge>
        )}
      </div>

      <div
        className="grid shrink-0 grid-cols-2 gap-4 xl:grid-cols-4"
        aria-busy={summaryQuery.isPending}
      >
        {summaryQuery.isPending ? (
          Array.from({ length: 4 }, (_, index) => (
            <SummaryCardSkeleton key={index} />
          ))
        ) : (
          <>
            <SummaryCard
              label={ts("requestedUsd")}
              value={summary?.requestedUsd ?? 0}
              icon={Banknote}
            />
            <SummaryCard
              label={ts("invoicedUsd")}
              value={summary?.invoicedUsd ?? 0}
              icon={ReceiptText}
            />
            <SummaryCard
              label={ts("spentUsd")}
              value={summary?.spentUsd ?? 0}
              icon={Wallet}
            />
            <SummaryCard
              label={ts("remainingUsd")}
              value={summary?.remainingUsd ?? 0}
              icon={PiggyBank}
            />
          </>
        )}
      </div>

      <DataTable
        columns={columns}
        data={rows}
        loading={rowsQuery.isFetching}
        renderSubRow={(row) => (
          <SpentReportLines
            cashRequestId={row.original.id}
            invoiceType={invoiceType}
          />
        )}
        serverSearch={{
          value: search,
          onChange: (value) => {
            setSearch(value);
            setPage(0);
          },
        }}
        serverPagination={{
          page,
          perPage,
          total: meta.total,
          onPaginationChange: (next) => {
            setPage(next.page);
            setPerPage(next.perPage);
          },
        }}
        filterColumn="status"
        filterValue={statusFilter}
        onFilterChange={(value) => {
          setStatusFilter(value);
          setPage(0);
        }}
        filterOptions={[
          { label: tt("draft"), value: "draft" },
          { label: tt("inReview"), value: "in_review" },
          { label: tt("approved"), value: "approved" },
          { label: tt("rejected"), value: "rejected" },
          { label: tt("returned"), value: "returned" },
          { label: tt("cancelled"), value: "cancelled" },
          { label: tt("cleared"), value: "cleared" },
        ]}
        filterPlaceholder={tt("allStatuses")}
        searchPlaceholder={t("searchPlaceholder")}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            {!invoiceType && (
              <Select
                value={typeFilter}
                onValueChange={(value) => {
                  setTypeFilter(value ?? "all");
                  setPage(0);
                }}
                items={[
                  { value: "all", label: t("types.all") },
                  { value: "petty_cash", label: t("types.petty_cash") },
                  { value: "advance", label: t("types.advance") },
                  { value: "cash", label: t("types.cash") },
                ]}
              >
                <SelectTrigger className="h-8">
                  <SelectValue placeholder={t("types.all")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("types.all")}</SelectItem>
                  <SelectItem value="petty_cash">
                    {t("types.petty_cash")}
                  </SelectItem>
                  <SelectItem value="advance">{t("types.advance")}</SelectItem>
                  <SelectItem value="cash">{t("types.cash")}</SelectItem>
                </SelectContent>
              </Select>
            )}

            <DatePicker
              value={dateFrom}
              onChange={(date) => {
                setDateFrom(date);
                setPage(0);
              }}
              placeholder={t("dateFrom")}
              disabled={(date) => (dateTo ? date > dateTo : false)}
            />
            <DatePicker
              value={dateTo}
              onChange={(date) => {
                setDateTo(date);
                setPage(0);
              }}
              placeholder={t("dateTo")}
              disabled={(date) => (dateFrom ? date < dateFrom : false)}
            />

            {filtersTouched && (
              <Button
                variant="ghost"
                className="h-8 px-2 text-muted-foreground"
                onClick={clearFilters}
              >
                <XIcon className="size-3.5" />
                {t("clearFilters")}
              </Button>
            )}
          </div>
        }
      />
    </div>
  );
}
