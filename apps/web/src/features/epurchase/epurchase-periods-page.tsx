"use client"

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { BellRing, Eye, MoreHorizontal, Pencil } from "lucide-react"
import { createColumnHelper, type ColumnDef } from "@tanstack/react-table"
import { epurchasePeriodsIndex } from "@/lib/api/epurchase-period-ledger/epurchase-period-ledger"
import { epurchasePeriodsAlert } from "@/lib/api/epurchase-period-alert/epurchase-period-alert"
import { unwrap, unwrapWithMeta, withAuth } from "@/lib/api-client"
import { formatDateTime } from "@/lib/utils"
import { DataTable } from "@/components/ui/data-table"
import { DataTableSkeleton } from "@/components/ui/data-table-skeleton"
import { DataTableColumnHeader } from "@/components/ui/data-table-column-header"
import { type DataTableFeatures } from "@/components/ui/data-table-features"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PeriodDialog } from "@/features/epurchase/components/period-dialog"
import { formatPeriod, type EPurchasePeriod } from "@/features/epurchase/period"

export type EPurchasePeriodLedgerRow = {
  id: string
  docType: "pr" | "po"
  docId: number
  docRef: string | null
  requester: string | null
  lineId: number | null
  period: EPurchasePeriod | null
  alertedAt: string | null
  daysLeft: number | null
  updatedBy: { id: number; name: string } | null
  createdAt: string
  updatedAt: string
}

export type EPurchasePeriodsPage = {
  data: EPurchasePeriodLedgerRow[]
  meta?: { page: number; perPage: number; total: number }
}

const columnHelper = createColumnHelper<DataTableFeatures, EPurchasePeriodLedgerRow>()

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}

function documentHref(row: EPurchasePeriodLedgerRow): string {
  const base = row.docType === "pr" ? "/epurchase/prs" : "/epurchase/pos"
  const ref = row.docRef ? `?ref=${encodeURIComponent(row.docRef)}` : ""
  return `${base}/${row.docId}${ref}`
}

function useEPurchasePeriodColumns(
  onEditPeriod: (row: EPurchasePeriodLedgerRow) => void,
  onSendAlert: (row: EPurchasePeriodLedgerRow) => void
): ColumnDef<DataTableFeatures, EPurchasePeriodLedgerRow>[] {
  const tc = useTranslations("epurchasePeriods.columns")
  const tt = useTranslations("epurchasePeriods.table")
  const ts = useTranslations("epurchasePeriods.status")
  const tp = useTranslations("epurchase.period")
  const router = useRouter()

  return [
    columnHelper.accessor("docType", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("docType")} />
      ),
      cell: ({ row }) => (
        <span className="uppercase">{row.getValue("docType")}</span>
      ),
    }),
    columnHelper.accessor("docRef", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("docRef")} />
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs">
          {row.original.docRef ?? `#${row.original.docId}`}
        </span>
      ),
    }),
    columnHelper.accessor("requester", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("requester")} />
      ),
      cell: ({ row }) => row.original.requester ?? "—",
    }),
    columnHelper.accessor("period", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("period")} />
      ),
      cell: ({ row }) => (
        <span className="whitespace-nowrap font-mono text-xs">
          {formatPeriod(row.getValue("period"))}
        </span>
      ),
    }),
    columnHelper.display({
      id: "status",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("status")} />
      ),
      cell: ({ row }) => {
        const { alertedAt, daysLeft } = row.original
        return (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <Badge variant={alertedAt !== null ? "default" : "outline"}>
              {alertedAt !== null ? ts("alerted") : ts("notAlerted")}
            </Badge>
            <span className="text-muted-foreground text-xs">
              {daysLeft === null
                ? "—"
                : daysLeft < 0
                  ? ts("ended")
                  : daysLeft === 0
                    ? ts("endsToday")
                    : ts("daysLeft", { days: daysLeft })}
            </span>
          </div>
        )
      },
    }),
    columnHelper.display({
      id: "description",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("description")} />
      ),
      cell: ({ row }) => (
        <span
          className="block max-w-56 truncate"
          title={row.original.period?.description ?? undefined}
        >
          {row.original.period?.description ?? "—"}
        </span>
      ),
    }),
    columnHelper.accessor("updatedBy", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("updatedBy")} />
      ),
      cell: ({ row }) => row.original.updatedBy?.name ?? "—",
    }),
    columnHelper.accessor("updatedAt", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("updatedAt")} />
      ),
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {formatDateTime(row.getValue("updatedAt"))}
        </span>
      ),
    }),
    columnHelper.display({
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => (
        <div className="flex items-center justify-end gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" className="size-8 p-0" />}
            >
              <span className="sr-only">{tt("openMenu")}</span>
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem
                  onClick={() => router.push(documentHref(row.original))}
                >
                  <Eye className="mr-2 size-4" />
                  {tt("view")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onEditPeriod(row.original)}>
                  <Pencil className="mr-2 size-4" />
                  {tp("edit")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onSendAlert(row.original)}>
                  <BellRing className="mr-2 size-4" />
                  {tt("sendAlert")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    }),
  ] as ColumnDef<DataTableFeatures, EPurchasePeriodLedgerRow>[]
}

export function EPurchasePeriodsPage() {
  const t = useTranslations("epurchasePeriods")
  const tf = useTranslations("epurchasePeriods.filter")
  const tt = useTranslations("epurchasePeriods.table")
  const qc = useQueryClient()
  const [search, setSearch] = useState("")
  const [docType, setDocType] = useState("all")
  const [page, setPage] = useState(0)
  const [perPage, setPerPage] = useState(20)
  const [periodTarget, setPeriodTarget] = useState<EPurchasePeriodLedgerRow | null>(null)

  const debouncedSearch = useDebouncedValue(search, 300)

  const alertMutation = useMutation({
    mutationFn: async (ledgerId: string) => {
      unwrap(await epurchasePeriodsAlert(ledgerId, withAuth()))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["epurchasePeriods"] })
      toast.success(tt("alertSent"))
    },
  })

  const columns = useEPurchasePeriodColumns(
    setPeriodTarget,
    (row) => alertMutation.mutate(row.id)
  )

  const query = useQuery({
    queryKey: ["epurchasePeriods", debouncedSearch, docType, page, perPage],
    queryFn: async (): Promise<EPurchasePeriodsPage> => {
      const response = await epurchasePeriodsIndex(
        {
          search: debouncedSearch || undefined,
          doc_type: docType === "all" ? undefined : (docType as "pr" | "po"),
          page: page + 1,
          per_page: perPage,
        },
        withAuth()
      )
      return unwrapWithMeta<EPurchasePeriodLedgerRow[]>(response) as EPurchasePeriodsPage
    },
    placeholderData: keepPreviousData,
    retry: false,
  })

  if (query.isPending) {
    return <DataTableSkeleton columns={8} actions={1} />
  }

  if (query.isError) {
    return (
      <div className="mt-1 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        {query.error instanceof Error && query.error.message
          ? query.error.message
          : t("loadFailed")}
      </div>
    )
  }

  const meta = query.data?.meta ?? { page: page + 1, perPage, total: 0 }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DataTable
        columns={columns}
        data={query.data?.data ?? []}
        loading={query.isFetching}
        searchPlaceholder={t("searchPlaceholder")}
        serverSearch={{
          value: search,
          onChange: (value) => {
            setSearch(value)
            setPage(0)
          },
        }}
        filterColumn="docType"
        filterValue={docType}
        onFilterChange={(value) => {
          setDocType(value)
          setPage(0)
        }}
        filterOptions={[
          { label: tf("pr"), value: "pr" },
          { label: tf("po"), value: "po" },
        ]}
        filterPlaceholder={tf("all")}
        serverPagination={{
          page,
          perPage,
          total: meta.total,
          onPaginationChange: (next) => {
            setPage(next.page)
            setPerPage(next.perPage)
          },
        }}
      />
      {periodTarget !== null && (
        <PeriodDialog
          key={periodTarget.id}
          open
          onOpenChange={(next) => {
            if (!next) setPeriodTarget(null)
          }}
          docType={periodTarget.docType}
          docId={periodTarget.docId}
          lineId={periodTarget.lineId ?? undefined}
          value={periodTarget.period}
          docRef={periodTarget.docRef}
          requester={periodTarget.requester}
        />
      )}
    </div>
  )
}
