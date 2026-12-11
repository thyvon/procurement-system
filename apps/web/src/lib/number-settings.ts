export type NumberSettings = {
  moneyDecimalPlaces: number | null;
  qtyDecimalPlaces: number | null;
};

// Module-level store read synchronously by formatMoney/formatQty, pushed by
// the use-number-settings sync hook. null means "keep the legacy rendering"
// (money: KHR 0 / USD 2 digits; qty: the raw API number).
let settings: NumberSettings = {
  moneyDecimalPlaces: null,
  qtyDecimalPlaces: null,
};

const listeners = new Set<() => void>();

export function getNumberSettings(): NumberSettings {
  return settings;
}

export function setNumberSettings(next: NumberSettings): void {
  settings = next;
  listeners.forEach((listener) => listener());
}

export function subscribeNumberSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
