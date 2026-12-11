"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { systemSettingsIndex } from "@/lib/api/system-setting/system-setting";
import { unwrap, withAuth } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth/token-store";
import { setNumberSettings } from "@/lib/number-settings";

type SettingsGroup = {
  group: string;
  label: string;
  items: { key: string; value: number | string | boolean | null }[];
};

const itemDecimalPlaces = (
  items: SettingsGroup["items"],
  key: string,
): number | null => {
  const raw = items.find((item) => item.key === key)?.value;
  if (raw === null || raw === undefined || typeof raw === "boolean") {
    return null;
  }
  const parsed = Number(raw);
  return Number.isNaN(parsed) ? null : parsed;
};

/**
 * Loads Settings → Display once per page and pushes it into the module store
 * that formatMoney/formatQty read. Gated on a token so logged-out loads never
 * call the endpoint; retry:false so a 403 (no settings.view) silently keeps
 * the legacy defaults instead of toasting.
 */
export function useNumberSettingsSync(): void {
  const enabled = Boolean(getAccessToken());

  const query = useQuery({
    queryKey: ["systemSettings", "display"],
    queryFn: async () =>
      unwrap<SettingsGroup>(await systemSettingsIndex("display", withAuth())),
    enabled,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const group = query.data;

  useEffect(() => {
    if (!enabled) {
      setNumberSettings({ moneyDecimalPlaces: null, qtyDecimalPlaces: null });
      return;
    }
    if (!group) return;
    setNumberSettings({
      moneyDecimalPlaces: itemDecimalPlaces(group.items, "money_decimal_places"),
      qtyDecimalPlaces: itemDecimalPlaces(group.items, "qty_decimal_places"),
    });
  }, [enabled, group]);
}
