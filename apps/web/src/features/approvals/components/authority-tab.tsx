"use client"

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { createColumnHelper, type ColumnDef } from "@tanstack/react-table"
import { MoreHorizontal, Plus, Pencil, Trash2 } from "lucide-react"
import {
  approvalsTocaEntriesDestroy,
  approvalsTocaEntriesIndex,
} from "@/lib/api/toca-entry/toca-entry"
import { approvalsFlowsIndex } from "@/lib/api/approval-flow/approval-flow"
import { unwrap, unwrapWithMeta, withAuth } from "@/lib/api-client"
import { useMe } from "@/hooks/use-me"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { DataTable } from "@/components/ui/data-table"
import { DataTableSkeleton } from "@/components/ui/data-table-skeleton"
import { DataTableColumnHeader } from "@/components/ui/data-table-column-header"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { type DataTableFeatures } from "@/components/ui/data-table-features"
import { AuthorityDialog, type TocaEntryRow } from "./authority-dialog"
import type { ApprovalFlowRow } from "./flow-dialog"
import { decideStepLabels, subjectLabel } from "../approval-types"

type TocaEntriesPage = {
  data: TocaEntryRow[]
  meta?: { page: number; perPage: number; total: number }
}

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
})

const columnHelper = createColumnHelper<DataTableFeatures, TocaEntryRow>()

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}

function useAuthorityColumns({
  canManage,
  onEditRequest,
  onDeleteRequest,
}: {
  canManage: boolean
  onEditRequest: (entry: TocaEntryRow) => void
  onDeleteRequest: (entry: TocaEntryRow) => void
}): ColumnDef<DataTableFeatures, TocaEntryRow>[] {
  const tc = useTranslations("approvals.settings.columns")
  const tt = useTranslations("approvals.settings.table")
  const ts = useTranslations("approvals.subjects")
  const flowsQuery = useQuery({
    queryKey: ["approvalFlows"],
    queryFn: async () =>
      unwrap<ApprovalFlowRow[]>(await approvalsFlowsIndex(undefined, withAuth())),
  })
  const stepLabels = decideStepLabels(flowsQuery.data)
  return [
    columnHelper.accessor("name", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("name")} />
      ),
    }),
    columnHelper.display({
      id: "users",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("users")} />
      ),
      cell: ({ row }) => {
        const users = row.original.users
        if (users.length === 0) {
          return <span className="text-muted-foreground">—</span>
        }
        return (
          <div className="flex flex-wrap gap-1">
            {users.map((user) => (
              <Badge key={user.id} variant="secondary">
                {user.name}
              </Badge>
            ))}
          </div>
        )
      },
    }),
    columnHelper.accessor("subjectType", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("subject")} />
      ),
      cell: ({ row }) => {
        const subject = row.getValue("subjectType")
        return subjectLabel(ts, String(subject))
      },
    }),
    columnHelper.accessor("stepKey", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("step")} />
      ),
      cell: ({ row }) => {
        const key = row.getValue("stepKey") as string | null
        if (!key) {
          return <span className="text-muted-foreground">{tt("anyStep")}</span>
        }
        const label = stepLabels.get(key)
        return label ?? <span className="font-mono text-xs">{key}</span>
      },
    }),
    columnHelper.display({
      id: "band",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("band")} />
      ),
      cell: ({ row }) => {
        const entry = row.original
        const from = money.format(Number(entry.minAmount))
        const to = entry.maxAmount
          ? money.format(Number(entry.maxAmount))
          : tt("noUpperLimit")
        return (
          <span className="tabular-nums">
            {from} – {to}
          </span>
        )
      },
    }),
    columnHelper.display({
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        if (!canManage) return null
        const entry = row.original
        return (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" className="size-8 p-0" />}>
              <span className="sr-only">{tt("openMenu")}</span>
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => onEditRequest(entry)}>
                  <Pencil className="mr-2 size-4" />
                  {tt("edit")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={() => onDeleteRequest(entry)}
                >
                  <Trash2 className="mr-2 size-4" />
                  {tt("delete")}
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )
      },
    }),
  ] as ColumnDef<DataTableFeatures, TocaEntryRow>[]
}

export function AuthorityTab() {
  const t = useTranslations("approvals.settings.authority")
  const tt = useTranslations("approvals.settings.table")
  const qc = useQueryClient()
  const meQuery = useMe()
  const permissions = (meQuery.data?.permissions ?? []) as string[]
  const canManage = permissions.includes("approvals.manage")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(0)
  const [perPage, setPerPage] = useState(20)
  const [editing, setEditing] = useState<TocaEntryRow | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<TocaEntryRow | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  const debouncedSearch = useDebouncedValue(search, 300)

  const query = useQuery({
    queryKey: ["tocaEntries", debouncedSearch, page, perPage],
    queryFn: async (): Promise<TocaEntriesPage> => {
      const response = await approvalsTocaEntriesIndex(
        {
          search: debouncedSearch || undefined,
          page: page + 1,
          per_page: perPage,
        },
        withAuth()
      )
      return unwrapWithMeta<TocaEntryRow[]>(response) as TocaEntriesPage
    },
    placeholderData: keepPreviousData,
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) =>
      unwrap(await approvalsTocaEntriesDestroy(id, withAuth())),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tocaEntries"] })
      setDeleteTarget(null)
      toast.success(t("deleted"))
    },
  })

  const columns = useAuthorityColumns({
    canManage,
    onEditRequest: (entry) => {
      setEditing(entry)
      setFormOpen(true)
    },
    onDeleteRequest: setDeleteTarget,
  })

  if (query.isPending) {
    return <DataTableSkeleton columns={6} actions={1} />
  }

  const meta = query.data?.meta ?? { page: page + 1, perPage, total: 0 }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DataTable
        columns={columns}
        data={query.data?.data ?? []}
        loading={query.isFetching}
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
        searchPlaceholder={tt("searchPlaceholder")}
        toolbar={
          canManage ? (
            <Button
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              <Plus className="mr-2 size-4" />
              {t("newTitle")}
            </Button>
          ) : null
        }
      />

      {formOpen && (
        <AuthorityDialog
          key={editing?.id ?? "new"}
          open
          onOpenChange={(open) => {
            if (!open) {
              setFormOpen(false)
              setEditing(null)
            }
          }}
          editing={editing}
        />
      )}

      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteTitle")}</DialogTitle>
            <DialogDescription>
              {tt.rich("deleteDescription", {
                name: deleteTarget?.name ?? "",
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleteMutation.isPending}
            >
              {tt("cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? tt("deleting") : tt("confirmDelete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
