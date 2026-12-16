"use client"

import * as React from "react"
import {
  useTable,
  FlexRender,
  type ColumnDef,
  type ColumnFiltersState,
  type ColumnVisibilityState,
  type ExpandedState,
  type PaginationState,
  type Row,
  type RowData,
  type SortingState,
  type TableOptions,
  type Updater,
} from "@tanstack/react-table"
import { useTranslations } from "next-intl"
import { Loader2 } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { features, type DataTableFeatures } from "./data-table-features"
import { DataTablePagination } from "./data-table-pagination"
import { DataTableToolbar } from "./data-table-toolbar"

interface FilterOption {
  label: string
  value: string
}

/** Parent-owned pagination (0-based page) for server-side tables. */
export interface DataTableServerPagination {
  page: number
  perPage: number
  total: number
  onPaginationChange: (next: { page: number; perPage: number }) => void
}

/** Parent-owned search value (sent to the API instead of a column filter). */
export interface DataTableServerSearch {
  value: string
  onChange: (value: string) => void
}

interface DataTableProps<TData extends RowData> {
  columns: ColumnDef<DataTableFeatures, TData>[]
  data: TData[]
  searchColumn?: string
  searchPlaceholder?: string
  filterColumn?: string
  filterValue?: string
  onFilterChange?: (value: string) => void
  filterOptions?: FilterOption[]
  filterPlaceholder?: string
  toolbar?: React.ReactNode
  serverPagination?: DataTableServerPagination
  serverSearch?: DataTableServerSearch
  /** In-flight server request (e.g. query.isFetching) — shows a centered spinner over the table. */
  loading?: boolean
  /**
   * Renders an expandable detail row under each expanded row (row ids reset
   * when `data` changes, e.g. on a page/filter update). Rows only become
   * expandable when this prop is provided.
   */
  renderSubRow?: (row: Row<DataTableFeatures, TData>) => React.ReactNode
}

export function DataTable<TData extends RowData>({
  columns,
  data,
  searchColumn,
  searchPlaceholder,
  filterColumn,
  filterValue,
  onFilterChange,
  filterOptions,
  filterPlaceholder,
  toolbar,
  serverPagination,
  serverSearch,
  loading = false,
  renderSubRow,
}: DataTableProps<TData>) {
  const t = useTranslations("common")
  const [sorting, setSorting] = React.useState<SortingState>([])
  const [columnFilters, setColumnFilters] =
    React.useState<ColumnFiltersState>([])
  const [columnVisibility, setColumnVisibility] =
    React.useState<ColumnVisibilityState>({})
  const [rowSelection, setRowSelection] = React.useState({})
  const [expanded, setExpanded] = React.useState<ExpandedState>({})

  // Row ids are index-based, so expansion never survives a data swap
  // (new page, filter, or search) — adjusted during render per
  // https://react.dev/learn/you-might-not-need-an-effect
  const [prevData, setPrevData] = React.useState(data)
  if (prevData !== data) {
    setPrevData(data)
    setExpanded({})
  }

  // Toolbar status filter (parent-owned via filterValue) merged into the
  // columnFilters state. Its id is always excluded from the internal state so
  // the prop value stays the single source of truth for that column.
  const mergedColumnFilters = React.useMemo<ColumnFiltersState>(() => {
    if (!filterColumn) return columnFilters
    const others = columnFilters.filter((f) => f.id !== filterColumn)
    if (!filterValue || filterValue === "all") return others
    return [...others, { id: filterColumn, value: filterValue }]
  }, [columnFilters, filterColumn, filterValue])

  const options: TableOptions<DataTableFeatures, TData> = {
    features,
    data,
    columns,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    initialState: {
      pagination: { pageIndex: 0, pageSize: 20 },
    },
    state: {
      sorting,
      columnFilters: mergedColumnFilters,
      columnVisibility,
      rowSelection,
      ...(renderSubRow ? { expanded } : {}),
      ...(serverPagination
        ? {
            pagination: {
              pageIndex: serverPagination.page,
              pageSize: serverPagination.perPage,
            } satisfies PaginationState,
          }
        : {}),
    },
    ...(serverPagination
      ? {
          manualPagination: true,
          rowCount: serverPagination.total,
          autoResetPageIndex: false,
          onPaginationChange: (updater: Updater<PaginationState>) => {
            const next =
              typeof updater === "function"
                ? updater({
                    pageIndex: serverPagination.page,
                    pageSize: serverPagination.perPage,
                  })
                : updater
            serverPagination.onPaginationChange({
              page: next.pageIndex,
              perPage: next.pageSize,
            })
          },
        }
      : {}),
    ...(renderSubRow
      ? {
          getRowCanExpand: () => true,
          onExpandedChange: setExpanded,
        }
      : {}),
  }

  const table = useTable(options)

  const showToolbar = Boolean(searchColumn || serverSearch)
  const searchValue = serverSearch
    ? serverSearch.value
    : searchColumn
      ? ((table.getColumn(searchColumn)?.getFilterValue() as string) ?? "")
      : ""
  const handleSearchChange = serverSearch
    ? serverSearch.onChange
    : searchColumn
      ? (value: string) => table.getColumn(searchColumn)?.setFilterValue(value)
      : undefined

  return (
    <div className="flex min-h-0 flex-1 flex-col space-y-4">
      {showToolbar && (
        <DataTableToolbar
          searchValue={searchValue}
          onSearchChange={handleSearchChange}
          searchPlaceholder={searchPlaceholder}
          filterColumn={filterColumn}
          filterValue={filterValue}
          onFilterChange={onFilterChange}
          filterOptions={filterOptions}
          filterPlaceholder={filterPlaceholder}
        >
          {toolbar}
        </DataTableToolbar>
      )}
      <div
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border"
        aria-busy={loading || undefined}
      >
        <Table containerClassName="min-h-0 flex-1 overflow-y-auto print:overflow-x-visible print:overflow-y-visible">
          <TableHeader className="[&>tr>th]:sticky [&>tr>th]:top-0 [&>tr>th]:z-10 [&>tr>th]:border-b [&>tr>th]:bg-background">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder ? null : (
                      <FlexRender header={header} />
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <React.Fragment key={row.id}>
                  <TableRow
                    data-state={row.getIsSelected() && "selected"}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        <FlexRender cell={cell} />
                      </TableCell>
                    ))}
                  </TableRow>
                  {renderSubRow && row.getIsExpanded() ? (
                    <TableRow
                      data-state="expanded"
                      id={`sub-${row.id}`}
                      className="bg-muted/30"
                    >
                      <TableCell colSpan={columns.length} className="p-0">
                        {renderSubRow(row)}
                      </TableCell>
                    </TableRow>
                  ) : null}
                </React.Fragment>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center"
                >
                  No results.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        {loading && (
          <div
            role="status"
            className="absolute inset-0 z-10 flex items-center justify-center bg-background/60"
          >
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
            <span className="sr-only">{t("loading")}</span>
          </div>
        )}
      </div>
      <DataTablePagination table={table} />
    </div>
  )
}
