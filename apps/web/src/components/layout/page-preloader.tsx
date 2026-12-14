"use client";

import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";

export function PagePreloader() {
  const t = useTranslations("common");

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3">
      <Loader2 className="size-6 animate-spin text-muted-foreground" />
      <p className="text-sm text-muted-foreground">{t("loading")}</p>
    </div>
  );
}
