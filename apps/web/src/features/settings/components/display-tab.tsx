"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  systemSettingsIndex,
  systemSettingsUpdate,
} from "@/lib/api/system-setting/system-setting";
import type { UpdateSystemSettingRequest } from "@/lib/api/model";
import { unwrap, withAuth } from "@/lib/api-client";
import { useMe } from "@/hooks/use-me";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

type SettingItem = {
  key: string;
  label: string;
  type: "string" | "url" | "integer" | "boolean";
  secret: boolean;
  env: string;
  configured: boolean;
  value: string | number | boolean | null;
  min: number | null;
  max: number | null;
};

type SettingsGroup = {
  group: string;
  label: string;
  items: SettingItem[];
};

type SettingValue = string | number | boolean | null;

/**
 * Scramble types `UpdateSystemSettingRequest.values` as `string[]` although
 * the payload is a key→value record (same generator quirk class as
 * TocaEntryResource.users) — cast locally at the call site, never edit the
 * generated contract.
 */
const asRequest = (
  values: Record<string, SettingValue>
): UpdateSystemSettingRequest =>
  ({ values }) as unknown as UpdateSystemSettingRequest;

const asText = (value: SettingItem["value"]): string =>
  value === null || value === undefined ? "" : String(value);

export function DisplayTab() {
  const t = useTranslations("settings.display");
  const qc = useQueryClient();
  const meQuery = useMe();
  const permissions = (meQuery.data?.permissions ?? []) as string[];
  const canManage = permissions.includes("settings.manage");

  const query = useQuery({
    queryKey: ["systemSettings", "display"],
    queryFn: async () =>
      unwrap<SettingsGroup>(await systemSettingsIndex("display", withAuth())),
  });

  // Only user edits are stored; on save the drafts are cleared so the
  // refetched server payload becomes the form again without effect-driven
  // state sync.
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const items = query.data?.items;

  const collectChanges = (): Record<string, SettingValue> => {
    const values: Record<string, SettingValue> = {};
    if (!items) return values;

    for (const item of items) {
      const current = drafts[item.key] ?? asText(item.value);
      const original = asText(item.value);
      if (current === original) continue;

      // Empty input means "clear the override" so the environment value
      // applies again; the API treats null exactly that way.
      values[item.key] =
        current === ""
          ? null
          : item.type === "integer"
            ? Number(current)
            : current;
    }

    return values;
  };

  const hasChanges = Object.keys(collectChanges()).length > 0;

  const saveMutation = useMutation({
    mutationFn: async (values: Record<string, SettingValue>) =>
      unwrap<SettingsGroup>(
        await systemSettingsUpdate("display", asRequest(values), withAuth())
      ),
    onSuccess: () => {
      setDrafts({});
      qc.invalidateQueries({ queryKey: ["systemSettings", "display"] });
      toast.success(t("saved"));
    },
  });

  if (query.isPending) {
    return (
      <Card size="sm" className="max-w-2xl">
        <CardHeader>
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-72" />
        </CardHeader>
        <CardContent className="space-y-5">
          {[1, 2].map((line) => (
            <div key={line} className="space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-9 w-full" />
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  if (query.isError) {
    return (
      <div className="max-w-2xl rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        {query.error instanceof Error && query.error.message
          ? query.error.message
          : t("loadFailed")}
      </div>
    );
  }

  return (
    <Card size="sm" className="max-w-2xl">
      <CardHeader>
        <CardTitle>{t("cardTitle")}</CardTitle>
        <CardDescription>{t("cardDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {items?.map((item) => (
          <div key={item.key} className="space-y-2">
            <Label htmlFor={`setting-${item.key}`}>{item.label}</Label>

            <Input
              id={`setting-${item.key}`}
              type={item.type === "integer" ? "number" : "text"}
              min={item.min ?? undefined}
              max={item.max ?? undefined}
              value={drafts[item.key] ?? asText(item.value)}
              disabled={!canManage}
              onChange={(e) =>
                setDrafts((d) => ({ ...d, [item.key]: e.target.value }))
              }
            />

            <p className="text-xs text-muted-foreground">
              {item.type === "integer"
                ? t("rangeHint", {
                    min: String(item.min ?? 0),
                    max: String(item.max ?? 0),
                    env: item.env,
                  })
                : item.configured
                  ? t("overriddenHint", { env: item.env })
                  : t("envFallbackHint", { env: item.env })}
            </p>
          </div>
        ))}

        {canManage ? (
          <div className="flex justify-end border-t border-border pt-4">
            <Button
              onClick={() => saveMutation.mutate(collectChanges())}
              disabled={saveMutation.isPending || !hasChanges}
            >
              {saveMutation.isPending ? t("saving") : t("save")}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
