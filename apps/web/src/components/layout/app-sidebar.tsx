"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Collapsible } from "@base-ui/react/collapsible";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Boxes,
  Building2,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  FileText,
  LayoutDashboard,
  ReceiptText,
  Settings,
  Send,
  ShoppingBag,
  Store,
  Users,
} from "lucide-react";
import { approvalsInboxCount } from "@/lib/api/approval-request/approval-request";
import { unwrap, withAuth } from "@/lib/api-client";
import { useEntity } from "@/hooks/use-entity";
import { useMe } from "@/hooks/use-me";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

type NavChild = {
  key: string;
  href: string;
  enabled: boolean;
  /** `*.view` name from the permission vocabulary; omitted = always visible. */
  permission?: string;
};

type NavItem = {
  key: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  enabled: boolean;
  /** Gates the whole entry (or the whole group when it has children). */
  permission?: string;
  children?: NavChild[];
};

const navItems: NavItem[] = [
  { key: "dashboard", href: "/", icon: LayoutDashboard, enabled: true },
  {
    key: "products",
    icon: Boxes,
    enabled: true,
    children: [
      { key: "products", href: "/products", enabled: true, permission: "products.view" },
      { key: "categories", href: "/products/categories", enabled: true, permission: "categories.view" },
      { key: "brands", href: "/products/brands", enabled: true, permission: "brands.view" },
      { key: "groups", href: "/products/groups", enabled: true, permission: "groups.view" },
      { key: "uoms", href: "/products/uoms", enabled: true, permission: "uoms.view" },
      {
        key: "variationTemplates",
        href: "/products/variation-templates",
        enabled: true,
        permission: "variations.view",
      },
    ],
  },
  {
    key: "epurchase",
    icon: ShoppingBag,
    enabled: true,
    children: [
      { key: "epurchaseItems", href: "/epurchase/items", enabled: true },
      { key: "epurchaseSuppliers", href: "/epurchase/suppliers", enabled: true },
      { key: "epurchasePrs", href: "/epurchase/prs", enabled: true },
      { key: "epurchasePos", href: "/epurchase/pos", enabled: true },
      { key: "epurchasePeriods", href: "/epurchase/periods", enabled: true },
    ],
  },
  {
    key: "purchaseOrders",
    icon: FileText,
    enabled: true,
    children: [
      { key: "purchaseOrdersList", href: "/purchase-orders/list", enabled: true },
      { key: "evaluations", href: "/purchase-orders/evaluations", enabled: true, permission: "evaluations.view" },
    ],
  },
  {
    key: "invoices",
    icon: ReceiptText,
    enabled: true,
    children: [
      {
        key: "directPurchaseInvoices",
        href: "/invoices/direct-purchase-inv",
        enabled: true,
        permission: "direct_purchase_invoices.view",
      },
      {
        key: "proPurchaseInvoices",
        href: "/invoices/pro-purchase-inv",
        enabled: true,
        permission: "pro_purchase_invoices.view",
      },
    ],
  },
  {
    key: "payments",
    icon: ClipboardList,
    enabled: true,
    permission: "payments.view",
    children: [
      { key: "pettyCashRequests", href: "/payments/petty-cash-requests", enabled: true },
      { key: "advanceRequests", href: "/payments/advance-requests", enabled: true },
      { key: "cashRequests", href: "/payments/cash-requests", enabled: true },
      { key: "cashClearances", href: "/payments/cash-clearances", enabled: true },
      {
        key: "advanceLiquidations",
        href: "/payments/advance-liquidations",
        enabled: true,
      },
    ],
  },
  {
    key: "organization",
    icon: Building2,
    enabled: true,
    children: [
      { key: "campuses", href: "/organization/campuses", enabled: true, permission: "campuses.view" },
      { key: "divisions", href: "/organization/divisions", enabled: true, permission: "divisions.view" },
      { key: "departments", href: "/organization/departments", enabled: true, permission: "departments.view" },
    ],
  },
  {
    key: "userMgt",
    icon: Users,
    enabled: true,
    children: [
      { key: "users", href: "/users", enabled: true, permission: "users.view" },
      {
        key: "employeeProfiles",
        href: "/users/employee-profiles",
        enabled: true,
        permission: "users.view",
      },
      { key: "roles", href: "/users/roles", enabled: true, permission: "roles.view" },
    ],
  },
  { key: "suppliers", href: "#", icon: Store, enabled: false },
  { key: "requisitions", href: "#", icon: ClipboardList, enabled: false },
  { key: "approvals", href: "/approvals", icon: FileCheck2, enabled: true, permission: "approvals.view" },
  { key: "telegram", href: "/telegram", icon: Send, enabled: true, permission: "telegram.view" },
  {
    key: "reports",
    icon: BarChart3,
    enabled: true,
    permission: "reports.view",
    children: [
      { key: "reportsOverview", href: "/reports", enabled: true },
      { key: "reportsPettyCash", href: "/reports/petty-cash", enabled: true },
      { key: "reportsAdvance", href: "/reports/advance", enabled: true },
      { key: "reportsCredit", href: "/reports/credit", enabled: true },
    ],
  },
  { key: "settings", href: "/settings", icon: Settings, enabled: true, permission: "settings.view" },
];

function useApprovalsInboxCount(enabled: boolean): number | null {
  const query = useQuery({
    queryKey: ["approvals", "inbox", "count"],
    queryFn: async () =>
      unwrap<{ count: number }>(
        await approvalsInboxCount(undefined, withAuth())
      ),
    staleTime: 30_000,
    enabled,
  });

  return query.data?.count ?? null;
}

/**
 * Drops entries the signed-in user cannot view (`permission` omitted =
 * always visible) and groups left with no visible child. Hides until `me`
 * resolves — same as the feature pages' `permissions.includes(...)` checks.
 */
function visibleNavItems(items: NavItem[], permissions: string[]): NavItem[] {
  const can = (permission?: string) =>
    permission === undefined || permissions.includes(permission);

  return items
    .map((item) =>
      item.children
        ? {
            ...item,
            children: item.children.filter((child) => can(child.permission)),
          }
        : item
    )
    .filter((item) => can(item.permission) && (!item.children || item.children.length > 0));
}

function isPathActive(href: string, pathname: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

/**
 * The most specific matching child wins: `/products/categories` highlights
 * only "Categories", while `/products/create` still lights up "Products".
 */
function findActiveChild(children: NavChild[] | undefined, pathname: string) {
  return (children ?? [])
    .filter((child) => child.enabled && isPathActive(child.href, pathname))
    .reduce<NavChild | undefined>(
      (best, child) =>
        !best || child.href.length > best.href.length ? child : best,
      undefined
    );
}

function NavGroup({ item }: { item: NavItem }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const { state, toggleSidebar } = useSidebar();
  const activeChild = findActiveChild(item.children, pathname);
  const active = item.enabled && activeChild !== undefined;
  const [open, setOpen] = React.useState(active);
  const [wasActive, setWasActive] = React.useState(active);

  if (active !== wasActive) {
    setWasActive(active);
    if (active) setOpen(true);
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (state === "collapsed") {
      setOpen(true);
      toggleSidebar();
      return;
    }
    setOpen(nextOpen);
  };

  if (!item.enabled) {
    return null;
  }

  return (
    <SidebarMenuItem>
      <Collapsible.Root open={open} onOpenChange={handleOpenChange}>
        <Collapsible.Trigger
          render={<SidebarMenuButton isActive={active} tooltip={t(item.key)} />}
        >
          <item.icon />
          <span>{t(item.key)}</span>
          <ChevronRight
            className={
              open
                ? "ml-auto size-4 shrink-0 rotate-90 transition-transform duration-200"
                : "ml-auto size-4 shrink-0 transition-transform duration-200"
            }
          />
        </Collapsible.Trigger>
        <Collapsible.Panel>
          <SidebarMenuSub>
            {(item.children ?? [])
              .filter((child) => child.enabled)
              .map((child) => (
                <SidebarMenuSubItem key={child.key}>
                  <SidebarMenuSubButton
                    render={<Link href={child.href} />}
                    isActive={activeChild?.href === child.href}
                  >
                    <span>{t(child.key)}</span>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              ))}
          </SidebarMenuSub>
        </Collapsible.Panel>
      </Collapsible.Root>
    </SidebarMenuItem>
  );
}

function NavLinkItem({
  item,
  badge,
}: {
  item: NavItem;
  badge?: number | null;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const href = item.href ?? "#";
  const active = item.enabled && isPathActive(href, pathname);

  if (!item.enabled) {
    return null;
  }

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        render={<Link href={href} />}
        isActive={active}
        tooltip={t(item.key)}
      >
        <item.icon />
        <span>{t(item.key)}</span>
        {badge != null && badge > 0 ? (
          <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground group-data-[collapsible=icon]:hidden">
            {badge > 99 ? "99+" : badge}
          </span>
        ) : null}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

export function AppSidebar() {
  const meQuery = useMe();
  const permissions = (meQuery.data?.permissions ?? []) as string[];
  const canApprovals = permissions.includes("approvals.view");
  const approvalsCount = useApprovalsInboxCount(canApprovals);
  const entity = useEntity();
  const logo = entity.data?.logo ?? null;
  const visibleNav = visibleNavItems(navItems, permissions);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="Procurement"
              render={<Link href="/" />}
              className="h-14! gap-3! group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2!"
            >
              {logo ? (
                <div className="flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-background group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:rounded-none">
                  <img src={logo} alt="" className="size-full object-contain" />
                </div>
              ) : (
                <div className="flex h-10 w-16 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:rounded-none group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:text-sidebar-foreground">
                  <ClipboardList className="size-6! group-data-[collapsible=icon]:size-4!" />
                </div>
              )}
              <span className="text-lg! font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
                Procurement
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleNav.map((item) =>
                item.children ? (
                  <NavGroup key={item.key} item={item} />
                ) : (
                  <NavLinkItem
                    key={item.key}
                    item={item}
                    badge={item.key === "approvals" ? approvalsCount : null}
                  />
                )
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
