"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ArrowLeft, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RequiredMark } from "@/components/required-mark";
import { LineItemsTable } from "@/components/line-items-table";
import { DatePicker } from "@/components/ui/date-picker";
import { unwrap, withAuth } from "@/lib/api-client";
import { formatDate, formatMoney, formatQty } from "@/lib/utils";
import {
  paymentsCashClearancesShow,
  paymentsCashClearancesUpdate,
} from "@/lib/api/cash-clearance/cash-clearance";
import type { UpdateCashClearanceRequest } from "@/lib/api/model/updateCashClearanceRequest";
import type { CashClearanceResource } from "@/lib/api/model/cashClearanceResource";
import type { CashClearanceLineResource } from "@/lib/api/model/cashClearanceLineResource";
import { useMe } from "@/hooks/use-me";
import { useApprovalSubmit } from "@/features/approvals/use-approval-submit";
import { SubmitApprovalPanel } from "@/features/approvals/components/submit-approval-panel";
import { CashClearanceFormSkeleton } from "./components/cash-clearance-form-skeleton";

const CASH_CLEARANCE_SUBJECT = "cash_clearance";

type CashClearanceFormValue = {
  clearanceDate: Date | undefined;
  exchangeRate: string;
  lines: CashClearanceLineResource[];
};

const EMPTY_FORM: CashClearanceFormValue = {
  clearanceDate: undefined,
  exchangeRate: "",
  lines: [],
};

const fieldLabelClass =
  "w-36 shrink-0 text-left after:ml-1 after:content-[':']";

function toDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split("T")[0].split("-").map(Number);
  if (!year || !month || !day) return undefined;
  return new Date(year, month - 1, day);
}

function toDateInput(date: Date | undefined): string | null {
  if (!date) return null;
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toForm(resource?: CashClearanceResource | null): CashClearanceFormValue {
  if (!resource) return { ...EMPTY_FORM };

  return {
    clearanceDate: toDate(resource.clearanceDate),
    exchangeRate: resource.exchangeRate ? String(resource.exchangeRate) : "",
    lines: resource.lines ?? [],
  };
}

function lineAmountOf(line: CashClearanceLineResource): number {
  return Number(line.amountUsd ?? 0);
}

interface CashClearanceFormProps {
  clearanceId: string;
  onBack: () => void;
}

export function CashClearanceForm({
  clearanceId,
  onBack,
}: CashClearanceFormProps) {
  const t = useTranslations("payments.form");
  const tc = useTranslations("payments.columns");
  const tn = useTranslations("payments.cashClearances");
  const meQuery = useMe();
  const [form, setForm] = useState<CashClearanceFormValue>(() => toForm(null));
  const [hydratedId, setHydratedId] = useState<string | null>(null);

  const showQuery = useQuery({
    queryKey: ["cash-clearances", "detail", clearanceId],
    queryFn: async (): Promise<CashClearanceResource> =>
      unwrap(await paymentsCashClearancesShow(clearanceId, withAuth())),
  });

  const patch = (changes: Partial<CashClearanceFormValue>) =>
    setForm((current) => ({ ...current, ...changes }));

  const total = form.lines.reduce(
    (sum, line) => sum + lineAmountOf(line),
    0
  );
  const requestAmount = Number(showQuery.data?.requestAmountUsd ?? 0);

  const permissions = (meQuery.data?.permissions ?? []) as string[];
  const canManage = permissions.includes("payments.manage");
  const status = showQuery.data?.status ?? null;
  const isOwner =
    showQuery.data != null &&
    meQuery.data != null &&
    Number(showQuery.data.createdById) === meQuery.data.id;
  const locked =
    !canManage ||
    !["draft", "returned"].includes(status ?? "") ||
    !isOwner;

  const canSave = Boolean(form.clearanceDate);

  const save = async (): Promise<string> => {
    const payload: UpdateCashClearanceRequest = {
      clearance_date: toDateInput(form.clearanceDate) ?? "",
      exchange_rate: form.exchangeRate.trim()
        ? Number.parseFloat(form.exchangeRate)
        : null,
    };

    unwrap(
      await paymentsCashClearancesUpdate(clearanceId, payload, withAuth())
    );
    return clearanceId;
  };

  const approval = useApprovalSubmit({
    subjectType: CASH_CLEARANCE_SUBJECT,
    isEdit: true,
    documentId: clearanceId,
    invalidateKey: ["cash-clearances"],
    createEditPath: (id) => `/payments/cash-clearances/${id}/edit`,
    createdMessage: tn("created"),
    updatedMessage: tn("updated"),
    canSave,
    save,
    snapshot: JSON.stringify(form),
    amount: hydratedId === null ? null : total,
  });

  if (showQuery.data && hydratedId !== showQuery.data.id) {
    const next = toForm(showQuery.data);
    setHydratedId(showQuery.data.id);
    setForm(next);
    approval.markClean(JSON.stringify(next));
  }

  if (showQuery.isPending) {
    return <CashClearanceFormSkeleton />;
  }

  if (showQuery.isError) {
    return (
      <div className="mt-1 min-w-0 space-y-4">
        <Button variant="outline" onClick={onBack}>
          {t("back")}
        </Button>
        <p className="text-sm text-destructive">{tn("loadFailed")}</p>
      </div>
    );
  }

  return (
    <div className="mt-1 min-w-0 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={onBack}
            aria-label={t("back")}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              {tn("editTitle")}
            </h1>
            <p className="text-sm text-muted-foreground">
              {tn("editDescription")}
            </p>
          </div>
        </div>
        <span className="font-mono text-sm text-muted-foreground">
          {showQuery.data?.code}
        </span>
      </div>

      <fieldset disabled={locked} className="min-w-0 border-0 p-0">
        <Card size="sm" className="min-w-0">
          <CardHeader>
            <CardTitle>{tc("clearanceDate")}</CardTitle>
          </CardHeader>
          <CardContent className="min-w-0 space-y-3">
            <div className="grid grid-cols-1 gap-x-16 gap-y-3 lg:grid-cols-2">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Label className={fieldLabelClass}>{t("cashRequest")}</Label>
                  <span className="flex-1 font-mono text-sm">
                    {showQuery.data?.cashRequestCode ?? "—"}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <Label className={fieldLabelClass}>
                    {t("clearanceDate")} <RequiredMark />
                  </Label>
                  <DatePicker
                    value={form.clearanceDate}
                    onChange={(date) => patch({ clearanceDate: date })}
                    placeholder={t("clearanceDate")}
                    className="flex-1"
                  />
                </div>
              </div>

              <div className="space-y-3 lg:-ml-8 lg:border-l lg:border-border lg:pl-8">
                <div className="flex items-center gap-2">
                  <Label htmlFor="cc-rate" className={fieldLabelClass}>
                    {t("exchangeRate")}
                  </Label>
                  <Input
                    id="cc-rate"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={form.exchangeRate}
                    onChange={(e) => patch({ exchangeRate: e.target.value })}
                    placeholder="0"
                    className="flex-1 text-right"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Label className={fieldLabelClass}>
                    {tc("requestAmount")}
                  </Label>
                  <span className="flex-1 text-sm tabular-nums text-muted-foreground">
                    {formatMoney(requestAmount, "USD")}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card size="sm" className="mt-4 min-w-0">
          <CardHeader>
            <CardTitle>{t("lines")}</CardTitle>
          </CardHeader>
          <CardContent className="min-w-0">
            <LineItemsTable
              columns={[
                {
                  key: "purchaser",
                  label: t("purchaser"),
                  width: "w-45",
                  align: "center",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-center text-xs whitespace-nowrap">
                      {line.purchaser || "—"}
                    </span>
                  ),
                },
                {
                  key: "invoiceDate",
                  label: t("invoiceDate"),
                  width: "w-24",
                  align: "center",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-center text-xs whitespace-nowrap">
                      {formatDate(line.invoiceDate)}
                    </span>
                  ),
                },
                {
                  key: "invoiceNumber",
                  label: t("invoiceNumber"),
                  width: "w-32",
                  align: "center",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-center text-xs whitespace-nowrap">
                      {line.invoiceNumber || "—"}
                    </span>
                  ),
                },
                {
                  key: "prRef",
                  label: t("prRef"),
                  width: "w-45",
                  align: "center",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-center text-xs whitespace-nowrap">
                      {line.prRef || "—"}
                    </span>
                  ),
                },
                {
                  key: "poRef",
                  label: t("poRef"),
                  width: "w-45",
                  align: "center",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-center text-xs whitespace-nowrap">
                      {line.poRef || "—"}
                    </span>
                  ),
                },
                {
                  key: "itemCode",
                  label: t("itemCode"),
                  width: "w-32",
                  align: "center",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-center text-xs whitespace-nowrap">
                      {line.itemCode || "—"}
                    </span>
                  ),
                },
                {
                  key: "description",
                  label: t("description"),
                  align: "center",
                  minWidth: 320,
                  cell: (line) => (
                    <span className="flex min-h-6 items-center py-0.5 text-xs whitespace-pre-wrap break-words">
                      {line.description}
                    </span>
                  ),
                },
                {
                  key: "vendor",
                  label: t("vendor"),
                  width: "w-48",
                  align: "center",
                  cell: (line) => (
                    <span className="flex min-h-6 items-center py-0.5 text-xs whitespace-pre-wrap break-words">
                      {line.vendor}
                    </span>
                  ),
                },
                {
                  key: "campus",
                  label: t("campus"),
                  width: "w-20",
                  align: "center",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-center text-xs">
                      {line.campus || "—"}
                    </span>
                  ),
                },
                {
                  key: "division",
                  label: t("division"),
                  width: "w-20",
                  align: "center",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-center text-xs">
                      {line.division || "—"}
                    </span>
                  ),
                },
                {
                  key: "department",
                  label: t("department"),
                  width: "w-25",
                  align: "center",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-center text-xs">
                      {line.department || "—"}
                    </span>
                  ),
                },
                {
                  key: "qty",
                  label: t("qty"),
                  width: "w-20",
                  align: "center",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-center text-xs tabular-nums">
                      {formatQty(line.qty)}
                    </span>
                  ),
                },
                {
                  key: "uom",
                  label: t("uom"),
                  width: "w-24",
                  align: "center",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-center text-xs">
                      {line.uom || "—"}
                    </span>
                  ),
                },
                {
                  key: "unitPriceUsd",
                  label: t("unitPrice"),
                  width: "w-28",
                  align: "right",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-end text-xs tabular-nums">
                      {formatMoney(Number(line.unitPriceUsd), "USD")}
                    </span>
                  ),
                },
                {
                  key: "discountUsd",
                  label: t("discount"),
                  width: "w-28",
                  align: "right",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-end text-xs tabular-nums">
                      {formatMoney(Number(line.discountUsd), "USD")}
                    </span>
                  ),
                },
                {
                  key: "vatUsd",
                  label: t("vat"),
                  width: "w-28",
                  align: "right",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-end text-xs tabular-nums">
                      {formatMoney(Number(line.vatUsd), "USD")}
                    </span>
                  ),
                },
                {
                  key: "amountUsd",
                  label: t("amountUsd"),
                  width: "w-28",
                  align: "right",
                  cell: (line) => (
                    <span className="flex h-6 items-center justify-end text-xs tabular-nums">
                      {formatMoney(Number(line.amountUsd), "USD")}
                    </span>
                  ),
                },
              ]}
              rows={form.lines}
              rowKey={(line, index) => line.id || String(index)}
              showIndex
              summary={[
                {
                  key: "total",
                  label: t("totalUsd"),
                  value: formatMoney(total, "USD"),
                  strong: true,
                },
                {
                  key: "requestAmount",
                  label: tc("requestAmount"),
                  value: formatMoney(requestAmount, "USD"),
                },
                {
                  key: "balance",
                  label: tc("balance"),
                  value: formatMoney(requestAmount - total, "USD"),
                },
              ]}
            />
          </CardContent>
        </Card>
      </fieldset>

      {locked ? null : (
        <SubmitApprovalPanel
          subjectType={CASH_CLEARANCE_SUBJECT}
          subjectId={clearanceId}
          amount={approval.draftAmount}
          dirty={approval.isDirty}
          disabled={approval.saving || !canSave}
          prepareDocument={approval.prepareDocument}
          onAssigneesChange={approval.onAssigneesChange}
          actions={
            <Button
              onClick={approval.handleSave}
              disabled={approval.saving || !canSave}
            >
              <Save />
              <span>{approval.saving ? t("saving") : t("save")}</span>
            </Button>
          }
        />
      )}
    </div>
  );
}
