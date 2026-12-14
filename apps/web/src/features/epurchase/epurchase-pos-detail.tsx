"use client"

import { useRouter } from "next/navigation"
import { useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { ArrowLeft, FileText, Pencil } from "lucide-react"
import { unwrapWithMeta, withAuth } from "@/lib/api-client"
import { formatDateTime, formatQty, moneyDecimalDigits } from "@/lib/utils"
import {
  epurchasePosShow,
  getEpurchasePosPdfUrl,
} from "@/lib/api/epurchase-po/epurchase-po"
import { usePrintPreview } from "@/hooks/use-print-preview"
import { PagePreloader } from "@/components/layout/page-preloader"
import { Button } from "@/components/ui/button"
import { LineItemsTable } from "@/components/line-items-table"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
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

export type EPurchasePoLine = {
  id: number
  prRefNum: string
  itemCode: string
  description: string
  description2: string
  poDescription: string | null
  qty: number | null
  unit: string
  campusCode: string
  divisionCode: string
  departmentCode: string
  location: string
  unitCost: number | null
  deliveryFee: number | null
  discount: number | null
  vat: number | null
  usdAmount: number | null
  purchaseQty: number | null
  cancelQty: number | null
  pendingQty: number | null
  currency: string
  status: string | null
  forceClose: number
  period: EPurchasePeriod | null
}

type EPurchasePoHeader = {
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

type EPurchasePoVendor = {
  id: number
  code: string
  name: string
  phone: string
  address: string
  email: string
  supplierType: string
  paymentTerm: string
  isOnboard: string
  status: string
  vatPercentage: string
}

type EPurchasePoCompany = {
  name: string
  address: string
  website: string
  phone: string
  email: string
  vat: string
}

type EPurchasePoDetail = {
  data: EPurchasePoLine[]
  meta?: {
    period?: EPurchasePeriod | null
    document?: EPurchasePoHeader | null
    vendor?: EPurchasePoVendor | null
    company?: EPurchasePoCompany | null
  }
}

export function EPurchasePoDetail({
  poId,
  refNum,
}: {
  poId: string
  refNum: string | null
}) {
  const router = useRouter()
  const t = useTranslations("epurchasePos")
  const tc = useTranslations("epurchasePos.columns")
  const td = useTranslations("epurchasePos.detail")
  const tp = useTranslations("epurchase.period")
  const print = usePrintPreview()
  const [periodOpen, setPeriodOpen] = useState(false)
  const [lineTarget, setLineTarget] = useState<EPurchasePoLine | null>(null)

  const query = useQuery({
    queryKey: ["epurchasePos", "detail", poId, refNum ?? ""],
    queryFn: async (): Promise<EPurchasePoDetail> =>
      unwrapWithMeta<
        EPurchasePoLine[],
        NonNullable<EPurchasePoDetail["meta"]>
      >(
        await epurchasePosShow(
          poId,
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
        <Button variant="outline" onClick={() => router.push("/epurchase/pos")}>
          <ArrowLeft />
          {td("back")}
        </Button>
      </div>
    )
  }

  const lines = query.data?.data ?? []
  const docPeriod = query.data?.meta?.period ?? null
  const docHeader = query.data?.meta?.document ?? null
  const vendor = query.data?.meta?.vendor ?? null
  const company = query.data?.meta?.company ?? null

  const money = (value: number | null, currency: string) =>
    value !== null
      ? `${currency ? `${currency} ` : ""}${Number(value).toFixed(moneyDecimalDigits(currency))}`
      : "—"

  const lineNet = (line: EPurchasePoLine) =>
    (line.qty ?? 0) * (line.unitCost ?? 0) - (line.discount ?? 0)
  const subtotal = lines.reduce(
    (sum, line) => sum + (line.qty ?? 0) * (line.unitCost ?? 0),
    0,
  )
  const discountTotal = lines.reduce(
    (sum, line) => sum + (line.discount ?? 0),
    0,
  )
  const deliveryTotal = lines.reduce(
    (sum, line) => sum + (line.deliveryFee ?? 0),
    0,
  )
  const vatTotal = lines.reduce(
    (sum, line) => sum + lineNet(line) * ((line.vat ?? 0) / 100),
    0,
  )
  const currency = docHeader?.currency ?? lines[0]?.currency ?? ""
  const grandTotal =
    docHeader?.amount ?? subtotal - discountTotal + vatTotal + deliveryTotal

  if (lines.length === 0) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{td("notFound")}</p>
        <Button variant="outline" onClick={() => router.push("/epurchase/pos")}>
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
            onClick={() => router.push("/epurchase/pos")}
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
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPeriodOpen(true)}
          >
            <Pencil className="mr-2 size-4" />
            {tp("edit")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              print.open(
                getEpurchasePosPdfUrl(poId),
                docHeader?.poRefNum ?? undefined,
              )
            }
            disabled={print.isPending}
          >
            <FileText className="mr-2 size-4" />
            {td("previewPdf")}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
          <CardTitle>{td("title")}</CardTitle>
          <div className="space-y-1 text-right text-sm">
            <p>
              <span className="text-muted-foreground">{tc("poRefNum")}: </span>
              <span className="font-mono">{docHeader?.poRefNum || "—"}</span>
            </p>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-3 rounded-lg border border-border p-4">
              <h2 className="text-center text-sm font-medium text-muted-foreground">
                {td("supplier")}
              </h2>
              <Separator />
              <MetaRow
                label={tc("vendorName")}
                value={docHeader?.vendorName || "—"}
              />
              {vendor !== null && (
                <>
                  <MetaRow
                    label={td("address")}
                    value={vendor.address || "—"}
                  />
                  <MetaRow label={td("phone")} value={vendor.phone || "—"} />
                  <MetaRow
                    label={td("paymentTerm")}
                    value={vendor.paymentTerm || "—"}
                  />
                </>
              )}
            </div>
            <div className="space-y-3 rounded-lg border border-border p-4">
              <h2 className="text-center text-sm font-medium text-muted-foreground">
                {td("shipTo")}
              </h2>
              <Separator />
              <MetaRow label={td("name")} value={company?.name || "—"} />
              <MetaRow
                label={td("address")}
                value={company?.address || "—"}
              />
              <MetaRow
                label={td("website")}
                value={company?.website || "—"}
              />
              <MetaRow label={td("vat")} value={company?.vat || "—"} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2">
            <MetaRow
              label={tc("prepareByName")}
              value={docHeader?.prepareByName || "—"}
            />
            <MetaRow
              label={tc("status")}
              value={docHeader?.status || "—"}
            />
            <MetaRow
              label={tc("purchaseStatus")}
              value={docHeader?.purchaseStatus || "—"}
            />
            <MetaRow
              label={tc("createdAt")}
              value={
                docHeader !== null ? formatDateTime(docHeader.createdAt) : "—"
              }
            />
            <MetaRow
              label={tc("purpose")}
              value={docHeader?.purpose || "—"}
            />
            <MetaRow
              label={tp("title")}
              value={
                <span className="font-mono text-sm">
                  {formatPeriod(docPeriod)}
                </span>
              }
            />
          </div>

          <div className="space-y-2">
            <h2 className="text-sm font-medium text-muted-foreground">
              {td("lines")}
            </h2>
            <LineItemsTable
              columns={[
                {
                  key: "no",
                  label: td("columns.no"),
                  width: "w-10",
                  cell: (_line, index) => (
                    <span className="flex h-6 items-center text-muted-foreground">
                      {index + 1}
                    </span>
                  ),
                },
                {
                  key: "prRefNum",
                  label: td("columns.prRefNum"),
                  width: "w-40",
                  cell: (line) => (
                    <span className="flex h-6 items-center font-mono">
                      {line.prRefNum || "—"}
                    </span>
                  ),
                },
                {
                  key: "itemCode",
                  label: td("columns.itemCode"),
                  width: "w-28",
                  cell: (line) => (
                    <span className="flex h-6 items-center font-mono">
                      {line.itemCode || "—"}
                    </span>
                  ),
                },
                {
                  key: "description",
                  label: td("columns.description"),
                  minWidth: 260,
                  cell: (line) => (
                    <span className="block min-w-0">
                      <span
                        className="block truncate"
                        title={line.description}
                      >
                        {line.description || "—"}
                      </span>
                      {line.description2 ? (
                        <span
                          className="block truncate text-[11px] text-muted-foreground"
                          title={line.description2}
                        >
                          {line.description2}
                        </span>
                      ) : null}
                      {line.poDescription ? (
                        <span className="block whitespace-pre-line text-[11px] text-muted-foreground">
                          {line.poDescription}
                        </span>
                      ) : null}
                    </span>
                  ),
                },
                {
                  key: "campusCode",
                  label: td("columns.campusCode"),
                  width: "w-20",
                  cell: (line) => (
                    <span className="flex h-6 items-center">
                      {line.campusCode || "—"}
                    </span>
                  ),
                },
                {
                  key: "divisionCode",
                  label: td("columns.divisionCode"),
                  width: "w-25",
                  cell: (line) => (
                    <span className="flex h-6 items-center">
                      {line.divisionCode || "—"}
                    </span>
                  ),
                },
                {
                  key: "departmentCode",
                  label: td("columns.departmentCode"),
                  width: "w-28",
                  cell: (line) => (
                    <span className="flex h-6 items-center">
                      {line.departmentCode || "—"}
                    </span>
                  ),
                },
                {
                  key: "location",
                  label: td("columns.location"),
                  width: "w-28",
                  cell: (line) => (
                    <span className="flex h-6 items-center">
                      {line.location || "—"}
                    </span>
                  ),
                },
                {
                  key: "qty",
                  label: td("columns.qty"),
                  width: "w-20",
                  cell: (line) => (
                    <span className="flex h-6 items-center font-mono">
                      {formatQty(line.qty)}
                    </span>
                  ),
                },
                {
                  key: "unit",
                  label: td("columns.unit"),
                  width: "w-20",
                  cell: (line) => (
                    <span className="flex h-6 items-center">
                      {line.unit || "—"}
                    </span>
                  ),
                },
                {
                  key: "unitCost",
                  label: td("columns.unitCost"),
                  width: "w-28",
                  cell: (line) => (
                    <span className="flex h-6 items-center font-mono">
                      {money(line.unitCost, line.currency)}
                    </span>
                  ),
                },
                {
                  key: "deliveryFee",
                  label: td("columns.deliveryFee"),
                  width: "w-32",
                  cell: (line) => (
                    <span className="flex h-6 items-center font-mono">
                      {money(line.deliveryFee, line.currency)}
                    </span>
                  ),
                },
                {
                  key: "discount",
                  label: td("columns.discount"),
                  width: "w-25",
                  cell: (line) => (
                    <span className="flex h-6 items-center font-mono">
                      {money(line.discount, line.currency)}
                    </span>
                  ),
                },
                {
                  key: "vat",
                  label: td("columns.vat"),
                  width: "w-20",
                  cell: (line) => (
                    <span className="flex h-6 items-center font-mono">
                      {line.vat !== null ? `${line.vat}%` : "—"}
                    </span>
                  ),
                },
                {
                  key: "usdAmount",
                  label: td("columns.usdAmount"),
                  width: "w-32",
                  cell: (line) => (
                    <span className="flex h-6 items-center font-mono">
                      {money(line.usdAmount, line.currency)}
                    </span>
                  ),
                },
                {
                  key: "purchaseQty",
                  label: td("columns.purchaseQty"),
                  width: "w-28",
                  cell: (line) => (
                    <span className="flex h-6 items-center font-mono">
                      {formatQty(line.purchaseQty)}
                    </span>
                  ),
                },
                {
                  key: "cancelQty",
                  label: td("columns.cancelQty"),
                  width: "w-32",
                  cell: (line) => (
                    <span className="flex h-6 items-center font-mono">
                      {formatQty(line.cancelQty)}
                    </span>
                  ),
                },
                {
                  key: "pendingQty",
                  label: td("columns.pendingQty"),
                  width: "w-28",
                  cell: (line) => (
                    <span className="flex h-6 items-center font-mono">
                      {formatQty(line.pendingQty)}
                    </span>
                  ),
                },
                {
                  key: "status",
                  label: td("columns.status"),
                  width: "w-25",
                  cell: (line) => (
                    <span className="flex h-6 items-center">
                      {line.status || "—"}
                    </span>
                  ),
                },
                {
                  key: "period",
                  label: td("columns.period"),
                  width: "w-45",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-between gap-2">
                      <span className="font-mono">
                        {formatPeriod(line.period)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        aria-label={tp("editLine")}
                        onClick={() => setLineTarget(line)}
                      >
                        <Pencil className="size-3" />
                      </Button>
                    </span>
                  ),
                },
              ]}
              rows={lines}
              rowKey={(line) => String(line.id)}
              summary={[
                {
                  key: "subtotal",
                  label: td("summary.subtotal"),
                  value: money(subtotal, currency),
                },
                ...(discountTotal > 0
                  ? [
                      {
                        key: "discount",
                        label: td("summary.discount"),
                        value: money(discountTotal, currency),
                      },
                    ]
                  : []),
                {
                  key: "vat",
                  label: td("summary.vat"),
                  value: money(vatTotal, currency),
                },
                ...(deliveryTotal > 0
                  ? [
                      {
                        key: "delivery",
                        label: td("summary.delivery"),
                        value: money(deliveryTotal, currency),
                      },
                    ]
                  : []),
                {
                  key: "grandTotal",
                  label: td("summary.grandTotal"),
                  value: money(grandTotal, currency),
                  strong: true,
                },
              ]}
            />
          </div>
        </CardContent>
      </Card>

      {print.dialog}
      {periodOpen && (
        <PeriodDialog
          open
          onOpenChange={setPeriodOpen}
          docType="po"
          docId={Number(poId)}
          docRef={docHeader?.poRefNum}
          requester={docHeader?.prepareByName}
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
          docType="po"
          docId={Number(poId)}
          lineId={lineTarget.id}
          docRef={docHeader?.poRefNum}
          requester={docHeader?.prepareByName}
          value={lineTarget.period}
        />
      )}
    </div>
  )
}
