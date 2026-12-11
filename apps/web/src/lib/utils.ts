import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { format, isValid, parseISO } from "date-fns"
import { getNumberSettings } from "@/lib/number-settings"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Admin override (Settings → Display) wins; otherwise the legacy per-currency
// rendering: whole numbers for KHR, two decimals everywhere else.
export function moneyDecimalDigits(currency: string): number {
  const configured = getNumberSettings().moneyDecimalPlaces
  if (configured !== null) return configured
  return currency === "KHR" ? 0 : 2
}

export function formatMoney(amount: number, currency: string = "USD"): string {
  const isKhr = currency === "KHR";
  const symbol = isKhr ? "៛" : "$";
  const digits = moneyDecimalDigits(currency);

  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount);

  // Non-breaking space: keeps "$ 1,299.00" on one line when columns tighten.
  return formatted.startsWith("-")
    ? `-${symbol}\u00A0${formatted.slice(1)}`
    : `${symbol}\u00A0${formatted}`;
}

// Renders a quantity cell: null/undefined keeps the em dash the cells already
// used; without an override the raw API value is shown unchanged, with one the
// value is fixed to that many decimals (grouped like money).
export function formatQty(
  value: number | string | null | undefined,
): string {
  if (value === null || value === undefined || value === "") return "—";

  const digits = getNumberSettings().qtyDecimalPlaces;
  if (digits === null) return String(value);

  const numeric = Number(value);
  if (Number.isNaN(numeric)) return String(value);

  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(numeric);
}

// parseISO (not new Date) so date-only strings like "2026-10-01" stay in
// local time instead of shifting a day via UTC parsing.
function toDateOrNull(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : parseISO(value);
  return isValid(date) ? date : null;
}

export function formatDate(
  value: string | Date | null | undefined,
  pattern = "dd MMM yyyy",
): string {
  const date = toDateOrNull(value);
  return date ? format(date, pattern) : "—";
}

export function formatDateTime(
  value: string | Date | null | undefined,
  pattern = "dd MMM yyyy, HH:mm",
): string {
  const date = toDateOrNull(value);
  return date ? format(date, pattern) : "—";
}
