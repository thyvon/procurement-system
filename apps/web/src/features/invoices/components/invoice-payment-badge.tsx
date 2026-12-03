"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

const STATUS_LABEL_KEYS: Record<string, string> = {
  unpaid: "statusUnpaid",
  partial: "statusPartial",
  paid: "statusPaid",
};

const STATUS_VARIANTS: Record<
  string,
  "default" | "secondary" | "destructive" | "outline"
> = {
  unpaid: "outline",
  partial: "secondary",
  paid: "default",
};

export function InvoicePaymentBadge({ status }: { status: string | null }) {
  const t = useTranslations("invoices.payments");

  if (!status) {
    return <span className="text-muted-foreground">—</span>;
  }

  const key = STATUS_LABEL_KEYS[status];
  return (
    <Badge variant={STATUS_VARIANTS[status] ?? "secondary"}>
      {key ? t(key) : status}
    </Badge>
  );
}
