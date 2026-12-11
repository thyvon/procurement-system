"use client"

import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Eye, MoreHorizontal, Pencil } from "lucide-react"
import { createColumnHelper, type ColumnDef } from "@tanstack/react-table"
import { epurchasePrsIndex } from "@/lib/api/epurchase-pr/epurchase-pr"
import { unwrapWithMeta, withAuth } from "@/lib/api-client"
import { formatDateTime, moneyDecimalDigits } from "@/lib/utils"
import { DataTable } from "@/components/ui/data-table"
import { DataTableSkeleton } from "@/components/ui/data-table-skeleton"
import { DataTableColumnHeader } from "@/components/ui/data-table-column-header"
import { type DataTableFeatures } from "@/components/ui/data-table-features"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  EPurchaseLoginRequired,
  requiresEPurchaseLogin,
} from "@/features/epurchase/components/login-required"
import { PeriodDialog } from "@/features/epurchase/components/period-dialog"
import { formatPeriod, type EPurchasePeriod } from "@/features/epurchase/period"

export type EPurchasePr = {
  id: number
  no: number
  refNum: string
  purpose: string
  amount: number | null
  requester: string
  createdAt: string
  status: string | null
  purchaseStatus: string | null
  period: EPurchasePeriod | null
}

export type EPurchasePrsPage = {
  data: EPurchasePr[]
  meta?: { page: number; perPage: number; total: number }
}

const columnHelper = createColumnHelper<DataTableFeatures, EPurchasePr>()

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}

function useEPurchaseColumns(
  onEditPeriod: (row: EPurchasePr) => void
): ColumnDef<DataTableFeatures, EPurchasePr>[] {
  const tc = useTranslations("epurchasePrs.columns")
  const tt = useTranslations("epurchasePrs.table")
  const tp = useTranslations("epurchase.period")
  const router = useRouter()

  return [
    columnHelper.accessor("refNum", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("refNum")} />
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.getValue("refNum")}</span>
      ),
    }),
    columnHelper.accessor("purpose", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("purpose")} />
      ),
      cell: ({ row }) => {
        const purpose: string = row.getValue("purpose")
        return (
          <span className="whitespace-normal break-words">{purpose}</span>
        )
      },
    }),
    columnHelper.accessor("amount", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("amount")} />
      ),
      cell: ({ row }) => {
        const amount = row.getValue("amount")
        return amount !== null && amount !== undefined
          ? `$${Number(amount).toFixed(moneyDecimalDigits("USD"))}`
          : "—"
      },
    }),
    columnHelper.accessor("requester", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("requester")} />
      ),
      cell: ({ row }) => row.getValue("requester") || "—",
    }),
    columnHelper.accessor("createdAt", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("createdAt")} />
      ),
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {formatDateTime(row.getValue("createdAt"))}
        </span>
      ),
    }),
    columnHelper.accessor("status", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("status")} />
      ),
      cell: ({ row }) => row.getValue("status") || "—",
    }),
    columnHelper.accessor("purchaseStatus", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("purchaseStatus")} />
      ),
      cell: ({ row }) => row.getValue("purchaseStatus") || "—",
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
                  onClick={() =>
                    router.push(
                      `/epurchase/prs/${row.original.id}?ref=${encodeURIComponent(row.original.refNum)}`
                    )
                  }
                >
                  <Eye className="mr-2 size-4" />
                  {tt("view")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onEditPeriod(row.original)}>
                  <Pencil className="mr-2 size-4" />
                  {tp("edit")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    }),
  ] as ColumnDef<DataTableFeatures, EPurchasePr>[]
}

export function EPurchasePrsPage() {
  const t = useTranslations("epurchasePrs")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(0)
  const [perPage, setPerPage] = useState(20)
  const [periodTarget, setPeriodTarget] = useState<EPurchasePr | null>(null)

  const debouncedSearch = useDebouncedValue(search, 300)
  const columns = useEPurchaseColumns(setPeriodTarget)

  const query = useQuery({
    queryKey: ["epurchasePrs", debouncedSearch, page, perPage],
    queryFn: async (): Promise<EPurchasePrsPage> => {
      const response = await epurchasePrsIndex(
        {
          search: debouncedSearch || undefined,
          page: page + 1,
          per_page: perPage,
        },
        withAuth()
      )
      return unwrapWithMeta<EPurchasePr[]>(response) as EPurchasePrsPage
    },
    placeholderData: keepPreviousData,
    retry: false,
  })

  if (query.isPending) {
    return <DataTableSkeleton columns={8} actions={1} />
  }

  if (query.isError) {
    if (requiresEPurchaseLogin(query.error)) {
      return <EPurchaseLoginRequired />
    }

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
          docType="pr"
          docId={periodTarget.id}
          docRef={periodTarget.refNum}
          requester={periodTarget.requester}
          value={periodTarget.period}
        />
      )}
    </div>
  )
}
