"use client"

import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Eye, MoreHorizontal, Pencil, Printer, UserRound } from "lucide-react"
import { createColumnHelper, type ColumnDef } from "@tanstack/react-table"
import {
  epurchasePosIndex,
  getEpurchasePosPdfUrl,
} from "@/lib/api/epurchase-po/epurchase-po"
import { unwrapWithMeta, withAuth } from "@/lib/api-client"
import { formatDateTime, moneyDecimalDigits } from "@/lib/utils"
import { usePrintPreview } from "@/hooks/use-print-preview"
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

export type EPurchasePo = {
  id: number
  no: number
  poRefNum: string
  vendorName: string
  purpose: string
  amount: number | null
  currency: string
  prepareByName: string
  createdAt: string
  status: string | null
  purchaseStatus: string | null
  period: EPurchasePeriod | null
}

export type EPurchasePosPage = {
  data: EPurchasePo[]
  meta?: { page: number; perPage: number; total: number }
}

const columnHelper = createColumnHelper<DataTableFeatures, EPurchasePo>()

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}

function useEPurchaseColumns(
  onEditPeriod: (row: EPurchasePo) => void,
  onPrint: (row: EPurchasePo) => void,
): ColumnDef<DataTableFeatures, EPurchasePo>[] {
  const tc = useTranslations("epurchasePos.columns")
  const tt = useTranslations("epurchasePos.table")
  const tp = useTranslations("epurchase.period")
  const router = useRouter()

  return [
    columnHelper.accessor("poRefNum", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("poRefNum")} />
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs">{row.getValue("poRefNum")}</span>
      ),
    }),
    columnHelper.accessor("vendorName", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("vendorName")} />
      ),
      cell: ({ row }) => (
        <span className="whitespace-normal break-words">
          {row.getValue("vendorName")}
        </span>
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
        if (amount === null || amount === undefined) return "—"
        const currency: string = row.original.currency
        return `${currency ? `${currency} ` : ""}${Number(amount).toFixed(moneyDecimalDigits(currency))}`
      },
    }),
    columnHelper.accessor("prepareByName", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("prepareByName")} />
      ),
      cell: ({ row }) => row.getValue("prepareByName") || "—",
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
                      `/epurchase/pos/${row.original.id}?ref=${encodeURIComponent(row.original.poRefNum)}`
                    )
                  }
                >
                  <Eye className="mr-2 size-4" />
                  {tt("view")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onPrint(row.original)}>
                  <Printer className="mr-2 size-4" />
                  {tt("print")}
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
  ] as ColumnDef<DataTableFeatures, EPurchasePo>[]
}

export function EPurchasePosPage() {
  const t = useTranslations("epurchasePos")
  const [search, setSearch] = useState("")
  const [myPo, setMyPo] = useState(false)
  const [page, setPage] = useState(0)
  const [perPage, setPerPage] = useState(20)
  const [periodTarget, setPeriodTarget] = useState<EPurchasePo | null>(null)
  const print = usePrintPreview()

  const debouncedSearch = useDebouncedValue(search, 300)
  const columns = useEPurchaseColumns(setPeriodTarget, (row) =>
    print.open(getEpurchasePosPdfUrl(String(row.id)), row.poRefNum),
  )

  const query = useQuery({
    queryKey: ["epurchasePos", debouncedSearch, myPo, page, perPage],
    queryFn: async (): Promise<EPurchasePosPage> => {
      const response = await epurchasePosIndex(
        {
          search: debouncedSearch || undefined,
          mine: myPo ? "true" : undefined,
          page: page + 1,
          per_page: perPage,
        },
        withAuth()
      )
      return unwrapWithMeta<EPurchasePo[]>(response) as EPurchasePosPage
    },
    placeholderData: keepPreviousData,
    retry: false,
  })

  if (query.isPending) {
    return <DataTableSkeleton columns={10} actions={1} />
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
        toolbar={
          <Button
            type="button"
            variant={myPo ? "default" : "outline"}
            size="sm"
            className="h-8"
            aria-pressed={myPo}
            onClick={() => {
              setMyPo((value) => !value)
              setPage(0)
            }}
          >
            <UserRound className="mr-1 size-3.5" />
            {t("myPo")}
          </Button>
        }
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
          docType="po"
          docId={periodTarget.id}
          docRef={periodTarget.poRefNum}
          requester={periodTarget.prepareByName}
          value={periodTarget.period}
        />
      )}
      {print.dialog}
    </div>
  )
}
