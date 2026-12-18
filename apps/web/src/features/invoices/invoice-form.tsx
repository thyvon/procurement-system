"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Link2, Plus, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RequiredMark } from "@/components/required-mark";
import {
  LineItemsTable,
  cellInputClass,
  cellInputRightClass,
  summaryInputClass,
} from "@/components/line-items-table";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { unwrap, unwrapWithMeta, withAuth } from "@/lib/api-client";
import { cn, formatMoney } from "@/lib/utils";
import { paymentsAdvanceRequestsIndex } from "@/lib/api/advance-request/advance-request";
import { paymentsPettyCashRequestsIndex } from "@/lib/api/petty-cash-request/petty-cash-request";
import { organizationCampusesIndex } from "@/lib/api/campus/campus";
import { organizationDivisionsIndex } from "@/lib/api/division/division";
import { organizationDepartmentsIndex } from "@/lib/api/department/department";
import type { StoreInvoiceRequest } from "@/lib/api/model/storeInvoiceRequest";
import type { InvoiceResource } from "@/lib/api/model/invoiceResource";
import type { CashRequestResource } from "@/lib/api/model/cashRequestResource";
import { useMe } from "@/hooks/use-me";
import { InvoiceFormSkeleton } from "./components/invoice-form-skeleton";
import {
  SourceItemPicker,
  type PickedSourceLine,
} from "./components/source-item-picker";
import { SourceDocCell, SourceItemCell } from "./components/source-cells";
import {
  SupplierPicker,
  type SupplierRow,
} from "@/features/purchase-orders/components/supplier-picker";
import { INVOICE_BRANCHES, type InvoiceBranch } from "./invoice-branches";
import {
  depositTypeOptions,
  paymentTermOptions,
  resolveLineDiscounts,
  sumLineDiscounts,
  txTypeOptions,
} from "./invoice-helpers";

type LineForm = {
  description: string;
  uom: string;
  campus: string;
  division: string;
  department: string;
  location: string;
  purpose: string;
  qty: string;
  unitPrice: string;
  discount: string;
  /** ePurchase source snapshot — null on manual (and all direct-branch) lines. */
            sourceType: "pr" | "po" | null;
            sourceHeaderId: number | null;
            sourceLineId: number | null;
            prRef: string | null;
            poRef: string | null;
            itemCode: string | null;
};

type TransactionType = "petty_cash" | "advance" | "credit";
type PaymentTerm = "non_credit" | "credit_1w" | "credit_2w" | "credit_1m";
type PaymentType = "full_payment" | "deposit";
type DepositType = "value" | "percent";

type InvoiceFormValue = {
  invoiceNumber: string;
  supplierName: string;
  supplierCode: string;
  supplierPhone: string;
  supplierAddress: string;
  transactionType: TransactionType | "";
  cashRequestId: string;
  paymentTerm: PaymentTerm | "";
  paymentType: PaymentType;
  /** How the deposit is entered — fixed value or percent of the total. */
  depositType: DepositType;
  /** Raw entry as typed; empty means "no deposit yet". */
  depositValue: string;
  invoiceDate: Date | undefined;
  dueDate: Date | undefined;
  currency: "USD" | "KHR";
  exchangeRate: string;
  /** Hydrated legacy amount — only used while vatPercent is empty. */
  vatAmount: string;
  vatPercent: string;
  discountAmount: string;
  notes: string;
  lines: LineForm[];
};

const EMPTY_LINE: LineForm = {
  description: "",
  uom: "",
  campus: "",
  division: "",
  department: "",
  location: "",
  purpose: "",
  qty: "",
  unitPrice: "",
  discount: "",
  sourceType: null,
  sourceHeaderId: null,
  sourceLineId: null,
  prRef: null,
  poRef: null,
  itemCode: null,
};

const EMPTY_FORM: InvoiceFormValue = {
  invoiceNumber: "",
  supplierName: "",
  supplierCode: "",
  supplierPhone: "",
  supplierAddress: "",
  transactionType: "",
  cashRequestId: "",
  paymentTerm: "",
  paymentType: "full_payment",
  depositType: "value",
  depositValue: "",
  invoiceDate: undefined,
  dueDate: undefined,
  currency: "USD",
  exchangeRate: "",
  vatAmount: "",
  vatPercent: "",
  discountAmount: "",
  notes: "",
  lines: [{ ...EMPTY_LINE }],
};

// w-36 (not w-32) so the longest label — "Transaction type" plus its
// required mark and colon — stays on one line; matches the detail page's
// MetaRow label column.
const fieldLabelClass =
  "w-36 shrink-0 text-left after:ml-1 after:content-[':']";

/** Combobox for the campus/division/department line cells. */
function LineCombobox({
  value,
  options,
  placeholder,
  ariaLabel,
  disabled = false,
  onValueChange,
}: {
  value: string;
  options: { value: string; label: string }[];
  placeholder: string;
  ariaLabel: string;
  disabled?: boolean;
  onValueChange: (value: string | null) => void;
}) {
  return (
    <Combobox items={options} value={value || null} onValueChange={onValueChange}>
      <ComboboxInput
        placeholder={placeholder}
        aria-label={ariaLabel}
        disabled={disabled}
        // cellInputClass lands on the InputGroup wrapper; the inner input
        // keeps text-xs unless forced down. The chevron trigger stays
        // visible so users can tell these cells are pickers, not free text.
        className={cn(
          cellInputClass,
          "[&_input]:text-xs [&_input]:placeholder:text-xs"
        )}
      />
      <ComboboxContent>
        <ComboboxEmpty>{placeholder}</ComboboxEmpty>
        <ComboboxList>
          {(option) => (
            <ComboboxItem key={option.value} value={option.value}>
              {option.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

function toNumber(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toDateInput(date: Date | undefined): string | null {
  if (!date) return null;
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return undefined;
  return new Date(year, month - 1, day);
}

// Net of the per-line discount — mirrors the API's line_total.
function lineTotalOf(line: LineForm): number {
  return (
    toNumber(line.qty) * toNumber(line.unitPrice) - toNumber(line.discount)
  );
}

function hasLineError(line: LineForm): boolean {
  const gross = toNumber(line.qty) * toNumber(line.unitPrice);
  const discount = toNumber(line.discount);

  // Every cell except discount is required by the API — an empty number
  // input reads as 0, so the raw strings must be checked for money too.
  return (
    !line.description.trim() ||
    !line.uom.trim() ||
    !line.campus.trim() ||
    !line.division.trim() ||
    !line.department.trim() ||
    !line.location.trim() ||
    !line.purpose.trim() ||
    toNumber(line.qty) <= 0 ||
    !line.unitPrice.trim() ||
    toNumber(line.unitPrice) < 0 ||
    discount < 0 ||
    discount > gross
  );
}

/** True while a row still holds no officer-entered content (source snapshot aside). */
function isPristineLine(line: LineForm): boolean {
  return (
    !line.description.trim() &&
    !line.uom.trim() &&
    !line.campus.trim() &&
    !line.division.trim() &&
    !line.department.trim() &&
    !line.location.trim() &&
    !line.purpose.trim() &&
    !line.qty.trim() &&
    !line.unitPrice.trim()
  );
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Draft preview mirror of the server-side USD conversion
 * (App\Support\Currency::toUsd) — the API recomputes the authoritative
 * grand_total_usd on save.
 */
function toUsdDraft(
  amount: number,
  currency: string,
  exchangeRate: string
): number {
  if (currency !== "KHR") return amount;
  const rate = Number.parseFloat(exchangeRate);
  if (!Number.isFinite(rate) || rate <= 0) return amount;
  return round(amount / rate, 2);
}

function toForm(resource?: InvoiceResource | null): InvoiceFormValue {
  if (!resource) return { ...EMPTY_FORM, lines: [{ ...EMPTY_LINE }] };
  const lines = resource.lines ?? [];
  return {
    invoiceNumber: resource.invoiceNumber,
    supplierName: resource.supplierName,
    supplierCode: resource.supplierCode ?? "",
    supplierPhone: resource.supplierPhone ?? "",
    supplierAddress: resource.supplierAddress ?? "",
    transactionType: (resource.transactionType as TransactionType | null) ?? "",
    cashRequestId: resource.cashRequestId ?? "",
    paymentTerm: (resource.paymentTerm as PaymentTerm | null) ?? "",
    paymentType:
      resource.paymentType === "deposit" ? "deposit" : "full_payment",
    depositType: resource.depositType === "percent" ? "percent" : "value",
    depositValue:
      resource.depositValue != null ? String(resource.depositValue) : "",
    invoiceDate: toDate(resource.invoiceDate),
    dueDate: toDate(resource.dueDate),
    currency: resource.currency === "KHR" ? "KHR" : "USD",
    exchangeRate: resource.exchangeRate ? String(resource.exchangeRate) : "",
    vatAmount: resource.vatAmount ? String(resource.vatAmount) : "",
    vatPercent: resource.vatPercent != null ? String(resource.vatPercent) : "",
    discountAmount: resource.discountAmount
      ? String(resource.discountAmount)
      : "",
    notes: resource.notes ?? "",
    lines:
      lines.length > 0
        ? lines.map((line) => ({
            description: line.description,
            uom: line.uom ?? "",
            campus: line.campus ?? "",
            division: line.division ?? "",
            department: line.department ?? "",
            location: line.location ?? "",
            purpose: line.purpose ?? "",
            qty: String(line.qty),
            unitPrice: String(line.unitPrice),
            discount: String(line.discount ?? ""),
            sourceType:
              line.sourceType === "pr" || line.sourceType === "po"
                ? line.sourceType
                : null,
            sourceHeaderId: line.sourceHeaderId ?? null,
            sourceLineId: line.sourceLineId ?? null,
            prRef: line.prRef ?? null,
            poRef: line.poRef ?? null,
            itemCode: line.itemCode ?? null,
          }))
        : [{ ...EMPTY_LINE }],
  };
}

interface InvoiceFormProps {
  branch: InvoiceBranch;
  invoiceId?: string;
  onBack: () => void;
}

export function InvoiceForm({ branch, invoiceId, onBack }: InvoiceFormProps) {
  const t = useTranslations("invoices.form");
  const txTypeSelectOptions = txTypeOptions(t);
  const paymentTermSelectOptions = paymentTermOptions(t);
  const depositTypeSelectOptions = depositTypeOptions(t);
  const isEdit = Boolean(invoiceId);
  const { type, client, sourcedLines, supplierPicker, managePermission } =
    INVOICE_BRANCHES[branch];
  const qc = useQueryClient();
  const router = useRouter();
  const meQuery = useMe();
  const [form, setForm] = useState<InvoiceFormValue>(() => toForm(null));
  const [hydratedId, setHydratedId] = useState<string | null>(null);
  const [pickerSource, setPickerSource] = useState<"pr" | "po" | null>(null);

  const showQuery = useQuery({
    queryKey: ["invoices", "detail", invoiceId],
    queryFn: async (): Promise<InvoiceResource> =>
      unwrap(await client.show(invoiceId!, withAuth())),
    enabled: isEdit,
  });

  const campusesQuery = useQuery({
    queryKey: ["campuses"],
    queryFn: async () =>
      unwrap<{ id: string; name: string; isActive: boolean }[]>(
        await organizationCampusesIndex(undefined, withAuth())
      ),
    staleTime: 5 * 60 * 1000,
  });
  const divisionsQuery = useQuery({
    queryKey: ["divisions"],
    queryFn: async () =>
      unwrap<{ id: string; name: string; isActive: boolean }[]>(
        await organizationDivisionsIndex(undefined, withAuth())
      ),
    staleTime: 5 * 60 * 1000,
  });
  const departmentsQuery = useQuery({
    queryKey: ["departments"],
    queryFn: async () =>
      unwrap<{ id: string; name: string; isActive: boolean; divisionIds?: string[] }[]>(
        await organizationDepartmentsIndex(undefined, withAuth())
      ),
    staleTime: 5 * 60 * 1000,
  });

  // Approved cash requests power the cash-reference picker: only fetched
  // once a cash-settled transaction type is chosen (credit needs none).
  // Each branch URI owns its type — petty-cash-requests → PC, advance-requests
  // → AD — and shares its key/shape with the forms that own those documents.
  const pettyCashRequestsQuery = useQuery({
    queryKey: ["petty-cash-requests", "approved"],
    queryFn: async () =>
      unwrapWithMeta<
        CashRequestResource[],
        { page: number; perPage: number; total: number }
      >(
        await paymentsPettyCashRequestsIndex(
          { status: "approved", per_page: 100 },
          withAuth()
        )
      ),
    enabled: form.transactionType === "petty_cash",
    staleTime: 5 * 60 * 1000,
  });
  const advanceRequestsQuery = useQuery({
    queryKey: ["advance-requests", "approved"],
    queryFn: async () =>
      unwrapWithMeta<
        CashRequestResource[],
        { page: number; perPage: number; total: number }
      >(
        await paymentsAdvanceRequestsIndex(
          { status: "approved", per_page: 100 },
          withAuth()
        )
      ),
    enabled: form.transactionType === "advance",
    staleTime: 5 * 60 * 1000,
  });

  const campusOptions = (campusesQuery.data ?? [])
    .filter((c) => c.isActive)
    .map((c) => ({ value: c.name, label: c.name }));
  const divisionOptions = (divisionsQuery.data ?? [])
    .filter((d) => d.isActive)
    .map((d) => ({ value: d.name, label: d.name }));
  // Narrowed to the chosen transaction type: a petty-cash invoice draws
  // on petty-cash requests, an advance invoice on advance requests. The
  // option value is the request id — the API resolves the reference code.
  // `remainingUsd` shows what is left of the request's approved amount.
  const cashReferenceOptions: {
    value: string;
    label: string;
    remainingUsd: number | null;
    requester: string | null;
  }[] = (
    form.transactionType === "advance"
      ? advanceRequestsQuery.data?.data ?? []
      : pettyCashRequestsQuery.data?.data ?? []
  ).map((r) => ({
    value: r.id,
    label: r.code,
    remainingUsd: Number(r.remainingAmountUsd ?? 0),
    requester: r.createdBy ?? null,
  }));
  // Edit mode: the linked request may have left the approved list since the
  // invoice was created — keep its label from the stored reference code.
  if (
    isEdit &&
    showQuery.data?.cashRequestId &&
    showQuery.data.cashReference &&
    !cashReferenceOptions.some(
      (option) => option.value === showQuery.data.cashRequestId
    )
  ) {
    cashReferenceOptions.push({
      value: showQuery.data.cashRequestId,
      label: showQuery.data.cashReference,
      remainingUsd: null,
      requester: null,
    });
  }
  // Cascade: the department list stays empty until a division is picked,
  // then narrows to that division's linked departments.
  const divisionIdByName = new Map(
    (divisionsQuery.data ?? []).map((d) => [d.name, d.id])
  );
  const departmentOptionsFor = (divisionName: string) => {
    if (!divisionName) return [];
    const divisionId = divisionIdByName.get(divisionName);
    if (divisionId == null) return [];
    return (departmentsQuery.data ?? [])
      .filter(
        (d) => d.isActive && (d.divisionIds ?? []).includes(divisionId)
      )
      .map((d) => ({ value: d.name, label: d.name }));
  };
  const departmentNameSetFor = (divisionName: string) =>
    new Set(departmentOptionsFor(divisionName).map((o) => o.value));

  if (isEdit && showQuery.data && hydratedId !== showQuery.data.id) {
    setHydratedId(showQuery.data.id);
    setForm(toForm(showQuery.data));
  }

  const permissions = (meQuery.data?.permissions ?? []) as string[];
  const canManage = permissions.includes(managePermission);
  const status = showQuery.data?.status ?? null;
  const isOwner =
    !isEdit ||
    (showQuery.data != null &&
      meQuery.data != null &&
      showQuery.data.createdById === meQuery.data.id);
  // Mirrors the API: the branch's *.manage AND owner, only while a draft.
  const locked = !canManage || (isEdit && (status !== "draft" || !isOwner));

  const patch = (changes: Partial<InvoiceFormValue>) =>
    setForm((current) => ({ ...current, ...changes }));

  const patchLine = (index: number, changes: Partial<LineForm>) =>
    setForm((current) => ({
      ...current,
      lines: current.lines.map((line, i) =>
        i === index ? { ...line, ...changes } : line,
      ),
    }));

  const removeLine = (index: number) =>
    setForm((current) => ({
      ...current,
      lines: current.lines.filter((_, i) => i !== index),
    }));

  const copyLine = (index: number) =>
    setForm((current) => {
      const source = current.lines[index];
      if (!source) return current;

      return {
        ...current,
        lines: [
          ...current.lines.slice(0, index + 1),
          { ...source },
          ...current.lines.slice(index + 1),
        ],
      };
    });

  // ePurchase supplier pick fills the whole supplier block, mirroring the
  // evaluation matrix: name, code, phone and address come from the
  // directory; phone/address are read-only on this branch.
  const selectSupplier = (row: SupplierRow | null) =>
    patch(
      row
        ? {
            supplierName: row.name,
            supplierCode: row.code,
            supplierPhone: row.phone,
            supplierAddress: row.address,
          }
        : {
            supplierName: "",
            supplierCode: "",
            supplierPhone: "",
            supplierAddress: "",
          }
    );

  const addLine = () =>
    setForm((current) => {
      const last = current.lines[current.lines.length - 1];
      // Accounting lines usually share the same org/location/purpose; only
      // description, uom and money start blank.
      return {
        ...current,
        lines: [
          ...current.lines,
          {
            ...EMPTY_LINE,
            campus: last?.campus ?? "",
            division: last?.division ?? "",
            department: last?.department ?? "",
            location: last?.location ?? "",
            purpose: last?.purpose ?? "",
          },
        ],
      };
    });

  // Sourced lines from the picker land as whole rows; the untouched starter
  // row is only scaffolding, so it is replaced instead of left blocking save.
  const appendPickedLines = (picked: PickedSourceLine[]) =>
    setForm((current) => ({
      ...current,
      lines: current.lines.every(isPristineLine)
        ? (picked as LineForm[])
        : [...current.lines, ...(picked as LineForm[])],
    }));

  const subtotal = form.lines.reduce((sum, line) => sum + lineTotalOf(line), 0);
  // When lines carry their own discounts, the summary shows their sum as a
  // read-only figure; the header discount input is only for legacy invoices.
  const lineDiscountTotal = sumLineDiscounts(form.lines);
  // Mirror of the API's resolveVat: percent of the discounted subtotal, with
  // the hydrated amount as the legacy fallback while no percent is entered.
  const vatRate =
    form.vatPercent.trim() === "" ? null : toNumber(form.vatPercent);
  const { headerDiscount } = resolveLineDiscounts(
    lineDiscountTotal,
    toNumber(form.discountAmount)
  );
  const discountedBase = subtotal - headerDiscount;
  const vat =
    vatRate === null
      ? toNumber(form.vatAmount)
      : round((discountedBase * vatRate) / 100, 2);
  const total = discountedBase + vat;

  // UX-only preview of what the API will store as the deposit due —
  // percent resolves against this invoice's total.
  const depositEntered = toNumber(form.depositValue);
  const depositPreview =
    form.paymentType === "deposit" &&
    form.depositValue.trim() !== "" &&
    Number.isFinite(depositEntered) &&
    depositEntered > 0
      ? form.depositType === "percent"
        ? round((total * depositEntered) / 100, 2)
        : depositEntered
      : null;

  // Cash reference applies only to cash transaction types: for credit
  // (and before a type is picked) the field stays visible but blank and
  // disabled — the API drops the link either way.
  const cashReferenceDisabled =
    form.transactionType !== "petty_cash" &&
    form.transactionType !== "advance";

  // UX-only gate: the API's 422 is the source of truth.
  const missingLines = form.lines.some(hasLineError);
  // Pro-branch mirror of the API rule: at least one line must carry a
  // PR/PO source link before a save is attempted.
  const missingSource =
    sourcedLines && !form.lines.some((line) => line.sourceLineId != null);
  const canSave =
    !!form.invoiceNumber.trim() &&
    !!form.supplierName.trim() &&
    !!form.supplierPhone.trim() &&
    !!form.supplierAddress.trim() &&
    !!form.transactionType &&
    !!form.paymentTerm &&
    !!form.invoiceDate &&
    form.lines.length > 0 &&
    !missingLines &&
    !missingSource;

  const saveMutation = useMutation({
    mutationFn: async (
      mode: "draft" | "record"
    ): Promise<{ id: string; mode: "draft" | "record" }> => {
      const payload: StoreInvoiceRequest = {
        type,
        invoice_number: form.invoiceNumber.trim(),
        supplier_name: form.supplierName.trim(),
        supplier_code: form.supplierCode.trim() || null,
        supplier_phone: form.supplierPhone.trim(),
        supplier_address: form.supplierAddress.trim(),
        // The '' select placeholder is unreachable — canSave gates it.
        transaction_type:
          form.transactionType as StoreInvoiceRequest["transaction_type"],
        cash_request_id: form.cashRequestId.trim() || null,
        payment_term: form.paymentTerm as StoreInvoiceRequest["payment_term"],
        payment_type: form.paymentType,
        deposit_type:
          form.paymentType === "deposit" && form.depositValue.trim() !== ""
            ? form.depositType
            : null,
        deposit_value:
          form.paymentType === "deposit" && form.depositValue.trim() !== ""
            ? toNumber(form.depositValue)
            : null,
        invoice_date: toDateInput(form.invoiceDate) ?? "",
        due_date: toDateInput(form.dueDate),
        currency: form.currency,
        exchange_rate:
          form.currency === "KHR" ? toNumber(form.exchangeRate) : null,
        vat_amount: vat,
        vat_percent: vatRate,
        discount_amount: headerDiscount,
        notes: form.notes.trim() || null,
        lines: form.lines.map((line) => ({
          description: line.description.trim(),
          uom: line.uom.trim(),
          campus: line.campus.trim(),
          division: line.division.trim(),
          department: line.department.trim(),
          location: line.location.trim(),
          purpose: line.purpose.trim(),
          qty: toNumber(line.qty),
          unit_price: toNumber(line.unitPrice),
          discount: toNumber(line.discount),
          source_type: line.sourceType,
          source_header_id: line.sourceHeaderId,
          source_line_id: line.sourceLineId,
          pr_ref: line.prRef?.trim() || null,
          po_ref: line.poRef?.trim() || null,
          item_code: line.itemCode?.trim() || null,
        })),
      };

      let id: string;
      if (isEdit) {
        unwrap(await client.update(invoiceId!, payload, withAuth()));
        id = invoiceId!;
      } else {
        const created = unwrap<{ id: string }>(
          await client.store(payload, withAuth())
        );
        id = created.id;
      }

      if (mode === "record") {
        try {
          unwrap(await client.status(id, { status: "recorded" }, withAuth()));
        } catch (error) {
          // The invoice exists now — land on it instead of the empty form,
          // where a retry would create a duplicate.
          if (!isEdit) {
            router.push(`/invoices/${branch}/${id}/edit`);
          }
          throw error;
        }
      }
      return { id, mode };
    },
    onSuccess: ({ id, mode }) => {
      qc.invalidateQueries({ queryKey: ["invoices"] });
      if (mode === "record") {
        toast.success(t("recorded"));
        router.push(`/invoices/${branch}/${id}`);
        return;
      }
      toast.success(isEdit ? t("updated") : t("created"));
      if (!isEdit) {
        router.push(`/invoices/${branch}/${id}/edit`);
      }
    },
  });

  if (isEdit && showQuery.isPending) {
    return <InvoiceFormSkeleton />;
  }

  if (isEdit && showQuery.isError) {
    return (
      <div className="mt-1 min-w-0 space-y-4">
        <Button variant="outline" onClick={onBack}>
          {t("back")}
        </Button>
        <p className="text-sm text-destructive">{t("loadFailed")}</p>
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
              {isEdit ? t("editTitle") : t("newTitle")}
            </h1>
            <p className="text-sm text-muted-foreground">
              {isEdit ? t("editDescription") : t("newDescription")}
            </p>
          </div>
        </div>
        {isEdit ? (
          <span className="font-mono text-sm text-muted-foreground">
            {showQuery.data?.code}
          </span>
        ) : null}
      </div>

      <fieldset disabled={locked} className="min-w-0 border-0 p-0">
        <Card size="sm" className="min-w-0">
          <CardHeader>
            <CardTitle>{t("detailsCard")}</CardTitle>
          </CardHeader>
          <CardContent className="min-w-0 space-y-3">
            {/* Two columns only from lg — with the 256px sidebar the md
                columns are ~176px. Left (invoice details) takes 60%, the
                right supplier section 40%. */}
            <div className="grid grid-cols-1 gap-x-16 gap-y-3 lg:grid-cols-[60fr_40fr]">
              <div className="space-y-3">
                {/* Two label-aligned rows below xl, one four-column row
                    (label | value | label | value) from xl so both pairs
                    share the same column edges as Currency + Rate. */}
                <div className="grid grid-cols-[auto_1fr] items-center gap-2 xl:grid-cols-[auto_1fr_auto_1fr]">
                  <Label className={fieldLabelClass}>
                    {t("invoiceDate")} <RequiredMark />
                  </Label>
                  <DatePicker
                    value={form.invoiceDate}
                    onChange={(date) => patch({ invoiceDate: date })}
                    placeholder={t("invoiceDate")}
                    className="min-w-24 w-full"
                  />

                  <Label htmlFor="inv-number" className={fieldLabelClass}>
                    {t("invoiceNumber")} <RequiredMark />
                  </Label>
                  <Input
                    id="inv-number"
                    value={form.invoiceNumber}
                    onChange={(e) => patch({ invoiceNumber: e.target.value })}
                    placeholder={t("invoiceNumberPlaceholder")}
                    className="min-w-24 w-full"
                  />
                </div>

                {/* Two label-aligned rows below xl, one four-column row
                    from xl — same column edges as Invoice date + Number. */}
                <div className="grid grid-cols-[auto_1fr] items-center gap-2 xl:grid-cols-[auto_1fr_auto_1fr]">
                  <Label htmlFor="inv-currency" className={fieldLabelClass}>
                    {t("currency")}
                  </Label>
                  <Select
                    value={form.currency}
                    onValueChange={(value) =>
                      patch({ currency: value === "KHR" ? "KHR" : "USD" })
                    }
                    items={[
                      { value: "USD", label: t("usd") },
                      { value: "KHR", label: t("khr") },
                    ]}
                  >
                    <SelectTrigger
                      id="inv-currency"
                      className="min-w-24 w-full"
                    >
                      <SelectValue placeholder={t("currency")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="USD">{t("usd")}</SelectItem>
                      <SelectItem value="KHR">{t("khr")}</SelectItem>
                    </SelectContent>
                  </Select>

                  <Label htmlFor="inv-rate" className={fieldLabelClass}>
                    {t("exchangeRate")}{" "}
                    {form.currency === "KHR" ? <RequiredMark /> : null}
                  </Label>
                  <Input
                    id="inv-rate"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={form.exchangeRate}
                    onChange={(e) => patch({ exchangeRate: e.target.value })}
                    placeholder={t("exchangeRatePlaceholder")}
                    disabled={form.currency !== "KHR"}
                    className="min-w-24 w-full text-right"
                  />
                </div>

                {/* Same four-column pairing as the rows above; the cash
                    reference stays in the row for every type — blank and
                    disabled when it does not apply. */}
                <div className="grid grid-cols-[auto_1fr] items-center gap-2 xl:grid-cols-[auto_1fr_auto_1fr]">
                  <Label className={fieldLabelClass}>
                    {t("transactionType")} <RequiredMark />
                  </Label>
                  <Select
                    value={form.transactionType || null}
                    onValueChange={(value) => {
                      const next = (value as TransactionType | null) || "";
                      // Credit invoices carry no cash reference — drop any
                      // picked one so it is not silently submitted.
                      patch(
                        next === "credit" || next === ""
                          ? { transactionType: next, cashRequestId: "" }
                          : { transactionType: next }
                      );
                    }}
                    items={txTypeSelectOptions}
                  >
                    <SelectTrigger className="min-w-24 w-full">
                      <SelectValue placeholder={t("transactionTypePlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {txTypeSelectOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Label className={fieldLabelClass}>
                    {t("cashReference")}{" "}
                    {cashReferenceDisabled ? null : <RequiredMark />}
                  </Label>
                  <Combobox
                    items={cashReferenceOptions}
                    value={form.cashRequestId || null}
                    itemToStringLabel={(value) =>
                      cashReferenceOptions.find(
                        (option) => option.value === value
                      )?.label ?? ""
                    }
                    onValueChange={(value) =>
                      patch({ cashRequestId: value ?? "" })
                    }
                  >
                    <ComboboxInput
                      placeholder={t("cashReferencePlaceholder")}
                      disabled={cashReferenceDisabled}
                      className="min-w-24 w-full"
                    />
                    <ComboboxContent>
                      <ComboboxEmpty>
                        {t("cashReferenceEmpty")}
                      </ComboboxEmpty>
                          <ComboboxList>
                            {(option) => (
                              <ComboboxItem
                                key={option.value}
                                value={option.value}
                              >
                                <span className="flex min-w-0 flex-col">
                                  <span>{option.label}</span>
                                  {option.requester ? (
                                    <span className="text-[11px] text-muted-foreground">
                                      {option.requester}
                                    </span>
                                  ) : null}
                                  {option.remainingUsd != null && (
                                    <span className="text-[11px] text-muted-foreground">
                                      {t("cashReferenceRemaining", {
                                        amount: formatMoney(
                                          option.remainingUsd,
                                          "USD"
                                        ),
                                      })}
                                    </span>
                                  )}
                                </span>
                              </ComboboxItem>
                            )}
                          </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                </div>

                {/* Label in column 1, the checkbox pair in column 2 —
                    columns 3-4 stay empty so the row keeps the shared
                    column edges. */}
                <div className="grid grid-cols-[auto_1fr] items-center gap-2 xl:grid-cols-[auto_1fr_auto_1fr]">
                  <Label className={fieldLabelClass}>{t("paymentType")}</Label>
                  {/* Mutually exclusive pair — one invoice-level enum, so
                      checking one switches away from the other (unchecking
                      the active one is a no-op: the field always has a
                      value). */}
                  <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
                    <label
                      htmlFor="inv-payment-full"
                      className="flex cursor-pointer items-center gap-2 text-sm"
                    >
                      <Checkbox
                        id="inv-payment-full"
                        checked={form.paymentType === "full_payment"}
                        onCheckedChange={(checked) =>
                          checked && patch({ paymentType: "full_payment" })
                        }
                      />
                      {t("paymentTypes.fullPayment")}
                    </label>
                    <label
                      htmlFor="inv-payment-deposit"
                      className="flex cursor-pointer items-center gap-2 text-sm"
                    >
                      <Checkbox
                        id="inv-payment-deposit"
                        checked={form.paymentType === "deposit"}
                        onCheckedChange={(checked) =>
                          checked && patch({ paymentType: "deposit" })
                        }
                      />
                      {t("paymentTypes.deposit")}
                    </label>
                  </div>
                </div>
              </div>

              {/* -ml-8/pl-8 centers the border in the grid's 64px gap. */}
              <div className="space-y-3 lg:-ml-8 lg:border-l lg:border-border lg:pl-8">
                <div className="flex items-center gap-2">
                  <Label
                    htmlFor={supplierPicker ? undefined : "inv-supplier"}
                    className={fieldLabelClass}
                  >
                    {t("supplierName")} <RequiredMark />
                  </Label>
                  {supplierPicker ? (
                    <div className="min-w-0 flex-1">
                      <SupplierPicker
                        value={form.supplierCode}
                        supplierName={form.supplierName}
                        onSelect={selectSupplier}
                        placeholder={t("supplierNamePlaceholder")}
                        emptyMessage={t("supplierEmpty")}
                        ariaLabel={t("supplierName")}
                        className="h-8 border border-input bg-transparent px-2.5 text-base shadow-none md:text-sm [&_input]:text-base [&_input]:md:text-sm"
                      />
                    </div>
                  ) : (
                    <Input
                      id="inv-supplier"
                      value={form.supplierName}
                      onChange={(e) => patch({ supplierName: e.target.value })}
                      placeholder={t("supplierNamePlaceholder")}
                      className="flex-1"
                    />
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Label htmlFor="inv-phone" className={fieldLabelClass}>
                    {t("supplierPhone")} <RequiredMark />
                  </Label>
                  <Input
                    id="inv-phone"
                    value={form.supplierPhone}
                    onChange={(e) => patch({ supplierPhone: e.target.value })}
                    placeholder={
                      supplierPicker ? undefined : t("supplierPhonePlaceholder")
                    }
                    readOnly={supplierPicker}
                    className="flex-1"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Label htmlFor="inv-address" className={fieldLabelClass}>
                    {t("supplierAddress")} <RequiredMark />
                  </Label>
                  <Textarea
                    id="inv-address"
                    value={form.supplierAddress}
                    onChange={(e) => patch({ supplierAddress: e.target.value })}
                    placeholder={
                      supplierPicker ? undefined : t("supplierAddressPlaceholder")
                    }
                    readOnly={supplierPicker}
                    className="flex-1"
                    rows={2}
                  />
                </div>

                {/* Two label-aligned rows below xl, one inline row from xl —
                    the same pairing shape as Currency + Rate in the left
                    column. */}
                <div className="grid grid-cols-[auto_1fr] items-center gap-2 xl:flex">
                  <Label htmlFor="inv-payment-term" className={fieldLabelClass}>
                    {t("paymentTerm")} <RequiredMark />
                  </Label>
                  <Select
                    value={form.paymentTerm || null}
                    onValueChange={(value) =>
                      patch({ paymentTerm: (value as PaymentTerm) || "" })
                    }
                    items={paymentTermSelectOptions}
                  >
                    <SelectTrigger
                      id="inv-payment-term"
                      className="min-w-24 w-full flex-1"
                    >
                      <SelectValue placeholder={t("paymentTermPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {paymentTermSelectOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Label htmlFor="inv-vat-percent" className={`${fieldLabelClass} xl:w-auto`}>
                    {t("vatPercent")}
                  </Label>
                  <Input
                    id="inv-vat-percent"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step="any"
                    value={form.vatPercent}
                    onChange={(e) => patch({ vatPercent: e.target.value })}
                    placeholder="0"
                    className="min-w-24 flex-1 text-right"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card size="sm" className="mt-4 min-w-0">
          <CardHeader>
            <CardTitle>
              {t("lines")} <RequiredMark />
            </CardTitle>
          </CardHeader>
          <CardContent className="min-w-0">
            <LineItemsTable
              columns={[
                // Pro branch: PR ref / PO ref / item code cascade — pick a
                // document in the ref cell, then its item in the item cell;
                // the picker dialog stays as the bulk-add path. All three
                // also accept typed text (descriptive refs / item code).
                ...(sourcedLines
                  ? [
                      {
                        key: "prRef",
                        label: t("prRef"),
                        width: "w-56",
                        cell: (line: LineForm, index: number) => (
                          <SourceDocCell
                            kind="pr"
                            line={line}
                            onPatch={(changes) => patchLine(index, changes)}
                          />
                        ),
                      },
                      {
                        key: "poRef",
                        label: t("poRef"),
                        width: "w-48",
                        cell: (line: LineForm, index: number) => (
                          <SourceDocCell
                            kind="po"
                            line={line}
                            onPatch={(changes) => patchLine(index, changes)}
                          />
                        ),
                      },
                      {
                        key: "itemCode",
                        label: t("itemCode"),
                        width: "w-40",
                        cell: (line: LineForm, index: number) => (
                          <SourceItemCell
                            line={line}
                            onPatch={(changes) => patchLine(index, changes)}
                          />
                        ),
                      },
                    ]
                  : []),
                {
                  key: "description",
                  label: t("description"),
                  required: true,
                  cell: (line, index) => (
                    <Textarea
                      value={line.description}
                      onChange={(e) =>
                        patchLine(index, { description: e.target.value })
                      }
                      placeholder={t("descriptionPlaceholder")}
                      aria-label={t("description")}
                      rows={1}
                      className="min-h-8! rounded-none border-border/60 bg-background px-1.5 py-[5px] text-xs shadow-none resize-none placeholder:text-xs md:text-xs"
                    />
                  ),
                },
                {
                  key: "campus",
                  label: t("campus"),
                  width: "w-32",
                  required: true,
                  cell: (line, index) => (
                    <LineCombobox
                      value={line.campus}
                      options={campusOptions}
                      placeholder={t("campusPlaceholder")}
                      ariaLabel={t("campus")}
                      onValueChange={(value) =>
                        patchLine(index, { campus: value ?? "" })
                      }
                    />
                  ),
                },
                {
                  key: "division",
                  label: t("division"),
                  width: "w-32",
                  required: true,
                  cell: (line, index) => (
                    <LineCombobox
                      value={line.division}
                      options={divisionOptions}
                      placeholder={t("divisionPlaceholder")}
                      ariaLabel={t("division")}
                      onValueChange={(value) => {
                        const division = value ?? "";
                        // Cascade: department is disabled without a division,
                        // so clear it on deselect or when not linked to the
                        // newly selected division.
                        const valid =
                          division !== "" &&
                          departmentNameSetFor(division).has(line.department);
                        patchLine(index, {
                          division,
                          ...(valid ? {} : { department: "" }),
                        });
                      }}
                    />
                  ),
                },
                {
                  key: "department",
                  label: t("department"),
                  width: "w-36",
                  required: true,
                  cell: (line, index) => (
                    <LineCombobox
                      value={line.department}
                      options={departmentOptionsFor(line.division)}
                      placeholder={t("departmentPlaceholder")}
                      ariaLabel={t("department")}
                      disabled={!line.division}
                      onValueChange={(value) =>
                        patchLine(index, { department: value ?? "" })
                      }
                    />
                  ),
                },
                {
                  key: "location",
                  label: t("location"),
                  width: "w-32",
                  required: true,
                  cell: (line, index) => (
                    <Input
                      value={line.location}
                      onChange={(e) =>
                        patchLine(index, { location: e.target.value })
                      }
                      placeholder={t("locationPlaceholder")}
                      aria-label={t("location")}
                      className={cellInputClass}
                    />
                  ),
                },
                {
                  key: "purpose",
                  label: t("purpose"),
                  width: "w-56",
                  required: true,
                  cell: (line, index) => (
                    <Textarea
                      value={line.purpose}
                      onChange={(e) =>
                        patchLine(index, { purpose: e.target.value })
                      }
                      placeholder={t("purposePlaceholder")}
                      aria-label={t("purpose")}
                      rows={1}
                      className="min-h-8! rounded-none border-border/60 bg-background px-1.5 py-[5px] text-xs shadow-none resize-none placeholder:text-xs md:text-xs"
                    />
                  ),
                },
                {
                  key: "uom",
                  label: t("uom"),
                  width: "w-24",
                  required: true,
                  cell: (line, index) => (
                    <Input
                      value={line.uom}
                      onChange={(e) => patchLine(index, { uom: e.target.value })}
                      placeholder={t("uomPlaceholder")}
                      aria-label={t("uom")}
                      className={cellInputClass}
                    />
                  ),
                },
                {
                  key: "qty",
                  label: t("qty"),
                  width: "w-24",
                  align: "right",
                  required: true,
                  cell: (line, index) => (
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      value={line.qty}
                      onChange={(e) => patchLine(index, { qty: e.target.value })}
                      aria-label={t("qty")}
                      className={cellInputRightClass}
                    />
                  ),
                },
                {
                  key: "unitPrice",
                  label: t("unitPrice"),
                  width: "w-32",
                  align: "right",
                  required: true,
                  cell: (line, index) => (
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      value={line.unitPrice}
                      onChange={(e) =>
                        patchLine(index, { unitPrice: e.target.value })
                      }
                      aria-label={t("unitPrice")}
                      className={cellInputRightClass}
                    />
                  ),
                },
                {
                  key: "discount",
                  label: t("discountAmount"),
                  width: "w-28",
                  align: "right",
                  cell: (line, index) => (
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      value={line.discount ?? ""}
                      onChange={(e) =>
                        patchLine(index, { discount: e.target.value })
                      }
                      aria-label={t("discountAmount")}
                      className={cellInputRightClass}
                    />
                  ),
                },
                {
                  key: "lineTotal",
                  label: t("lineTotal"),
                  width: "w-28",
                  align: "right",
                  cell: (line) => (
                    <div className="flex h-8 items-center justify-end text-xs tabular-nums">
                      {formatMoney(lineTotalOf(line), form.currency)}
                    </div>
                  ),
                },
                // USD equivalent only for KHR documents — on a USD invoice it
                // would just repeat the line total.
                ...(form.currency === "KHR"
                  ? [
                      {
                        key: "grandTotalUsd",
                        label: t("grandTotalUsd"),
                        width: "w-28",
                        align: "right" as const,
                        cell: (line: LineForm) => (
                        <div className="flex h-8 items-center justify-end text-xs tabular-nums">
                          {formatMoney(
                            toUsdDraft(
                              lineTotalOf(line),
                              form.currency,
                              form.exchangeRate
                            ),
                            "USD"
                          )}
                        </div>
                        ),
                      },
                    ]
                  : []),
              ]}
              rows={form.lines}
              rowKey={(_, index) => String(index)}
              showIndex
              disabled={locked}
              onCopy={copyLine}
              onRemove={removeLine}
              copyLabel={t("duplicateLine")}
              removeLabel={t("removeLine")}
              summary={[
                {
                  key: "subtotal",
                  label: t("subtotal"),
                  value: formatMoney(subtotal, form.currency),
                },
                {
                  key: "discount",
                  label: t("discountAmount"),
                  value:
                    lineDiscountTotal > 0 ? (
                      formatMoney(lineDiscountTotal, form.currency)
                    ) : (
                      <Input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="any"
                        value={form.discountAmount}
                        onChange={(e) =>
                          patch({ discountAmount: e.target.value })
                        }
                        aria-label={t("discountAmount")}
                        className={summaryInputClass}
                      />
                    ),
                },
                {
                  key: "vat",
                  label:
                    vatRate === null
                      ? t("vatAmount")
                      : `${t("vatAmount")} (${vatRate}%)`,
                  value: formatMoney(vat, form.currency),
                },
                {
                  key: "total",
                  label: t("total"),
                  value: formatMoney(total, form.currency),
                  strong: true,
                },
                ...(form.currency === "KHR"
                  ? [
                      {
                        key: "grandTotalUsd",
                        label: t("grandTotalUsd"),
                        value: formatMoney(
                          toUsdDraft(total, form.currency, form.exchangeRate),
                          "USD"
                        ),
                        strong: true,
                      },
                    ]
                  : []),
                // Sits below the totals as a payment note, not a cost
                // component: shown only while the Deposit type is checked.
                ...(form.paymentType === "deposit"
                  ? [
                      {
                        key: "deposit",
                        label: t("deposit"),
                        value: (
                          <div className="flex items-center justify-end gap-2">
                            <Select
                              value={form.depositType}
                              onValueChange={(value) =>
                                patch({
                                  depositType:
                                    (value as DepositType) || "value",
                                })
                              }
                              items={depositTypeSelectOptions}
                            >
                              <SelectTrigger
                                aria-label={t("deposit")}
                                className="h-8 w-28"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {depositTypeSelectOptions.map((option) => (
                                  <SelectItem
                                    key={option.value}
                                    value={option.value}
                                  >
                                    {option.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step="any"
                              max={
                                form.depositType === "percent"
                                  ? 100
                                  : undefined
                              }
                              value={form.depositValue}
                              onChange={(e) =>
                                patch({ depositValue: e.target.value })
                              }
                              placeholder="0"
                              aria-label={t("deposit")}
                              className={summaryInputClass}
                            />
                            {depositPreview !== null ? (
                              <span className="text-sm tabular-nums text-muted-foreground">
                                ≈ {formatMoney(depositPreview, form.currency)}
                              </span>
                            ) : null}
                          </div>
                        ),
                      },
                    ]
                  : []),
              ]}
              footerLeading={
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" size="xs" onClick={addLine}>
                    <Plus className="size-3" />
                    {t("addLine")}
                  </Button>
                  {sourcedLines ? (
                    <>
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() => setPickerSource("pr")}
                      >
                        <Link2 className="size-3" />
                        {t("linkPr")}
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() => setPickerSource("po")}
                      >
                        <Link2 className="size-3" />
                        {t("linkPo")}
                      </Button>
                    </>
                  ) : null}
                </div>
              }
            />

            {missingSource && !locked ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {t("sourceHint")}
              </p>
            ) : null}

            <div className="mt-3 flex items-center gap-2">
              <Label htmlFor="inv-notes" className={fieldLabelClass}>
                {t("notes")}
              </Label>
              <Textarea
                id="inv-notes"
                value={form.notes}
                onChange={(e) => patch({ notes: e.target.value })}
                placeholder={t("notesPlaceholder")}
                className="min-h-0 flex-1 rounded-none border-0 border-b border-border bg-transparent px-0 shadow-none resize-none focus-visible:ring-0"
                rows={1}
              />
            </div>
          </CardContent>
        </Card>
      </fieldset>

      {sourcedLines && pickerSource ? (
        <SourceItemPicker
          open
          sourceType={pickerSource}
          onOpenChange={(open) => {
            if (!open) setPickerSource(null);
          }}
          onAdd={appendPickedLines}
        />
      ) : null}

      {locked ? null : (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => saveMutation.mutate("draft")}
            disabled={saveMutation.isPending || !canSave}
          >
            <Save />
            <span>
              {saveMutation.isPending && saveMutation.variables === "draft"
                ? t("saving")
                : t("draft")}
            </span>
          </Button>
          <Button
            onClick={() => saveMutation.mutate("record")}
            disabled={saveMutation.isPending || !canSave}
          >
            <CheckCircle2 />
            <span>
              {saveMutation.isPending && saveMutation.variables === "record"
                ? t("saving")
                : t("saveRecord")}
            </span>
          </Button>
        </div>
      )}
    </div>
  );
}
