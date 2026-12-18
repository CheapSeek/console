import type { PriceId } from "./api";

export type CheckoutReturn =
  | { kind: "top-up"; id: string }
  | {
      kind: "membership";
      priceId: PriceId;
      previousEnd: string | null;
      startedAt: number;
    };

const key = (accountId: string) => `cheapseek-checkout:${accountId}`;

export function readCheckout(accountId: string): CheckoutReturn | null {
  try {
    return JSON.parse(
      sessionStorage.getItem(key(accountId)) ?? "null",
    ) as CheckoutReturn | null;
  } catch {
    return null;
  }
}

export function rememberCheckout(
  accountId: string,
  checkout: CheckoutReturn | null,
) {
  try {
    if (checkout)
      sessionStorage.setItem(key(accountId), JSON.stringify(checkout));
    else sessionStorage.removeItem(key(accountId));
  } catch {
    /* History still recovers payments without browser storage. */
  }
}

export function openCheckout(
  url: string,
  demo: boolean,
  beforeOpen?: () => void,
) {
  const next = new URL(url, location.origin);
  if (
    demo
      ? next.origin !== location.origin
      : !url.startsWith("https://") || next.protocol !== "https:"
  ) {
    throw new Error("Checkout returned an invalid address.");
  }
  beforeOpen?.();
  location.assign(next.href);
}

export function checkoutAttempt(
  attempts: Map<string | number, string>,
  selection: string | number,
) {
  const id = attempts.get(selection) ?? crypto.randomUUID();
  attempts.set(selection, id);
  return id;
}
