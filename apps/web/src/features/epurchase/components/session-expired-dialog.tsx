"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { authLogout } from "@/lib/api/auth/auth";
import { skipWelcomeLoader } from "@/features/auth/welcome-loader";
import { authHeaders, clearTokens } from "@/lib/auth/token-store";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface SessionExpiredDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Global popup shown when any ePurchase proxy call fails with
 * 401 EPurchaseSessionExpired: tells the officer the company session
 * died and offers the one action that fixes it — sign out and log in
 * again from the E-Purchase tab of the login page.
 */
export function SessionExpiredDialog({
  open,
  onOpenChange,
}: SessionExpiredDialogProps) {
  const t = useTranslations("epurchase.sessionExpired");
  const router = useRouter();
  const queryClient = useQueryClient();

  const reloginMutation = useMutation({
    mutationFn: () => authLogout({ headers: authHeaders() }),
    onSettled: () => {
      // Close first: Providers lives in the root layout, so the dialog
      // state survives navigation to /login.
      onOpenChange(false);
      skipWelcomeLoader();
      clearTokens();
      queryClient.clear();
      router.push("/login?tab=company");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={reloginMutation.isPending}
          >
            {t("dismiss")}
          </Button>
          <Button
            onClick={() => reloginMutation.mutate()}
            disabled={reloginMutation.isPending}
          >
            {t("relogin")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
