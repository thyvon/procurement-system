"use client"

import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { RequiredMark } from "@/components/required-mark"
import { DatePicker } from "@/components/ui/date-picker"
import { unwrap, unwrapWithMeta, withAuth } from "@/lib/api-client"
import {
  epurchasePosLinesPeriodUpdate,
  epurchasePosPeriodUpdate,
} from "@/lib/api/epurchase-po-period/epurchase-po-period"
import {
  epurchasePrsLinesPeriodUpdate,
  epurchasePrsPeriodUpdate,
} from "@/lib/api/epurchase-pr-period/epurchase-pr-period"
import { epurchasePeriodAlertUsersIndex } from "@/lib/api/epurchase-period-alert-user/epurchase-period-alert-user"
import type { UpdateEPurchasePeriodRequest } from "@/lib/api/model/updateEPurchasePeriodRequest"
import { MultiSelectCombobox } from "@/features/products/components/multi-select-combobox"
import { type EPurchasePeriod } from "../period"

type EPurchasePeriodAlertUser = {
  id: number
  name: string
  telegramChatId: number
}

type PeriodForm = {
  from: Date | undefined
  to: Date | undefined
  description: string
  /** Telegram chat ids as strings (MultiSelectCombobox works on string ids). */
  telegramIds: string[]
}

function emptyForm(period: EPurchasePeriod | null): PeriodForm {
  // Parse as local midnight: toDateInput() reads local getters, so a plain
  // `new Date("YYYY-MM-DD")` (UTC) could round-trip to the wrong day.
  return {
    from: period?.periodFrom ? new Date(`${period.periodFrom}T00:00:00`) : undefined,
    to: period?.periodTo ? new Date(`${period.periodTo}T00:00:00`) : undefined,
    description: period?.description ?? "",
    telegramIds: (period?.telegramIds ?? []).map(String),
  }
}

function toDateInput(date: Date): string {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, "0")
  const day = `${date.getDate()}`.padStart(2, "0")
  return `${year}-${month}-${day}`
}

const labelClass = "w-28 shrink-0 text-left after:ml-1 after:content-[':']"

interface PeriodDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  docType: "pr" | "po";
  docId: number;
  /** Upstream line id; omit for the document-level period. */
  lineId?: number;
  /**
   * Human PR/PO number the caller knows; stored on the ledger row so the
   * tracking list can show it instead of the upstream id. Omit when the
   * caller has no header (the API keeps any previously stored ref).
   */
  docRef?: string | null;
  /**
   * Requester (PR) or preparer (PO) name from the upstream header; stored
   * on the ledger row for the tracking list. Omit when the caller has no
   * header (the API keeps any previously stored name).
   */
  requester?: string | null;
  value: EPurchasePeriod | null;
}

/**
 * One dialog for both the document-level and line-level period rows of the
 * local ledger: the docType/lineId pair picks the PUT endpoint, the current
 * `value` seeds the pickers.
 */
export function PeriodDialog({
  open,
  onOpenChange,
  docType,
  docId,
  lineId,
  docRef,
  requester,
  value,
}: PeriodDialogProps) {
  const t = useTranslations("epurchase.period")
  const qc = useQueryClient()
  // Mounted per open (the callers conditionally render + key), so the
  // initializer always seeds from the row being edited.
  const [form, setForm] = useState<PeriodForm>(() => emptyForm(value))

  const alertUsersQuery = useQuery({
    queryKey: ["epurchasePeriodAlertUsers"],
    queryFn: async (): Promise<EPurchasePeriodAlertUser[]> => {
      const response = await epurchasePeriodAlertUsersIndex(withAuth())
      return unwrapWithMeta<EPurchasePeriodAlertUser[]>(response).data
    },
    retry: false,
  })

  const patch = (changes: Partial<PeriodForm>) =>
    setForm((current) => ({ ...current, ...changes }))

  // UX-only gate: the API's 422 is the source of truth.
  const canSubmit =
    form.from != null &&
    form.to != null &&
    form.to.getTime() >= form.from.getTime()

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: UpdateEPurchasePeriodRequest = {
        period_from: form.from ? toDateInput(form.from) : "",
        period_to: form.to ? toDateInput(form.to) : "",
        // Always sent: an empty note/clearing the recipients is a real save.
        description: form.description.trim() || null,
        telegram_ids: form.telegramIds.map(Number),
        ...(docRef ? { doc_ref: docRef } : {}),
        ...(requester ? { requester } : {}),
      }

      if (docType === "pr") {
        unwrap(
          lineId !== undefined
            ? await epurchasePrsLinesPeriodUpdate(
                String(docId),
                String(lineId),
                payload,
                withAuth(),
              )
            : await epurchasePrsPeriodUpdate(String(docId), payload, withAuth()),
        )
      } else {
        unwrap(
          lineId !== undefined
            ? await epurchasePosLinesPeriodUpdate(
                String(docId),
                String(lineId),
                payload,
                withAuth(),
              )
            : await epurchasePosPeriodUpdate(String(docId), payload, withAuth()),
        )
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["epurchasePeriods"] })
      qc.invalidateQueries({
        queryKey: docType === "pr" ? ["epurchasePrs"] : ["epurchasePos"],
      })
      toast.success(t("saved"))
      onOpenChange(false)
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{lineId !== undefined ? t("editLine") : t("edit")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Label className={labelClass}>
              {t("from")} <RequiredMark />
            </Label>
            <DatePicker
              value={form.from}
              onChange={(date) => patch({ from: date })}
              placeholder={t("from")}
              className="flex-1"
            />
          </div>
          <div className="flex items-center gap-3">
            <Label className={labelClass}>
              {t("to")} <RequiredMark />
            </Label>
            <DatePicker
              value={form.to}
              onChange={(date) => patch({ to: date })}
              placeholder={t("to")}
              className="flex-1"
            />
          </div>
          <div className="flex items-start gap-3">
            <Label className={`${labelClass} pt-2`}>{t("note")}</Label>
            <Textarea
              value={form.description}
              onChange={(event) => patch({ description: event.target.value })}
              placeholder={t("notePlaceholder")}
              rows={3}
              className="flex-1"
            />
          </div>
          <div className="flex items-center gap-3">
            <Label className={labelClass}>{t("alertTargets")}</Label>
            <MultiSelectCombobox
              options={(alertUsersQuery.data ?? []).map((user) => ({
                id: String(user.telegramChatId),
                label: user.name,
              }))}
              value={form.telegramIds}
              onValueChange={(ids) => patch({ telegramIds: ids })}
              placeholder={t("selectAlertTargets")}
              emptyMessage={t("noAlertTargets")}
              className="flex-1"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saveMutation.isPending}
          >
            {t("cancel")}
          </Button>
          <Button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || !canSubmit}
          >
            {saveMutation.isPending ? t("saving") : t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
