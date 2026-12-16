/**
 * Breadcrumb registry — the single standard for every page.
 *
 * One entry per route pattern, one label key per URL segment, in order.
 * A `null` label means the segment exists in the URL but never renders
 * (record IDs). Labels are i18n keys: `nav.*` or `breadcrumb.*`.
 *
 * Adding a page = adding one line here; the bar only renders what this
 * file resolves.
 */
export const ROUTE_CRUMBS: Record<string, (string | null)[]> = {
  "/epurchase": ["nav.epurchase"],
  "/epurchase/items": ["nav.epurchase", "nav.epurchaseItems"],
  "/epurchase/suppliers": ["nav.epurchase", "nav.epurchaseSuppliers"],
  "/epurchase/prs": ["nav.epurchase", "nav.epurchasePrs"],
  "/epurchase/prs/[id]": ["nav.epurchase", "nav.epurchasePrs", "breadcrumb.details"],
  "/epurchase/pos": ["nav.epurchase", "nav.epurchasePos"],
  "/epurchase/pos/[id]": ["nav.epurchase", "nav.epurchasePos", "breadcrumb.details"],
  "/epurchase/periods": ["nav.epurchase", "nav.epurchasePeriods"],
  "/products": ["nav.products"],
  "/products/categories": ["nav.products", "nav.categories"],
  "/products/brands": ["nav.products", "nav.brands"],
  "/products/groups": ["nav.products", "nav.groups"],
  "/products/uoms": ["nav.products", "nav.uoms"],
  "/products/variation-templates": ["nav.products", "nav.variationTemplates"],
  "/products/create": ["nav.products", "breadcrumb.create"],
  "/products/[id]": ["nav.products", "breadcrumb.details"],
  "/products/[id]/edit": ["nav.products", null, "breadcrumb.edit"],
  "/purchase-orders/list": ["nav.purchaseOrders", null],
  "/purchase-orders/evaluations": ["nav.purchaseOrders", "nav.evaluations"],
  "/purchase-orders/evaluations/new": [
    "nav.purchaseOrders",
    "breadcrumb.evaluation",
    "breadcrumb.create",
  ],
  "/purchase-orders/evaluations/[id]": [
    "nav.purchaseOrders",
    "breadcrumb.evaluation",
    "breadcrumb.details",
  ],
  "/purchase-orders/evaluations/[id]/edit": [
    "nav.purchaseOrders",
    "breadcrumb.evaluation",
    null,
    "breadcrumb.edit",
  ],
  "/invoices/direct-purchase-inv": ["nav.invoices", "nav.directPurchaseInvoices"],
  "/invoices/direct-purchase-inv/new": [
    "nav.invoices",
    "nav.directPurchaseInvoices",
    "breadcrumb.create",
  ],
  "/invoices/direct-purchase-inv/[id]": [
    "nav.invoices",
    "nav.directPurchaseInvoices",
    "breadcrumb.details",
  ],
  "/invoices/direct-purchase-inv/[id]/edit": [
    "nav.invoices",
    "nav.directPurchaseInvoices",
    null,
    "breadcrumb.edit",
  ],
  "/invoices/pro-purchase-inv": ["nav.invoices", "nav.proPurchaseInvoices"],
  "/invoices/pro-purchase-inv/new": [
    "nav.invoices",
    "nav.proPurchaseInvoices",
    "breadcrumb.create",
  ],
  "/invoices/pro-purchase-inv/[id]": [
    "nav.invoices",
    "nav.proPurchaseInvoices",
    "breadcrumb.details",
  ],
  "/invoices/pro-purchase-inv/[id]/edit": [
    "nav.invoices",
    "nav.proPurchaseInvoices",
    null,
    "breadcrumb.edit",
  ],
  "/payments/petty-cash-requests": ["nav.payments", "nav.pettyCashRequests"],
  "/payments/petty-cash-requests/new": [
    "nav.payments",
    "nav.pettyCashRequests",
    "breadcrumb.create",
  ],
  "/payments/petty-cash-requests/[id]": [
    "nav.payments",
    "nav.pettyCashRequests",
    "breadcrumb.details",
  ],
  "/payments/petty-cash-requests/[id]/edit": [
    "nav.payments",
    "nav.pettyCashRequests",
    null,
    "breadcrumb.edit",
  ],
  "/payments/advance-requests": ["nav.payments", "nav.advanceRequests"],
  "/payments/advance-requests/new": [
    "nav.payments",
    "nav.advanceRequests",
    "breadcrumb.create",
  ],
  "/payments/advance-requests/[id]": [
    "nav.payments",
    "nav.advanceRequests",
    "breadcrumb.details",
  ],
  "/payments/advance-requests/[id]/edit": [
    "nav.payments",
    "nav.advanceRequests",
    null,
    "breadcrumb.edit",
  ],
  "/payments/cash-requests": ["nav.payments", "nav.cashRequests"],
  "/payments/cash-requests/new": [
    "nav.payments",
    "nav.cashRequests",
    "breadcrumb.create",
  ],
  "/payments/cash-requests/[id]": [
    "nav.payments",
    "nav.cashRequests",
    "breadcrumb.details",
  ],
  "/payments/cash-requests/[id]/edit": [
    "nav.payments",
    "nav.cashRequests",
    null,
    "breadcrumb.edit",
  ],
  "/payments/cash-clearances": ["nav.payments", "nav.cashClearances"],
  "/payments/cash-clearances/new": [
    "nav.payments",
    "nav.cashClearances",
    "breadcrumb.create",
  ],
  "/payments/cash-clearances/[id]": [
    "nav.payments",
    "nav.cashClearances",
    "breadcrumb.details",
  ],
  "/payments/cash-clearances/[id]/edit": [
    "nav.payments",
    "nav.cashClearances",
    null,
    "breadcrumb.edit",
  ],
  "/payments/advance-liquidations": ["nav.payments", "nav.advanceLiquidations"],
  "/payments/advance-liquidations/new": [
    "nav.payments",
    "nav.advanceLiquidations",
    "breadcrumb.create",
  ],
  "/payments/advance-liquidations/[id]": [
    "nav.payments",
    "nav.advanceLiquidations",
    "breadcrumb.details",
  ],
  "/payments/advance-liquidations/[id]/edit": [
    "nav.payments",
    "nav.advanceLiquidations",
    null,
    "breadcrumb.edit",
  ],
  "/organization/campuses": ["nav.organization", "nav.campuses"],
  "/organization/divisions": ["nav.organization", "nav.divisions"],
  "/organization/departments": ["nav.organization", "nav.departments"],
  "/approvals": ["nav.approvals"],
  "/approvals/[id]": ["nav.approvals", "breadcrumb.details"],
  "/telegram": ["nav.telegram"],
  "/reports": ["nav.reports", "nav.reportsOverview"],
  "/reports/petty-cash": ["nav.reports", "nav.reportsPettyCash"],
  "/reports/advance": ["nav.reports", "nav.reportsAdvance"],
  "/reports/credit": ["nav.reports", "nav.reportsCredit"],
  "/users": ["nav.users"],
  "/users/employee-profiles": ["nav.users", "nav.employeeProfiles"],
  "/users/roles": ["nav.users", "nav.roles"],
  "/settings": ["nav.settings"],
}

/** Used only for routes not yet registered in ROUTE_CRUMBS. */
const SEGMENT_FALLBACKS: Record<string, string> = {
  products: "nav.products",
  epurchase: "nav.epurchase",
  items: "nav.epurchaseItems",
  suppliers: "nav.epurchaseSuppliers",
  prs: "nav.epurchasePrs",
  pos: "nav.epurchasePos",
  periods: "nav.epurchasePeriods",
  "purchase-orders": "nav.purchaseOrders",
  evaluations: "nav.evaluations",
  invoices: "nav.invoices",
  "direct-purchase-inv": "nav.directPurchaseInvoices",
  "pro-purchase-inv": "nav.proPurchaseInvoices",
  payments: "nav.payments",
  "petty-cash-requests": "nav.pettyCashRequests",
  "advance-requests": "nav.advanceRequests",
  "cash-requests": "nav.cashRequests",
  "cash-clearances": "nav.cashClearances",
  "advance-liquidations": "nav.advanceLiquidations",
  organization: "nav.organization",
  campuses: "nav.campuses",
  divisions: "nav.divisions",
  departments: "nav.departments",
  approvals: "nav.approvals",
  reports: "nav.reports",
  "petty-cash": "nav.reportsPettyCash",
  advance: "nav.reportsAdvance",
  credit: "nav.reportsCredit",
  users: "nav.users",
  "employee-profiles": "nav.employeeProfiles",
  settings: "nav.settings",
  list: "breadcrumb.list",
  new: "breadcrumb.create",
  create: "breadcrumb.create",
  edit: "breadcrumb.edit",
}

const RECORD_ID_PATTERNS = [
  /^[0-9A-HJKMNP-TV-Z]{26}$/i,
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
]

function isRecordId(segment: string): boolean {
  return RECORD_ID_PATTERNS.some((pattern) => pattern.test(segment))
}

function matchPattern(segments: string[]): string | null {
  let best: string | null = null
  let bestScore = -1

  for (const [pattern, labels] of Object.entries(ROUTE_CRUMBS)) {
    const parts = pattern.split("/").filter(Boolean)
    if (parts.length !== segments.length || labels.length === 0) continue

    let score = 0
    let matches = true

    for (let i = 0; i < parts.length; i++) {
      if (parts[i].startsWith("[")) continue
      if (parts[i] !== segments[i]) {
        matches = false
        break
      }
      score++
    }

    // Literal segments win over `[param]` patterns so `/evaluations/new`
    // never falls into `/evaluations/[id]`.
    if (matches && score > bestScore) {
      best = pattern
      bestScore = score
    }
  }

  return best
}

function fallbackLabel(segment: string): string | null {
  if (isRecordId(segment)) return "breadcrumb.details"
  return SEGMENT_FALLBACKS[segment] ?? segment
}

export type BreadcrumbCrumb = {
  labelKey: string
  href: string
  isCurrent: boolean
}

/** Resolves a pathname into renderable crumbs; record IDs never surface. */
export function resolveBreadcrumbs(pathname: string): BreadcrumbCrumb[] {
  const segments = pathname.split("/").filter(Boolean)
  if (segments.length === 0) return []

  const pattern = matchPattern(segments)
  const labels = pattern
    ? ROUTE_CRUMBS[pattern]
    : segments.map((segment) => fallbackLabel(segment))

  const crumbs = segments
    .map((segment, index) => ({
      labelKey:
        labels[index] === undefined ? fallbackLabel(segment) : labels[index],
      href: "/" + segments.slice(0, index + 1).join("/"),
    }))
    .filter((crumb): crumb is { labelKey: string; href: string } =>
      crumb.labelKey !== null
    )

  return crumbs.map((crumb, index) => ({
    ...crumb,
    isCurrent: index === crumbs.length - 1,
  }))
}
