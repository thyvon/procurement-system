"use client";

import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { RouteProgressBar } from "@/components/layout/route-progress-bar";
import { installAuthRefresh } from "@/lib/auth/refresh";
import { requiresEPurchaseLogin } from "@/features/epurchase/components/login-required";
import { SessionExpiredDialog } from "@/features/epurchase/components/session-expired-dialog";
import { timeZone } from "@/i18n/config";
import { useNumberSettingsSync } from "@/hooks/use-number-settings";

// Module scope (not an effect): runs before any component mounts, so even
// the first request of a page load is covered by the 401 replay.
installAuthRefresh();

// Must render INSIDE QueryClientProvider — useQuery in the Providers body
// itself would run above the provider and throw "No QueryClient set".
// Pushes Settings → Display into the number-settings store that
// formatMoney/formatQty read (no-op with no token).
function NumberSettingsSync() {
  useNumberSettingsSync();
  return null;
}

export default function Providers({
  children,
  locale,
  messages,
}: {
  children: React.ReactNode;
  locale: string;
  messages: Record<string, unknown>;
}) {
  const [epurchaseSessionExpired, setEPurchaseSessionExpired] =
    useState(false);
  // 401 EPurchaseSessionExpired from any request opens the global relogin
  // dialog — it also covers the pickers, which swallow their own errors.
  // The /login guard keeps a late-firing fetch from reopening the dialog
  // after the user already left (same guard as refresh.ts endSession).
  const openSessionExpiredDialog = (error: unknown): boolean => {
    if (!requiresEPurchaseLogin(error)) return false;
    if (!window.location.pathname.startsWith("/login")) {
      setEPurchaseSessionExpired(true);
    }
    return true;
  };
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, refetchOnWindowFocus: false },
        },
        queryCache: new QueryCache({
          onError: (error) => {
            openSessionExpiredDialog(error);
          },
        }),
        mutationCache: new MutationCache({
          onError: (error, _variables, _context, mutation) => {
            if (openSessionExpiredDialog(error)) return;
            const meta = mutation.options.meta as { silent?: boolean } | undefined;
            if (meta?.silent) return;
            toast.error(error instanceof Error && error.message ? error.message : "Request failed.");
          },
        }),
      }),
  );

  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone={timeZone}>
      <QueryClientProvider client={queryClient}>
        <RouteProgressBar />
        <NumberSettingsSync />
        {children}
        <Toaster position="top-right" />
        <SessionExpiredDialog
          open={epurchaseSessionExpired}
          onOpenChange={setEPurchaseSessionExpired}
        />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
}
