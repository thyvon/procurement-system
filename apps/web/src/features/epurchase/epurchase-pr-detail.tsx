"use client"

import { useRouter } from "next/navigation"
import { useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { ArrowLeft, Pencil } from "lucide-react"
import { unwrapWithMeta, withAuth } from "@/lib/api-client"
import { formatDateTime, formatQty, moneyDecimalDigits } from "@/lib/utils"
import { epurchasePrsShow } from "@/lib/api/epurchase-pr/epurchase-pr"
import { PagePreloader } from "@/components/layout/page-preloader"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import {
  EPurchaseLoginRequired,
  requiresEPurchaseLogin,
} from "@/features/epurchase/components/login-required"
import { PeriodDialog } from "@/features/epurchase/components/period-dialog"
import { formatPeriod, type EPurchasePeriod } from "@/features/epurchase/period"

function MetaRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <Label className="w-36 shrink-0 text-left text-muted-foreground after:ml-1 after:content-[':']">
        {label}
      </Label>
      <span className="min-w-0 break-words text-sm">{value}</span>
    </div>
  )
}

export type EPurchasePrLine = {
  id: number
  itemCode: string
  description: string
  description3: string
  campusCode: string
  divisionCode: string
  departmentCode: string
  qty: number | null
  unitType: string
  unitPrice: number | null
  subTotal: number | null
  currency: string
  status: string | null
  canceled: number
  received: number
  purchaseOrderQty: number
  remainAfterPo: number
  forceClose: number
  period: EPurchasePeriod | null
}

type EPurchasePrHeader = {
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

type EPurchasePrDetail = {
  data: EPurchasePrLine[]
  meta?: { period?: EPurchasePeriod | null; document?: EPurchasePrHeader | null }
}

export function EPurchasePrDetail({
  prId,
  refNum,
}: {
  prId: string
  refNum: string | null
}) {
  const router = useRouter()
  const t = useTranslations("epurchasePrs")
  const tc = useTranslations("epurchasePrs.columns")
  const td = useTranslations("epurchasePrs.detail")
  const tp = useTranslations("epurchase.period")
  const [periodOpen, setPeriodOpen] = useState(false)
  const [lineTarget, setLineTarget] = useState<EPurchasePrLine | null>(null)

  const query = useQuery({
    queryKey: ["epurchasePrs", "detail", prId, refNum ?? ""],
    queryFn: async (): Promise<EPurchasePrDetail> =>
      unwrapWithMeta<
        EPurchasePrLine[],
        NonNullable<EPurchasePrDetail["meta"]>
      >(
        await epurchasePrsShow(
          prId,
          refNum !== null ? { ref: refNum } : undefined,
          withAuth(),
        ),
      ),
    retry: false,
  })

  if (query.isPending) {
    return <PagePreloader />
  }

  if (query.isError) {
    if (requiresEPurchaseLogin(query.error)) {
      return <EPurchaseLoginRequired />
    }

    return (
      <div className="space-y-4">
        <div className="mt-1 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {query.error instanceof Error && query.error.message
            ? query.error.message
            : t("loadFailed")}
        </div>
        <Button variant="outline" onClick={() => router.push("/epurchase/prs")}>
          <ArrowLeft />
          {td("back")}
        </Button>
      </div>
    )
  }

  const lines = query.data?.data ?? []
  const docPeriod = query.data?.meta?.period ?? null
  const docHeader = query.data?.meta?.document ?? null

  const money = (value: number | null, currency: string) =>
    value !== null
      ? `${currency ? `${currency} ` : ""}${Number(value).toFixed(moneyDecimalDigits(currency))}`
      : "—"

  if (lines.length === 0) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{td("notFound")}</p>
        <Button variant="outline" onClick={() => router.push("/epurchase/prs")}>
          <ArrowLeft />
          {td("back")}
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={() => router.push("/epurchase/prs")}
            aria-label={td("back")}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              {refNum ?? td("title")}
            </h1>
            {refNum !== null ? (
              <p className="text-sm text-muted-foreground">{td("title")}</p>
            ) : null}
          </div>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>{td("header")}</CardTitle>
          <Button variant="outline" size="sm" onClick={() => setPeriodOpen(true)}>
            <Pencil className="mr-2 size-4" />
            {tp("edit")}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {docHeader !== null && (
            <div className="grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2">
              <div className="space-y-3">
                <MetaRow
                  label={tc("refNum")}
                  value={
                    <span className="font-mono">
                      {docHeader.refNum || "—"}
                    </span>
                  }
                />
                <MetaRow
                  label={tc("purpose")}
                  value={docHeader.purpose || "—"}
                />
                <MetaRow
                  label={tc("amount")}
                  value={
                    docHeader.amount !== null
                      ? `$${Number(docHeader.amount).toFixed(moneyDecimalDigits("USD"))}`
                      : "—"
                  }
                />
              </div>
              <div className="space-y-3">
                <MetaRow
                  label={tc("requester")}
                  value={docHeader.requester || "—"}
                />
                <MetaRow
                  label={tc("createdAt")}
                  value={formatDateTime(docHeader.createdAt)}
                />
                <MetaRow
                  label={tc("status")}
                  value={docHeader.status || "—"}
                />
                <MetaRow
                  label={tc("purchaseStatus")}
                  value={docHeader.purchaseStatus || "—"}
                />
              </div>
            </div>
          )}
          <MetaRow
            label={tp("title")}
            value={
              <span className="font-mono text-sm">{formatPeriod(docPeriod)}</span>
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{td("lines")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/60">
                <tr>
                  <th className="min-w-[120px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.itemCode")}
                  </th>
                  <th className="min-w-[260px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.description")}
                  </th>
                  <th className="min-w-[90px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.campusCode")}
                  </th>
                  <th className="min-w-[100px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.divisionCode")}
                  </th>
                  <th className="min-w-[110px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.departmentCode")}
                  </th>
                  <th className="min-w-[80px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.qty")}
                  </th>
                  <th className="min-w-[110px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.canceled")}
                  </th>
                  <th className="min-w-[150px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.purchaseOrderQty")}
                  </th>
                  <th className="min-w-[120px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.remainAfterPo")}
                  </th>
                  <th className="min-w-[80px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.unitType")}
                  </th>
                  <th className="min-w-[100px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.unitPrice")}
                  </th>
                  <th className="min-w-[120px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.subTotal")}
                  </th>
                  <th className="min-w-[100px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.status")}
                  </th>
                  <th className="min-w-[180px] px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    {td("columns.period")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr key={line.id} className="border-t border-border">
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">
                      {line.itemCode || "—"}
                    </td>
                    <td className="px-3 py-2">
                      <span className="whitespace-normal break-words">
                        {line.description || "—"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {line.campusCode || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {line.divisionCode || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {line.departmentCode || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono">
                      {formatQty(line.qty)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono">
                      {formatQty(line.canceled)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono">
                      {formatQty(line.purchaseOrderQty)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono">
                      {formatQty(line.remainAfterPo)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {line.unitType || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono">
                      {money(line.unitPrice, line.currency)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono">
                      {money(line.subTotal, line.currency)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {line.status || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs">
                          {formatPeriod(line.period)}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          aria-label={tp("editLine")}
                          onClick={() => setLineTarget(line)}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {periodOpen && (
        <PeriodDialog
          open
          onOpenChange={setPeriodOpen}
          docType="pr"
          docId={Number(prId)}
          docRef={docHeader?.refNum}
          requester={docHeader?.requester}
          value={docPeriod}
        />
      )}
      {lineTarget !== null && (
        <PeriodDialog
          key={lineTarget.id}
          open
          onOpenChange={(next) => {
            if (!next) setLineTarget(null)
          }}
          docType="pr"
          docId={Number(prId)}
          lineId={lineTarget.id}
          docRef={docHeader?.refNum}
          requester={docHeader?.requester}
          value={lineTarget.period}
        />
      )}
    </div>
  )
}
