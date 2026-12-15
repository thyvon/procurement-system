"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RequiredMark } from "@/components/required-mark";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { unwrap, withAuth } from "@/lib/api-client";
import type { StoreInvoicePaymentRequest } from "@/lib/api/model/storeInvoicePaymentRequest";
import { INVOICE_BRANCHES, type InvoiceBranch } from "../invoice-branches";

type PaymentForm = {
  amount: string;
  paidAt: Date | undefined;
  currency: "USD" | "KHR";
  exchangeRate: string;
  method: string;
  reference: string;
  notes: string;
};

function emptyForm(currency: string): PaymentForm {
  return {
    amount: "",
    // The API requires a paid date; today is the sensible default.
    paidAt: new Date(),
    currency: currency === "KHR" ? "KHR" : "USD",
    exchangeRate: "",
    method: "",
    reference: "",
    notes: "",
  };
}

function toDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toNumber(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

const labelClass = "w-28 shrink-0 text-left after:ml-1 after:content-[':']";

interface PaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branch: InvoiceBranch;
  invoiceId: string;
  /** The invoice's currency — the dialog opens pre-set to it. */
  currency: string;
  transactionType: StoreInvoicePaymentRequest["transaction_type"];
  cashRequestId: string | null;
}

export function PaymentDialog({
  open,
  onOpenChange,
  branch,
  invoiceId,
  currency,
  transactionType,
  cashRequestId,
}: PaymentDialogProps) {
  const tp = useTranslations("invoices.payments");
  const tf = useTranslations("invoices.form");
  const qc = useQueryClient();
  const { client } = INVOICE_BRANCHES[branch];
  const [form, setForm] = useState<PaymentForm>(() => emptyForm(currency));

  // Closing — by cancel, save or dismiss — drops whatever was typed, so the
  // next open starts clean.
  const handleOpenChange = (next: boolean) => {
    if (!next) setForm(emptyForm(currency));
    onOpenChange(next);
  };

  const patch = (changes: Partial<PaymentForm>) =>
    setForm((current) => ({ ...current, ...changes }));

  const amount = toNumber(form.amount);
  const rate = toNumber(form.exchangeRate);
  // UX-only gate: the API's 422 is the source of truth.
  const canSubmit =
    amount > 0 &&
    form.paidAt != null &&
    (form.currency === "USD" || rate > 0);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: StoreInvoicePaymentRequest = {
        amount,
        currency: form.currency,
        exchange_rate: form.currency === "KHR" ? rate : null,
        paid_at: form.paidAt ? toDateInput(form.paidAt) : "",
        method: form.method.trim() || null,
        reference: form.reference.trim() || null,
        notes: form.notes.trim() || null,
        transaction_type: transactionType,
        cash_request_id: cashRequestId,
      };
      unwrap(await client.storePayment(invoiceId, payload, withAuth()));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["cash-clearances"] });
      toast.success(tp("added"));
      handleOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tp("addPayment")}</DialogTitle>
          <DialogDescription>{tp("description")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Label htmlFor="pay-amount" className={labelClass}>
              {tp("amount")} <RequiredMark />
            </Label>
            <Input
              id="pay-amount"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={form.amount}
              onChange={(e) => patch({ amount: e.target.value })}
              className="flex-1"
            />
          </div>
          <div className="flex items-center gap-3">
            <Label className={labelClass}>
              {tp("paidDate")} <RequiredMark />
            </Label>
            <DatePicker
              value={form.paidAt}
              onChange={(date) => patch({ paidAt: date })}
              placeholder={tp("paidDate")}
              className="flex-1"
            />
          </div>
          <div className="flex items-center gap-3">
            <Label className={labelClass}>{tf("currency")}</Label>
            <Select
              value={form.currency}
              onValueChange={(value) =>
                patch({ currency: value === "KHR" ? "KHR" : "USD" })
              }
              items={[
                { value: "USD", label: tf("usd") },
                { value: "KHR", label: tf("khr") },
              ]}
            >
              <SelectTrigger className="min-w-0 flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="USD">{tf("usd")}</SelectItem>
                <SelectItem value="KHR">{tf("khr")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {form.currency === "KHR" ? (
            <div className="flex items-center gap-3">
              <Label htmlFor="pay-rate" className={labelClass}>
                {tp("exchangeRate")} <RequiredMark />
              </Label>
              <Input
                id="pay-rate"
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                value={form.exchangeRate}
                onChange={(e) => patch({ exchangeRate: e.target.value })}
                className="flex-1"
              />
            </div>
          ) : null}
          <div className="flex items-center gap-3">
            <Label htmlFor="pay-method" className={labelClass}>
              {tp("method")}
            </Label>
            <Input
              id="pay-method"
              value={form.method}
              onChange={(e) => patch({ method: e.target.value })}
              className="flex-1"
            />
          </div>
          <div className="flex items-center gap-3">
            <Label htmlFor="pay-reference" className={labelClass}>
              {tp("reference")}
            </Label>
            <Input
              id="pay-reference"
              value={form.reference}
              onChange={(e) => patch({ reference: e.target.value })}
              className="flex-1"
            />
          </div>
          <div className="flex items-center gap-3">
            <Label htmlFor="pay-notes" className={labelClass}>
              {tp("notes")}
            </Label>
            <Textarea
              id="pay-notes"
              value={form.notes}
              onChange={(e) => patch({ notes: e.target.value })}
              rows={2}
              className="flex-1"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={saveMutation.isPending}
          >
            {tp("cancel")}
          </Button>
          <Button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || !canSubmit}
          >
            {saveMutation.isPending ? tp("saving") : tp("addPayment")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
