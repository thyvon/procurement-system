import { formatDate } from "@/lib/utils"

export type EPurchasePeriod = {
  periodFrom: string | null
  periodTo: string | null
  description: string | null
  telegramIds: number[] | null
}

/**
 * Human-readable range for the period columns and header card:
 * a full range, a single-day period, one open side, or an em dash.
 */
export function formatPeriod(period: EPurchasePeriod | null | undefined): string {
  if (!period) return "—"

  const { periodFrom, periodTo } = period

  if (!periodFrom && !periodTo) return "—"
  if (periodFrom && periodTo) {
    return periodFrom === periodTo
      ? formatDate(periodFrom)
      : `${formatDate(periodFrom)} → ${formatDate(periodTo)}`
  }

  return formatDate(periodFrom ?? periodTo)
}
