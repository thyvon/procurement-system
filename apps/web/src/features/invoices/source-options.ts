import { formatMoney } from "@/lib/utils";
import type { EPurchasePo } from "@/features/epurchase/epurchase-pos-page";
import type { EPurchasePr } from "@/features/epurchase/epurchase-prs-page";
import type { EPurchasePrLine } from "@/features/epurchase/epurchase-pr-detail";

export type SourceDocOption = {
  value: string;
  label: string;
  purpose: string;
  /** Secondary line under the ref in the dropdown. */
  sub: string;
};

/**
 * Dropdown shape for one PR/PO in the source picker and in the invoice
 * line's PR/PO combobox cells: ref on top, then the person's name — PRs
 * show the requester, POs the preparer (upstream PO rows carry no
 * requester field, only prepareByName) — plus the supplier and the
 * document total, matching each list page's amount style.
 */
export function buildSourceDocOptions(
  docs: (EPurchasePr | EPurchasePo)[]
): SourceDocOption[] {
  return docs.map((d) => {
    const amountText =
      d.amount != null
        ? formatMoney(d.amount, "refNum" in d ? "USD" : d.currency)
        : "";
    const sub = (
      "refNum" in d
        ? [d.requester, amountText]
        : [d.prepareByName, d.vendorName, amountText]
    )
      .filter(Boolean)
      .join(" · ");
    return {
      value: String(d.id),
      label: "refNum" in d ? d.refNum : d.poRefNum,
      purpose: d.purpose,
      sub,
    };
  });
}

/**
 * Invoice-able remainder on a PR line: ordered qty minus what was
 * cancelled and what is already covered by purchase orders. Only lines
 * with a positive remainder are pickable, and the remainder — not the
 * full ordered qty — is the qty a picked line starts with.
 */
export function prRemainingQty(line: EPurchasePrLine): number {
  return (line.qty ?? 0) - line.canceled - line.purchaseOrderQty;
}

/** Text for a computed qty — strips float noise (10.1 − 10 = 0.09999…). */
export function qtyToText(qty: number): string {
  return String(Number(qty.toFixed(6)));
}
