"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ArrowLeft, Pencil, Plus } from "lucide-react";
import { unwrap, withAuth } from "@/lib/api-client";
import { formatDate, formatDateTime, formatMoney, formatQty } from "@/lib/utils";
import type { InvoiceResource } from "@/lib/api/model/invoiceResource";
import type { StoreInvoicePaymentRequest } from "@/lib/api/model/storeInvoicePaymentRequest";
import type { InvoiceLineResource } from "@/lib/api/model/invoiceLineResource";
import type { InvoicePaymentResource } from "@/lib/api/model/invoicePaymentResource";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { LineItemsTable } from "@/components/line-items-table";
import { InvoiceStatusBadge } from "./components/invoice-status-badge";
import { InvoicePaymentBadge } from "./components/invoice-payment-badge";
import { PaymentDialog } from "./components/payment-dialog";
import { PagePreloader } from "@/components/layout/page-preloader";
import {
  paymentTermLabel,
  paymentTypeLabel,
  resolveLineDiscounts,
  sumLineDiscounts,
  txTypeLabel,
} from "./invoice-helpers";
import { useMe } from "@/hooks/use-me";
import { INVOICE_BRANCHES, type InvoiceBranch } from "./invoice-branches";

function MetaRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <Label className="w-36 shrink-0 text-left text-muted-foreground after:ml-1 after:content-[':']">
        {label}
      </Label>
      <span className="min-w-0 break-words text-sm">{value}</span>
    </div>
  );
}

interface InvoiceDetailProps {
  branch: InvoiceBranch;
  invoiceId: string;
}

export function InvoiceDetail({ branch, invoiceId }: InvoiceDetailProps) {
  const router = useRouter();
  const tf = useTranslations("invoices.form");
  const td = useTranslations("invoices.detail");
  const tt = useTranslations("invoices.table");
  const tc = useTranslations("invoices.columns");
  const tp = useTranslations("invoices.payments");
  const { client, sourcedLines, managePermission } = INVOICE_BRANCHES[branch];
  const meQuery = useMe();
  const qc = useQueryClient();
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<InvoicePaymentResource | null>(
    null
  );

  const showQuery = useQuery({
    queryKey: ["invoices", "detail", invoiceId],
    queryFn: async (): Promise<InvoiceResource> =>
      unwrap(await client.show(invoiceId, withAuth())),
  });

  // Mirrors the API: voiding is an update-performed write, so the same
  // manage + owner gate as every other mutation applies.
  const voidMutation = useMutation({
    mutationFn: async (paymentId: string) =>
      unwrap(await client.destroyPayment(invoiceId, paymentId, withAuth())),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoices"] });
      toast.success(tp("voided"));
      setVoidTarget(null);
    },
  });

  if (showQuery.isPending) {
    return <PagePreloader />;
  }

  if (showQuery.isError || !showQuery.data) {
    return (
      <div className="mt-1 min-w-0 space-y-4">
        <Button variant="outline" onClick={() => router.push(`/invoices/${branch}`)}>
          {tf("back")}
        </Button>
        <p className="text-sm text-destructive">{tf("loadFailed")}</p>
      </div>
    );
  }

  const invoice = showQuery.data;
  const status = invoice.status;
  const permissions = (meQuery.data?.permissions ?? []) as string[];
  const canManage = permissions.includes(managePermission);
  const isOwner =
    invoice.createdById != null &&
    meQuery.data != null &&
    invoice.createdById === meQuery.data.id;
  // Mirrors the API: the branch's *.manage AND owner, only while a draft.
  const canEdit = canManage && isOwner && status === "draft";

  const txTypeText = txTypeLabel(tf, invoice.transactionType);
  const paymentTermText = paymentTermLabel(tf, invoice.paymentTerm);

  const subtotal = (invoice.lines ?? []).reduce(
    (sum, line) => sum + Number(line.lineTotal ?? 0),
    0
  );
  const lineDiscountTotal = sumLineDiscounts(invoice.lines ?? []);
  const { displayDiscount } = resolveLineDiscounts(
    lineDiscountTotal,
    Number(invoice.discountAmount ?? 0)
  );

  return (
    <div className="mt-1 min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={() => router.push(`/invoices/${branch}`)}
            aria-label={tf("back")}
          >
            <ArrowLeft />
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">
                {invoice.code}
              </h1>
              <InvoiceStatusBadge status={status} />
            </div>
            <p className="text-sm text-muted-foreground">{td("subtitle")}</p>
          </div>
        </div>
        {canEdit ? (
          <Button
            onClick={() => router.push(`/invoices/${branch}/${invoice.id}/edit`)}
          >
            <Pencil />
            {tt("edit")}
          </Button>
        ) : null}
      </div>

      <Card size="sm" className="min-w-0">
        <CardHeader>
          <CardTitle>{tf("detailsCard")}</CardTitle>
        </CardHeader>
        <CardContent className="min-w-0 space-y-3">
          {/* Mirrors the form's head card — left column: invoice date,
              invoice number, Currency + Rate inline pair, transaction type,
              cash reference; right column: supplier block, Payment Term +
              VAT pair, then audit info. */}
          <div className="grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2">
            <div className="space-y-3">
              <MetaRow
                label={tf("invoiceDate")}
                value={formatDate(invoice.invoiceDate)}
              />
              <MetaRow
                label={tf("invoiceNumber")}
                value={<span className="font-mono">{invoice.invoiceNumber}</span>}
              />
              {/* One row, but the Currency label keeps the same w-36 label
                  column and gap-2 as every MetaRow above, so its value starts
                  on the exact same edge; the currency and rate values then
                  share the remaining space equally. */}
              <div className="flex items-center gap-2">
                <Label className="w-36 shrink-0 text-left text-muted-foreground after:ml-1 after:content-[':']">
                  {tf("currency")}
                </Label>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="min-w-24 flex-1 text-sm">
                    {invoice.currency}
                  </span>
                  <Label className="shrink-0 text-left text-muted-foreground after:ml-1 after:content-[':']">
                    {tf("exchangeRate")}
                  </Label>
                  <span className="min-w-24 flex-1 text-sm">
                    {invoice.exchangeRate ?? "—"}
                  </span>
                </div>
              </div>
              <MetaRow
                label={tf("transactionType")}
                value={txTypeText || "—"}
              />
              <MetaRow
                label={tf("cashReference")}
                value={invoice.cashReference || "—"}
              />
            </div>

            <div className="space-y-3">
              <MetaRow label={tf("supplierName")} value={invoice.supplierName} />
              <MetaRow
                label={tf("supplierPhone")}
                value={invoice.supplierPhone || "—"}
              />
              <MetaRow
                label={tf("supplierAddress")}
                value={invoice.supplierAddress || "—"}
              />
              {/* Same inline-pair shape as Currency + Rate in the left
                  column. */}
              <div className="flex items-center gap-2">
                <Label className="w-36 shrink-0 text-left text-muted-foreground after:ml-1 after:content-[':']">
                  {tf("paymentTerm")}
                </Label>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="min-w-24 flex-1 text-sm">
                    {paymentTermText || "—"}
                  </span>
                  <Label className="shrink-0 text-left text-muted-foreground after:ml-1 after:content-[':']">
                    {tf("vatPercent")}
                  </Label>
                  <span className="min-w-24 flex-1 text-sm">
                    {invoice.vatPercent != null
                      ? `${invoice.vatPercent}%`
                      : "—"}
                  </span>
                </div>
              </div>
              <MetaRow
                label={tf("paymentType")}
                value={paymentTypeLabel(tf, invoice.paymentType) || "—"}
              />
              <MetaRow label={tc("createdBy")} value={invoice.createdBy ?? "—"} />
              <MetaRow label={tc("date")} value={formatDateTime(invoice.updatedAt)} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card size="sm" className="min-w-0">
        <CardHeader>
          <CardTitle>{tf("lines")}</CardTitle>
        </CardHeader>
        <CardContent className="min-w-0">
          <LineItemsTable
            columns={[
              // Pro branch: PR ref / PO ref / item code for lines linked to
              // ePurchase documents — blank on manual lines.
              ...(sourcedLines
                ? [
                    {
                      key: "prRef",
                      label: tf("prRef"),
                      width: "w-56",
                      cell: (line: InvoiceLineResource) => (
                        <div className="flex h-8 min-w-0 items-center">
                          {line.prRef ? (
                            <span
                              className="block truncate font-mono text-[11px] text-muted-foreground"
                              title={line.prRef}
                            >
                              {line.prRef}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              —
                            </span>
                          )}
                        </div>
                      ),
                    },
                    {
                      key: "poRef",
                      label: tf("poRef"),
                      width: "w-48",
                      cell: (line: InvoiceLineResource) => (
                        <div className="flex h-8 min-w-0 items-center">
                          {line.poRef ? (
                            <span
                              className="block truncate font-mono text-[11px] text-muted-foreground"
                              title={line.poRef}
                            >
                              {line.poRef}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              —
                            </span>
                          )}
                        </div>
                      ),
                    },
                    {
                      key: "itemCode",
                      label: tf("itemCode"),
                      width: "w-40",
                      cell: (line: InvoiceLineResource) => (
                        <div className="flex h-8 min-w-0 items-center">
                          {line.itemCode ? (
                            <span
                              className="block truncate font-mono text-[11px] text-muted-foreground"
                              title={line.itemCode}
                            >
                              {line.itemCode}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              —
                            </span>
                          )}
                        </div>
                      ),
                    },
                  ]
                : []),
              {
                key: "description",
                label: tf("description"),
                cell: (line) => (
                  <span className="block truncate" title={line.description}>
                    {line.description}
                  </span>
                ),
              },
              {
                key: "campus",
                label: tf("campus"),
                width: "w-28",
                cell: (line) => (
                  <span className="flex h-8 items-center text-xs">
                    {line.campus || "—"}
                  </span>
                ),
              },
              {
                key: "division",
                label: tf("division"),
                width: "w-28",
                cell: (line) => (
                  <span className="flex h-8 items-center text-xs">
                    {line.division || "—"}
                  </span>
                ),
              },
              {
                key: "department",
                label: tf("department"),
                width: "w-32",
                cell: (line) => (
                  <span className="flex h-8 items-center text-xs">
                    {line.department || "—"}
                  </span>
                ),
              },
              {
                key: "location",
                label: tf("location"),
                width: "w-32",
                cell: (line) => (
                  <span
                    className="flex h-8 items-center truncate text-xs"
                    title={line.location ?? undefined}
                  >
                    {line.location || "—"}
                  </span>
                ),
              },
              {
                key: "purpose",
                label: tf("purpose"),
                width: "w-56",
                cell: (line) => (
                  <span
                    className="flex min-h-8 items-center py-1 text-xs whitespace-pre-wrap break-words"
                    title={line.purpose ?? undefined}
                  >
                    {line.purpose || "—"}
                  </span>
                ),
              },
              {
                key: "uom",
                label: tf("uom"),
                width: "w-24",
                cell: (line) => (
                  <span className="flex h-8 items-center text-xs">
                    {line.uom || "—"}
                  </span>
                ),
              },
              {
                key: "qty",
                label: tf("qty"),
                width: "w-24",
                align: "right",
                cell: (line) => (
                  <span className="flex h-8 items-center justify-end text-xs tabular-nums">
                    {formatQty(line.qty)}
                  </span>
                ),
              },
              {
                key: "unitPrice",
                label: tf("unitPrice"),
                width: "w-32",
                align: "right",
                cell: (line) => (
                  <span className="flex h-8 items-center justify-end text-xs tabular-nums">
                    {formatMoney(Number(line.unitPrice), invoice.currency)}
                  </span>
                ),
              },
              {
                key: "discount",
                label: tf("discountAmount"),
                width: "w-28",
                align: "right",
                cell: (line) => (
                  <span className="flex h-8 items-center justify-end text-xs tabular-nums">
                    {formatMoney(Number(line.discount ?? 0), invoice.currency)}
                  </span>
                ),
              },
              {
                key: "lineTotal",
                label: tf("lineTotal"),
                width: "w-28",
                align: "right",
                cell: (line) => (
                  <span className="flex h-8 items-center justify-end text-xs tabular-nums">
                    {formatMoney(Number(line.lineTotal ?? 0), invoice.currency)}
                  </span>
                ),
              },
              // USD equivalent only for KHR documents — on a USD invoice it
              // would just repeat the line total.
              ...(invoice.currency === "KHR"
                ? [
                    {
                      key: "grandTotalUsd",
                      label: tf("grandTotalUsd"),
                      width: "w-28",
                      align: "right" as const,
                      cell: (line: InvoiceLineResource) => (
                        <span className="flex h-8 items-center justify-end text-xs tabular-nums">
                          {formatMoney(Number(line.grandTotalUsd ?? 0), "USD")}
                        </span>
                      ),
                    },
                  ]
                : []),
            ]}
            rows={invoice.lines ?? []}
            rowKey={(_, index) => String(index)}
            summary={[
              {
                key: "subtotal",
                label: tf("subtotal"),
                value: formatMoney(subtotal, invoice.currency),
              },
              {
                key: "discount",
                label: tf("discountAmount"),
                value: formatMoney(displayDiscount, invoice.currency),
              },
              {
                key: "vat",
                label:
                  invoice.vatPercent == null
                    ? tf("vatAmount")
                    : `${tf("vatAmount")} (${invoice.vatPercent}%)`,
                value: formatMoney(
                  Number(invoice.vatAmount ?? 0),
                  invoice.currency
                ),
              },
              {
                key: "total",
                label: tf("total"),
                value: formatMoney(Number(invoice.total ?? 0), invoice.currency),
                strong: true,
              },
              ...(invoice.currency === "KHR"
                ? [
                    {
                      key: "grandTotalUsd",
                      label: tf("grandTotalUsd"),
                      value: formatMoney(
                        Number(invoice.grandTotalUsd ?? 0),
                        "USD"
                      ),
                      strong: true,
                    },
                  ]
                : []),
            ]}
          />

          <div className="mt-3">
            <MetaRow label={tf("notes")} value={invoice.notes || "—"} />
          </div>
        </CardContent>
      </Card>

      <Card size="sm" className="min-w-0">
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>{tp("title")}</CardTitle>
            {canManage && isOwner && status === "recorded" ? (
              <Button size="sm" onClick={() => setPaymentDialogOpen(true)}>
                <Plus className="mr-1 size-4" />
                {tp("addPayment")}
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div className="flex items-center gap-2">
              <Label className="text-left text-muted-foreground after:ml-1 after:content-[':']">
                {tp("paid")}
              </Label>
              <span className="text-sm font-medium tabular-nums">
                {formatMoney(Number(invoice.paidAmountUsd ?? 0), "USD")}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Label className="text-left text-muted-foreground after:ml-1 after:content-[':']">
                {tp("balanceDue")}
              </Label>
              <span className="text-sm font-medium tabular-nums">
                {formatMoney(Number(invoice.balanceDueUsd ?? 0), "USD")}
              </span>
            </div>
            {invoice.depositDue != null ? (
              <div className="flex items-center gap-2">
                <Label className="text-left text-muted-foreground after:ml-1 after:content-[':']">
                  {tp("depositDue")}
                </Label>
                <span className="text-sm font-medium tabular-nums">
                  {formatMoney(Number(invoice.depositDue), invoice.currency)}
                  {invoice.depositType === "percent" &&
                  invoice.depositValue != null
                    ? ` (${invoice.depositValue}%)`
                    : ""}
                </span>
              </div>
            ) : null}
            <InvoicePaymentBadge status={invoice.paymentStatus} />
          </div>

          {(invoice.payments ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{tp("empty")}</p>
          ) : (
            <div className="min-w-0 overflow-x-auto">
              <table className="w-full min-w-0 text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">{tp("paidDate")}</th>
                    <th className="py-2 pr-3 font-medium">{tp("amount")}</th>
                    <th className="py-2 pr-3 font-medium">{tp("method")}</th>
                    <th className="py-2 pr-3 font-medium">{tp("reference")}</th>
                    <th className="py-2 pr-3 font-medium">{tp("notes")}</th>
                    <th className="py-2 pr-3 font-medium">{tc("createdBy")}</th>
                    <th className="py-2 text-right font-medium">
                      <span className="sr-only">{tp("void")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(invoice.payments ?? []).map((payment) => (
                    <tr key={payment.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 text-muted-foreground">
                        {formatDate(payment.paidAt)}
                      </td>
                      <td className="py-2 pr-3 tabular-nums">
                        {formatMoney(Number(payment.amount), payment.currency)}
                        {/* KHR payments show the USD equivalent people
                            actually compare — muted underneath. */}
                        {payment.currency === "KHR" ? (
                          <span className="block text-xs text-muted-foreground">
                            {formatMoney(Number(payment.amountUsd), "USD")}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2 pr-3 text-muted-foreground">
                        {payment.method || "—"}
                      </td>
                      <td className="py-2 pr-3 font-mono text-xs text-muted-foreground">
                        {payment.reference || "—"}
                      </td>
                      <td className="py-2 pr-3 text-muted-foreground">
                        {payment.notes || "—"}
                      </td>
                      <td className="py-2 pr-3 text-muted-foreground">
                        {payment.createdBy ?? "—"}
                      </td>
                      <td className="py-2 text-right">
                        {/* The system full-payment row is voided by switching
                            the payment type, not here (API rule). */}
                        {canManage && isOwner && !payment.isAuto ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive"
                            onClick={() => setVoidTarget(payment)}
                          >
                            {tp("void")}
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <PaymentDialog
        open={paymentDialogOpen}
        onOpenChange={setPaymentDialogOpen}
        branch={branch}
        invoiceId={invoice.id}
        currency={invoice.currency}
        transactionType={
          invoice.transactionType as StoreInvoicePaymentRequest["transaction_type"]
        }
        cashRequestId={invoice.cashRequestId}
      />

      <Dialog
        open={!!voidTarget}
        onOpenChange={(open) => !open && setVoidTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tp("void")}</DialogTitle>
            <DialogDescription>{tp("voidDescription")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setVoidTarget(null)}
              disabled={voidMutation.isPending}
            >
              {tp("cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() =>
                voidTarget && voidMutation.mutate(voidTarget.id)
              }
              disabled={voidMutation.isPending}
            >
              {voidMutation.isPending ? tp("saving") : tp("confirmVoid")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
