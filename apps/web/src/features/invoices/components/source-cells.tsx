"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Combobox as ComboboxNS } from "@base-ui/react/combobox";
import { unwrap, unwrapWithMeta, withAuth } from "@/lib/api-client";
import {
  epurchasePosIndex,
  epurchasePosShow,
} from "@/lib/api/epurchase-po/epurchase-po";
import {
  epurchasePrsIndex,
  epurchasePrsShow,
} from "@/lib/api/epurchase-pr/epurchase-pr";
import { epurchaseItemsIndex } from "@/lib/api/epurchase-item/epurchase-item";
import { Button } from "@/components/ui/button";
import { cellInputClass } from "@/components/line-items-table";
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import {
  requiresEPurchaseLogin,
  useSwitchEPurchaseAccount,
} from "@/features/epurchase/components/login-required";
import type {
  EPurchasePo,
  EPurchasePosPage,
} from "@/features/epurchase/epurchase-pos-page";
import type { EPurchasePoLine } from "@/features/epurchase/epurchase-pos-detail";
import type {
  EPurchasePr,
  EPurchasePrsPage,
} from "@/features/epurchase/epurchase-prs-page";
import type { EPurchasePrLine } from "@/features/epurchase/epurchase-pr-detail";
import { cn } from "@/lib/utils";
import {
  buildSourceDocOptions,
  prRemainingQty,
  qtyToText,
} from "../source-options";

/** The ePurchase source fields the cascade cells read on a line. */
export type SourceLineFields = {
  sourceType: "pr" | "po" | null;
  sourceHeaderId: number | null;
  sourceLineId: number | null;
  prRef: string | null;
  poRef: string | null;
  itemCode: string | null;
};

/** What a cascade cell may patch — a subset of the form's line shape. */
export type SourceLinePatch = Partial<
  SourceLineFields & {
    purpose: string;
    description: string;
    uom: string;
    campus: string;
    division: string;
    department: string;
    location: string;
    qty: string;
    unitPrice: string;
    discount: string;
  }
>;

/**
 * Reasons that mean the officer emptied a cell on purpose — the clear
 * button or deleting the text. base-ui also empties the input behind the
 * scenes (popup close restoring the selected label, Escape, …); those
 * resets must not touch the line.
 */
function isUserClear(eventDetails?: ComboboxNS.Root.ChangeEventDetails) {
  return (
    eventDetails?.reason === "clear-press" ||
    eventDetails?.reason === "input-change"
  );
}

/** What emptying a source cell patches: the whole row back to blank. */
function clearLinePatch(): SourceLinePatch {
  return {
    sourceType: null,
    sourceHeaderId: null,
    sourceLineId: null,
    prRef: null,
    poRef: null,
    itemCode: null,
    description: "",
    uom: "",
    campus: "",
    division: "",
    department: "",
    location: "",
    purpose: "",
    qty: "",
    unitPrice: "",
    discount: "",
  };
}

/**
 * What emptying the item code patches: everything the item pick filled,
 * but the PR/PO link (and its purpose) stays so another item can be
 * picked on the same document.
 */
function clearItemPatch(): SourceLinePatch {
  return {
    sourceLineId: null,
    itemCode: null,
    description: "",
    uom: "",
    campus: "",
    division: "",
    department: "",
    location: "",
    qty: "",
    unitPrice: "",
    discount: "",
  };
}

function useDebouncedValue(value: string, delayMs: number): string {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  // An empty query bypasses the delay so a reopened cell shows the full
  // list without waiting out the typing delay.
  return value === "" ? "" : debounced;
}

type SourcePopupQuery = {
  isError: boolean;
  isPending: boolean;
  isFetching: boolean;
  error: unknown;
};

/**
 * The rows a source dropdown shows around its options: the E-Purchase
 * session prompt, a load error, the loading state, or the empty state —
 * shared by the PR/PO and item code cells.
 */
function SourcePopupState({
  query,
  hasData,
  emptyText,
  children,
}: {
  query: SourcePopupQuery;
  hasData: boolean;
  emptyText: string;
  children: ReactNode;
}) {
  const t = useTranslations("invoices.form");
  const tLogin = useTranslations("epurchase.loginRequired");
  const switchAccount = useSwitchEPurchaseAccount();

  if (requiresEPurchaseLogin(query.error)) {
    return (
      <div className="flex flex-col items-center gap-2 p-3 text-center">
        <p className="text-xs text-muted-foreground">{tLogin("title")}</p>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => switchAccount.mutate()}
          disabled={switchAccount.isPending}
        >
          {tLogin("switchAccount")}
        </Button>
      </div>
    );
  }

  if (query.isError) {
    return (
      <p className="p-3 text-center text-xs text-destructive">
        {query.error instanceof Error && query.error.message
          ? query.error.message
          : t("sourceLoadFailed")}
      </p>
    );
  }

  if (query.isPending || (query.isFetching && !hasData)) {
    return (
      <p
        role="status"
        className="flex items-center justify-center gap-2 p-3 text-xs text-muted-foreground"
      >
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        {t("sourceLoading")}
      </p>
    );
  }

  if (!hasData) {
    return (
      <p className="p-3 text-center text-xs text-muted-foreground">
        {emptyText}
      </p>
    );
  }

  return <>{children}</>;
}

type SourceDocCellProps = {
  kind: "pr" | "po";
  line: SourceLineFields;
  onPatch: (changes: SourceLinePatch) => void;
};

/**
 * One line's PR or PO reference cell: a searchable combobox over the
 * ePurchase document list (same cache keys as the list pages). Picking a
 * document links the line (`sourceType` + `sourceHeaderId` + ref) and
 * clears the previous item selection; typing a value that matches no
 * document keeps it as a plain descriptive ref. Emptying the cell by hand
 * (clear button or deleting the text) wipes the whole row — its other
 * values came from the source pick. The PR cell is read-only while
 * the line is PO-linked — a PO line's PR ref comes from the source
 * document (its originating PR), not from officer input.
 */
export function SourceDocCell({ kind, line, onPatch }: SourceDocCellProps) {
  const t = useTranslations("invoices.form");

  const refText = kind === "pr" ? line.prRef : line.poRef;
  const linked = line.sourceType === kind && line.sourceHeaderId != null;
  const docId = linked ? String(line.sourceHeaderId) : null;
  const prLocked = kind === "pr" && line.sourceType === "po";
  // base-ui only renders the clear button while `value` is set, so a
  // descriptive ref typed by hand (no document linked) has to feed it
  // too — otherwise the cell holds text with no way to empty it.
  const cellValue = docId ?? (refText || null);

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim(), 300);

  // Keys and params mirror the ePurchase list pages exactly (page 1,
  // per_page 20) so the cells share their cache instead of refetching.
  const listQuery = useQuery({
    queryKey:
      kind === "pr"
        ? ["epurchasePrs", debouncedSearch, 0, 20]
        : ["epurchasePos", debouncedSearch, 0, 20],
    queryFn: async (): Promise<EPurchasePrsPage | EPurchasePosPage> => {
      if (kind === "pr") {
        const response = await epurchasePrsIndex(
          { search: debouncedSearch || undefined, page: 1, per_page: 20 },
          withAuth()
        );
        return unwrapWithMeta<EPurchasePr[]>(response) as EPurchasePrsPage;
      }
      const response = await epurchasePosIndex(
        { search: debouncedSearch || undefined, page: 1, per_page: 20 },
        withAuth()
      );
      return unwrapWithMeta<EPurchasePo[]>(response) as EPurchasePosPage;
    },
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const docs = useMemo(
    () => (listQuery.data?.data ?? []) as (EPurchasePr | EPurchasePo)[],
    [listQuery.data]
  );
  const options = useMemo(() => buildSourceDocOptions(docs), [docs]);
  const items = useMemo(
    () =>
      ComboboxNS.createItems(options, {
        getValue: (d) => d.value,
        getLabel: (d) => d.label,
      }),
    [options]
  );

  const clearPatch = (): SourceLinePatch => {
    const unlinks = line.sourceType === kind;
    return kind === "pr"
      ? {
          prRef: null,
          ...(unlinks
            ? {
                sourceType: null,
                sourceHeaderId: null,
                sourceLineId: null,
                itemCode: null,
              }
            : {}),
        }
      : {
          poRef: null,
          ...(unlinks
            ? {
                sourceType: null,
                sourceHeaderId: null,
                sourceLineId: null,
                itemCode: null,
              }
            : {}),
        };
  };

  const handleInputValueChange = (
    next: unknown,
    eventDetails?: ComboboxNS.Root.ChangeEventDetails,
  ) => {
    const text = String(next ?? "");
    setSearch(text);
    if (text.trim() === "") {
      // An officer-initiated clear wipes the whole row; base-ui's own
      // input resets (popup close, Escape) only drop the ref/unlink.
      onPatch(isUserClear(eventDetails) ? clearLinePatch() : clearPatch());
      return;
    }
    onPatch(kind === "pr" ? { prRef: text } : { poRef: text });
  };

  const handleValueChange = (next: unknown) => {
    // Clearing is driven by the input handler above; an unexpected null
    // (e.g. on mount) must never unlink a hydrated line.
    if (next == null) return;
    const option = options.find((d) => d.value === String(next));
    if (!option) return;
    setSearch("");
    // Picking a document replaces any previous link: the item selection
    // belongs to the new document, and the other side's ref is cleared.
    onPatch(
      kind === "pr"
        ? {
            sourceType: "pr",
            sourceHeaderId: Number(option.value),
            sourceLineId: null,
            itemCode: null,
            prRef: option.label,
            poRef: null,
            purpose: option.purpose,
          }
        : {
            sourceType: "po",
            sourceHeaderId: Number(option.value),
            sourceLineId: null,
            itemCode: null,
            poRef: option.label,
            prRef: null,
            purpose: option.purpose,
          }
    );
  };

  return (
    <Combobox
      items={items}
      value={cellValue}
      inputValue={refText ?? ""}
      onInputValueChange={handleInputValueChange}
      onValueChange={handleValueChange}
      onOpenChange={(nextOpen) => {
        // Re-selecting starts from the full list: the label the last
        // pick left in the input must not keep filtering the options.
        if (nextOpen) setSearch("");
      }}
      filter={null}
      itemToStringLabel={(value) => {
        const option = options.find((d) => d.value === value);
        return option ? option.label : "";
      }}
    >
      <ComboboxInput
        placeholder={
          kind === "pr"
            ? t("sourceDocumentPlaceholderPr")
            : t("sourceDocumentPlaceholderPo")
        }
        aria-label={kind === "pr" ? t("prRef") : t("poRef")}
        showClear
        onFocus={(event) => {
          // With a document picked, the next keystroke should search for
          // a replacement instead of appending to the label.
          if (docId != null) event.currentTarget.select();
        }}
        disabled={prLocked}
        className={cn(
          cellInputClass,
          "[&_input]:text-xs [&_input]:placeholder:text-xs"
        )}
      />
      <ComboboxContent className="min-w-80">
        <SourcePopupState
          query={listQuery}
          hasData={docs.length > 0}
          emptyText={t("sourceDocumentEmpty")}
        >
          <ComboboxList>
            {(option) => (
              <ComboboxItem key={option.value} value={option.value}>
                <span className="flex min-w-0 flex-col">
                  <span className="font-mono text-xs">{option.label}</span>
                  {option.sub ? (
                    <span className="truncate text-[11px] text-muted-foreground">
                      {option.sub}
                    </span>
                  ) : null}
                </span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </SourcePopupState>
      </ComboboxContent>
    </Combobox>
  );
}

type SourceItemCellProps = {
  line: SourceLineFields;
  onPatch: (changes: SourceLinePatch) => void;
};

type CatalogItem = {
  code: string;
  description: string;
  uom: string;
};

/**
 * One line's item code cell: a combobox over the items of the PR/PO the
 * line is linked to (same detail cache key as the document detail pages).
 * Picking an item fills the line with the source snapshot exactly like the
 * picker dialog's "Add selected" does. Without a source document, typing
 * remains available so the officer can enter a manual item code while
 * keeping PR/PO refs descriptive.
 * Emptying the cell by hand (clear button or deleting the text) wipes the
 * row's item data but keeps the PR/PO link, so another item can be picked
 * on the same document.
 */
export function SourceItemCell({ line, onPatch }: SourceItemCellProps) {
  const t = useTranslations("invoices.form");

  const kind = line.sourceType;
  const headerId = line.sourceHeaderId;
  const linked = kind != null && headerId != null;

  const [search, setSearch] = useState("");
  const [inputValue, setInputValue] = useState(line.itemCode ?? "");
  const [prevItemCode, setPrevItemCode] = useState(line.itemCode);
  const [open, setOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search.trim(), 300);

  if (line.itemCode !== prevItemCode) {
    setPrevItemCode(line.itemCode);
    setInputValue(line.itemCode ?? "");
  }

  // Same rule as the document cells: without a source line the typed item
  // code is all there is, and it keeps the clear button rendered.
  const cellValue =
    line.sourceLineId != null ? String(line.sourceLineId) : inputValue || null;

  const detailQuery = useQuery({
    queryKey:
      kind === "pr"
        ? ["epurchasePrs", "detail", String(headerId ?? "")]
        : ["epurchasePos", "detail", String(headerId ?? "")],
    queryFn: async (): Promise<(EPurchasePrLine | EPurchasePoLine)[]> => {
      if (kind === "pr") {
        return unwrap<EPurchasePrLine[]>(
          await epurchasePrsShow(String(headerId!), undefined, withAuth())
        );
      }
      return unwrap<EPurchasePoLine[]>(
        await epurchasePosShow(String(headerId!), undefined, withAuth())
      );
    },
    enabled: linked && open,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  // The detail endpoint returns the whole document, so the search runs
  // client-side over item code and description. PR lines are held back
  // while they have no invoice-able remainder (ordered − cancelled −
  // already on POs).
  const docLines = useMemo(() => {
    const lines = detailQuery.data ?? [];
    const needle = search.trim().toLowerCase();
    return lines.filter((l) => {
      if (kind === "pr" && prRemainingQty(l as EPurchasePrLine) <= 0) {
        return false;
      }
      if (!needle) return true;
      return `${l.itemCode} ${l.description}`.toLowerCase().includes(needle);
    });
  }, [detailQuery.data, search, kind]);

  const sourceItemExactMatch = useMemo(() => {
    const needle = debouncedSearch.toLowerCase();
    if (!needle) return false;

    return docLines.some(
      (line) => line.itemCode.toLowerCase() === needle
    );
  }, [debouncedSearch, docLines]);

  const useCatalogFallback =
    linked &&
    detailQuery.isSuccess &&
    debouncedSearch !== "" &&
    !sourceItemExactMatch;

  const catalogQuery = useQuery({
    queryKey: ["epurchaseItems", "source-item", debouncedSearch],
    queryFn: async (): Promise<CatalogItem[]> => {
      const response = await epurchaseItemsIndex(
        {
          search: debouncedSearch,
          page: 1,
          per_page: 100,
        },
        withAuth()
      );
      const page = unwrapWithMeta<CatalogItem[]>(response) as {
        data: CatalogItem[];
      };
      return page.data;
    },
    enabled: useCatalogFallback,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const catalogItems = useMemo(
    () => catalogQuery.data ?? [],
    [catalogQuery.data]
  );

  const options = useMemo(
    () =>
      useCatalogFallback
        ? catalogItems.map((item) => ({
            value: item.code,
            label: item.code,
            sub: item.description,
          }))
        : docLines.map((l) => ({
            value: String(l.id),
            label: l.itemCode,
            sub:
              l.description ||
              ("poDescription" in l ? l.poDescription : "") ||
              "",
          })),
    [catalogItems, docLines, useCatalogFallback]
  );
  const items = useMemo(
    () =>
      ComboboxNS.createItems(options, {
        getValue: (d) => d.value,
        getLabel: (d) => d.label,
      }),
    [options]
  );

  const handleInputValueChange = (
    next: unknown,
    eventDetails?: ComboboxNS.Root.ChangeEventDetails,
  ) => {
    const text = String(next ?? "");
    if (text.trim() === "") {
      if (!isUserClear(eventDetails)) return;

      setInputValue("");
      setSearch("");
      // Same as the document cells: an officer-initiated clear wipes the
      // row's item data, but the PR/PO link stays (base-ui's own input
      // resets only drop the item link).
      onPatch(
        linked ? clearItemPatch() : { itemCode: null }
      );
      return;
    }
    setInputValue(text);
    setSearch(text);
    onPatch({ itemCode: text, sourceLineId: null });
  };

  const handleValueChange = (next: unknown) => {
    // Clearing is driven by the input handler above; an unexpected null
    // (e.g. on mount) must never drop a hydrated line's item link.
    if (next == null) return;
    if (useCatalogFallback) {
      const catalogItem = catalogItems.find((item) => item.code === next);
      if (!catalogItem) return;

      setSearch("");
      setInputValue(catalogItem.code);
      onPatch({
        sourceLineId: null,
        itemCode: catalogItem.code,
        description: catalogItem.description,
        uom: catalogItem.uom,
      });
      return;
    }

    const sourceLine = docLines.find((l) => String(l.id) === String(next));
    if (!sourceLine || kind == null) return;
    setSearch("");
    setInputValue(
      kind === "pr"
        ? (sourceLine as EPurchasePrLine).itemCode
        : (sourceLine as EPurchasePoLine).itemCode
    );
    if (kind === "pr") {
      const prLine = sourceLine as EPurchasePrLine;
      onPatch({
        sourceLineId: prLine.id,
        itemCode: prLine.itemCode,
        description:
          prLine.description || prLine.description3 || prLine.itemCode,
        uom: prLine.unitType,
        campus: prLine.campusCode,
        division: prLine.divisionCode,
        department: prLine.departmentCode,
        // Only the invoice-able remainder is left to order.
        qty: qtyToText(prRemainingQty(prLine)),
        unitPrice: prLine.unitPrice != null ? String(prLine.unitPrice) : "",
        discount: "",
        // PR lines carry no location — the officer fills it in, and an
        // already-typed value is left alone.
      });
      return;
    }
    const poLine = sourceLine as EPurchasePoLine;
    onPatch({
      sourceLineId: poLine.id,
      itemCode: poLine.itemCode,
      description:
        poLine.description || poLine.poDescription || poLine.itemCode,
      uom: poLine.unit,
      campus: poLine.campusCode,
      division: poLine.divisionCode,
      department: poLine.departmentCode,
      location: poLine.location,
      qty: poLine.qty != null ? String(poLine.qty) : "",
      unitPrice: poLine.unitCost != null ? String(poLine.unitCost) : "",
      discount: "",
      // PO lines carry their originating PR reference.
      prRef: poLine.prRefNum || null,
    });
  };

  return (
    <Combobox
      items={items}
      value={cellValue}
      inputValue={inputValue}
      onInputValueChange={handleInputValueChange}
      onValueChange={handleValueChange}
      onOpenChange={setOpen}
      filter={null}
      itemToStringLabel={(value) => {
        const option = options.find((d) => d.value === value);
        return option ? option.label : "";
      }}
    >
      <ComboboxInput
        placeholder={t("sourceItemPlaceholder")}
        aria-label={t("itemCode")}
        showClear
        onFocus={(event) => {
          // With an item picked, the next keystroke should search for a
          // replacement instead of appending to the code.
          if (line.sourceLineId != null) event.currentTarget.select();
        }}
        disabled={false}
        className={cn(
          cellInputClass,
          "[&_input]:text-xs [&_input]:placeholder:text-xs"
        )}
      />
      <ComboboxContent className="min-w-80">
        <SourcePopupState
          query={useCatalogFallback ? catalogQuery : detailQuery}
          hasData={
            useCatalogFallback
              ? catalogItems.length > 0
              : docLines.length > 0
          }
          emptyText={t("sourceItemEmpty")}
        >
          <ComboboxList>
            {(option) => (
              <ComboboxItem key={option.value} value={option.value}>
                <span className="flex min-w-0 flex-col">
                  <span className="font-mono text-xs">{option.label}</span>
                  {option.sub ? (
                    <span className="truncate text-[11px] text-muted-foreground">
                      {option.sub}
                    </span>
                  ) : null}
                </span>
              </ComboboxItem>
            )}
          </ComboboxList>
        </SourcePopupState>
      </ComboboxContent>
    </Combobox>
  );
}
