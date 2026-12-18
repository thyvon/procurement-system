"use client"

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { createColumnHelper, type ColumnDef } from "@tanstack/react-table"
import { IdCard, MoreHorizontal, Plus, Pencil, UserX } from "lucide-react"
import {
  usersUsersDestroy,
  usersUsersIndex,
  usersUsersStore,
  usersUsersUpdate,
} from "@/lib/api/user/user"
import type { UserResource } from "@/lib/api/model"
import { rolesRolesIndex } from "@/lib/api/role/role"
import { approvalsTocaEntriesIndex } from "@/lib/api/toca-entry/toca-entry"
import { subjectLabel } from "@/features/approvals/approval-types"
import { EmployeeProfileDialog } from "@/features/employee-profiles/employee-profile-dialog"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import { DataTableSkeleton } from "@/components/ui/data-table-skeleton"
import { DataTableColumnHeader } from "@/components/ui/data-table-column-header"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RequiredMark } from "@/components/required-mark"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { unwrap, unwrapWithMeta, withAuth } from "@/lib/api-client"
import { useMe } from "@/hooks/use-me"
import { type DataTableFeatures } from "@/components/ui/data-table-features"

type AuthorityEntryRow = {
  id: string
  name: string
  subjectType: string
  minAmount: string
  maxAmount: string | null
  users: { id: number; name: string }[]
}

type UsersPage = {
  data: UserResource[]
  meta?: { page: number; perPage: number; total: number }
}

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
})

const columnHelper = createColumnHelper<DataTableFeatures, UserResource>()

const initialsOf = (name: string) =>
  name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}

function useUserColumns({
  onEditRequest,
  onDeactivateRequest,
  onProfileRequest,
  canManageUsers,
  meId,
}: {
  onEditRequest: (user: UserResource) => void
  onDeactivateRequest: (user: UserResource) => void
  onProfileRequest: (user: UserResource) => void
  canManageUsers: boolean
  meId: number | null
}): ColumnDef<DataTableFeatures, UserResource>[] {
  const tc = useTranslations("users.columns")
  const tt = useTranslations("users.table")
  return [
    columnHelper.accessor("name", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("name")} />
      ),
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <Avatar className="size-8">
            {row.original.avatar && (
              <AvatarImage src={row.original.avatar} alt="" />
            )}
            <AvatarFallback className="text-xs">
              {initialsOf(row.original.name)}
            </AvatarFallback>
          </Avatar>
          <span className="font-medium">{row.getValue("name")}</span>
        </div>
      ),
    }),
    columnHelper.accessor("email", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("email")} />
      ),
    }),
    columnHelper.accessor("roles", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("roles")} />
      ),
      enableSorting: false,
      cell: ({ row }) => {
        const roles = (row.original.roles ?? []) as string[]
        if (roles.length === 0) {
          return <span className="text-muted-foreground">—</span>
        }
        return (
          <div className="flex flex-wrap gap-1">
            {roles.map((role) => (
              <Badge key={role} variant="secondary">
                {role}
              </Badge>
            ))}
          </div>
        )
      },
    }),
    columnHelper.accessor("isActive", {
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={tc("status")} />
      ),
      cell: ({ row }) => (
        <span className={row.getValue("isActive") ? "text-green-600" : "text-muted-foreground"}>
          {row.getValue("isActive") ? tt("active") : tt("inactive")}
        </span>
      ),
    }),
    columnHelper.display({
      id: "actions",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const user = row.original
        const isSelf = meId !== null && user.id === meId
        const canEdit = canManageUsers || isSelf
        const canDeactivate = canManageUsers && !isSelf
        if (!canEdit && !canDeactivate) {
          return null
        }
        return (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" className="size-8 p-0" />}>
              <span className="sr-only">{tt("openMenu")}</span>
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                {canEdit && (
                  <DropdownMenuItem onClick={() => onEditRequest(user)}>
                    <Pencil className="mr-2 size-4" />
                    {tt("edit")}
                  </DropdownMenuItem>
                )}
                {canManageUsers && (
                  <DropdownMenuItem onClick={() => onProfileRequest(user)}>
                    <IdCard className="mr-2 size-4" />
                    {tt("employeeProfile")}
                  </DropdownMenuItem>
                )}
                {(canEdit || canManageUsers) && canDeactivate && (
                  <DropdownMenuSeparator />
                )}
                {canDeactivate && (
                  <DropdownMenuItem
                    className="text-destructive"
                    onClick={() => onDeactivateRequest(user)}
                  >
                    <UserX className="mr-2 size-4" />
                    {tt("deactivate")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )
      },
    }),
  ] as ColumnDef<DataTableFeatures, UserResource>[]
}

const EMPTY_FORM = {
  name: "",
  email: "",
  password: "",
  roles: [] as string[],
  tocaEntryIds: null as string[] | null,
  isActive: true,
}

export function UsersTab() {
  const t = useTranslations("users.users")
  const tt = useTranslations("users.table")
  const tCol = useTranslations("approvals.settings.columns")
  const tAppr = useTranslations("approvals.settings.table")
  const ts = useTranslations("approvals.subjects")
  const qc = useQueryClient()
  const meQuery = useMe()
  const permissions = (meQuery.data?.permissions ?? []) as string[]
  const canManageUsers = permissions.includes("users.manage")
  const canManageApprovals = permissions.includes("approvals.manage")
  const meId = meQuery.data?.id ?? null
  const [statusFilter, setStatusFilter] = useState("all")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(0)
  const [perPage, setPerPage] = useState(20)
  const [editing, setEditing] = useState<UserResource | null>(null)
  const [deactivateTarget, setDeactivateTarget] = useState<UserResource | null>(null)
  const [profileTarget, setProfileTarget] = useState<{
    id: number
    name: string
  } | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState({ ...EMPTY_FORM })

  const debouncedSearch = useDebouncedValue(search, 300)
  const status = statusFilter === "all" ? undefined : statusFilter

  const query = useQuery({
    queryKey: ["users", debouncedSearch, status, page, perPage],
    queryFn: async (): Promise<UsersPage> => {
      const response = await usersUsersIndex(
        {
          search: debouncedSearch || undefined,
          is_active: status === undefined ? undefined : status === "true",
          page: page + 1,
          per_page: perPage,
        },
        withAuth()
      )
      return unwrapWithMeta<UserResource[]>(response) as UsersPage
    },
    placeholderData: keepPreviousData,
  })

  const rolesQuery = useQuery({
    queryKey: ["roles"],
    queryFn: async () =>
      unwrap<{ id: number; name: string }[]>(await rolesRolesIndex(undefined, withAuth())),
    enabled: formOpen && canManageUsers,
  })

  const tocaQuery = useQuery({
    queryKey: ["tocaEntries"],
    queryFn: async () =>
      unwrap<AuthorityEntryRow[]>(await approvalsTocaEntriesIndex(undefined, withAuth())),
    enabled: formOpen && canManageApprovals,
  })

  // Current membership of the edited user, derived from the loaded entries
  // until the user touches a checkbox (then the snapshot in the form wins).
  const derivedTocaIds = (tocaQuery.data ?? [])
    .filter((entry) => entry.users.some((user) => user.id === editing?.id))
    .map((entry) => entry.id)

  const groupedEntries = (tocaQuery.data ?? []).reduce(
    (groups, entry) => {
      const group = groups.get(entry.subjectType)
      if (group) {
        group.push(entry)
      } else {
        groups.set(entry.subjectType, [entry])
      }
      return groups
    },
    new Map<string, AuthorityEntryRow[]>()
  )

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) {
        const payload: {
          name: string
          email: string
          password?: string
          is_active: boolean
          roles?: string[]
          toca_entry_ids?: string[]
        } = {
          name: form.name,
          email: form.email,
          is_active: form.isActive,
        }
        if (canManageUsers) {
          payload.roles = form.roles
        }
        if (canManageApprovals) {
          payload.toca_entry_ids = form.tocaEntryIds ?? derivedTocaIds
        }
        if (form.password.trim()) {
          payload.password = form.password
        }
        return unwrap<UserResource>(
          await usersUsersUpdate(editing.id, payload, withAuth()),
        )
      }
      const storePayload: {
        name: string
        email: string
        password: string
        is_active: boolean
        roles: string[]
        toca_entry_ids?: string[]
      } = {
        name: form.name,
        email: form.email,
        password: form.password,
        is_active: form.isActive,
        roles: form.roles,
      }
      if (canManageApprovals) {
        storePayload.toca_entry_ids = form.tocaEntryIds ?? []
      }
      return unwrap<UserResource>(
        await usersUsersStore(storePayload, withAuth()),
      )
    },
    onSuccess: (saved) => {
      const wasEditing = editing !== null
      qc.invalidateQueries({ queryKey: ["users"] })
      if (canManageApprovals) {
        qc.invalidateQueries({ queryKey: ["tocaEntries"] })
      }
      setFormOpen(false)
      toast.success(wasEditing ? t("updated") : t("created"))
      setEditing(null)
      setForm({ ...EMPTY_FORM })
      if (!wasEditing) {
        setProfileTarget({ id: saved.id, name: saved.name })
      }
    },
  })

  const deactivateMutation = useMutation({
    mutationFn: async (id: number) =>
      unwrap(await usersUsersDestroy(id, withAuth())),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["users"] })
      setDeactivateTarget(null)
      toast.success(t("deactivated"))
    },
  })

  const columns = useUserColumns({
    onEditRequest: (user) => {
      setEditing(user)
      setForm({
        name: user.name,
        email: user.email,
        password: "",
        roles: (user.roles ?? []) as string[],
        tocaEntryIds: null,
        isActive: user.isActive,
      })
      setFormOpen(true)
    },
    onDeactivateRequest: setDeactivateTarget,
    onProfileRequest: (user) =>
      setProfileTarget({ id: user.id, name: user.name }),
    canManageUsers,
    meId,
  })

  const canSave =
    form.name.trim() !== "" &&
    form.email.trim() !== "" &&
    (editing !== null || form.password.trim() !== "")

  if (query.isPending) {
    return <DataTableSkeleton columns={5} actions={1} />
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
        filterColumn="isActive"
        filterValue={statusFilter}
        onFilterChange={(value) => {
          setStatusFilter(value)
          setPage(0)
        }}
        filterOptions={[
          { label: tt("active"), value: "true" },
          { label: tt("inactive"), value: "false" },
        ]}
        filterPlaceholder={tt("allStatuses")}
        toolbar={
          canManageUsers ? (
            <Button
              onClick={() => {
                setEditing(null)
                setForm({ ...EMPTY_FORM })
                setFormOpen(true)
              }}
            >
              <Plus className="mr-2 size-4" />
              {t("newTitle")}
            </Button>
          ) : null
        }
      />

      {/* Create / Edit dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? t("editTitle") : t("newTitle")}</DialogTitle>
            <DialogDescription>
              {editing ? t("editDescription") : t("newDescription")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Label htmlFor="user-name" className="w-28 shrink-0 text-left after:ml-1 after:content-[':']">{t("name")} <RequiredMark /></Label>
              <Input
                id="user-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={t("namePlaceholder")}
                className="flex-1"
              />
            </div>
            <div className="flex items-center gap-3">
              <Label htmlFor="user-email" className="w-28 shrink-0 text-left after:ml-1 after:content-[':']">{t("email")} <RequiredMark /></Label>
              <Input
                id="user-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder={t("emailPlaceholder")}
                className="flex-1"
              />
            </div>
            <div className="flex items-center gap-3">
              <Label htmlFor="user-password" className="w-28 shrink-0 text-left after:ml-1 after:content-[':']">{t("password")} {!editing && <RequiredMark />}</Label>
              <Input
                id="user-password"
                type="password"
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                placeholder={editing ? t("passwordKeepPlaceholder") : t("passwordCreatePlaceholder")}
                className="flex-1"
              />
            </div>
            {canManageUsers && (
              <div className="flex items-start gap-3">
                <span className="w-28 shrink-0 pt-1.5 text-left after:ml-1 after:content-[':']">{t("roles")}</span>
                <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-2">
                  {(rolesQuery.data ?? []).map((role) => (
                    <label
                      key={role.id}
                      className="flex items-center gap-2 text-sm leading-none"
                    >
                      <Checkbox
                        checked={form.roles.includes(role.name)}
                        onCheckedChange={(checked) =>
                          setForm((f) => ({
                            ...f,
                            roles: checked
                              ? [...f.roles, role.name]
                              : f.roles.filter((r) => r !== role.name),
                          }))
                        }
                      />
                      {role.name}
                    </label>
                  ))}
                  {rolesQuery.isPending && formOpen && (
                    <span className="text-xs text-muted-foreground">
                      {t("loadingRoles")}
                    </span>
                  )}
                </div>
              </div>
            )}
            {canManageApprovals && (
              <div className="flex items-start gap-3">
                <span className="w-28 shrink-0 pt-1.5 text-left after:ml-1 after:content-[':']">{t("authoritySets")}</span>
                <div className="flex flex-1 flex-col gap-4">
                  {[...groupedEntries].map(([subjectType, entries]) => {
                    const assigned = form.tocaEntryIds ?? derivedTocaIds
                    return (
                      <div key={subjectType} className="space-y-1.5">
                        <div className="text-sm font-medium">
                          {subjectLabel(ts, subjectType)}:
                        </div>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>{tCol("name")}</TableHead>
                              <TableHead>{tCol("band")}</TableHead>
                              <TableHead className="w-12" />
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {entries.map((entry) => (
                              <TableRow key={entry.id}>
                                <TableCell>{entry.name}</TableCell>
                                <TableCell className="tabular-nums">
                                  {money.format(Number(entry.minAmount))} –{" "}
                                  {entry.maxAmount
                                    ? money.format(Number(entry.maxAmount))
                                    : tAppr("noUpperLimit")}
                                </TableCell>
                                <TableCell className="text-right">
                                  <Checkbox
                                    aria-label={entry.name}
                                    checked={assigned.includes(entry.id)}
                                    onCheckedChange={(checked) =>
                                      setForm((f) => ({
                                        ...f,
                                        tocaEntryIds: checked
                                          ? [...assigned, entry.id]
                                          : assigned.filter((id) => id !== entry.id),
                                      }))
                                    }
                                  />
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )
                  })}
                  {tocaQuery.isPending && formOpen && (
                    <span className="text-xs text-muted-foreground">
                      {t("loadingAuthoritySets")}
                    </span>
                  )}
                </div>
              </div>
            )}
            <div className="flex items-center gap-3">
              <Label htmlFor="user-active" className="w-28 shrink-0 text-left after:ml-1 after:content-[':']">{t("active")}</Label>
              <Switch
                id="user-active"
                checked={form.isActive}
                onCheckedChange={(checked) => setForm((f) => ({ ...f, isActive: checked }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setFormOpen(false)}
              disabled={saveMutation.isPending}
            >
              {t("cancel")}
            </Button>
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={
                saveMutation.isPending ||
                !canSave ||
                (canManageApprovals && tocaQuery.isPending)
              }
            >
              {saveMutation.isPending ? t("saving") : t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deactivate confirmation dialog */}
      <Dialog open={!!deactivateTarget} onOpenChange={(open) => !open && setDeactivateTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deactivateTitle")}</DialogTitle>
            <DialogDescription>
              {t.rich("deactivateDescription", {
                name: deactivateTarget?.name ?? "",
                strong: (chunks) => <strong>{chunks}</strong>,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeactivateTarget(null)}
              disabled={deactivateMutation.isPending}
            >
              {tt("cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => deactivateTarget && deactivateMutation.mutate(deactivateTarget.id)}
              disabled={deactivateMutation.isPending}
            >
              {deactivateMutation.isPending ? tt("deleting") : tt("confirmDeactivate")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EmployeeProfileDialog
        userId={profileTarget?.id ?? 0}
        userName={profileTarget?.name ?? ""}
        open={profileTarget !== null}
        onOpenChange={(open) => !open && setProfileTarget(null)}
      />
    </div>
  )
}
