import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "convex/react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { isOpenAt } from "@/convex/lib/hours";
import { MAX_QUANTITY } from "@/convex/lib/pricing";
import { posthog } from "@/lib/analytics";
import { haptics } from "@/lib/haptics";
import { forgetMissing, isPending, useOrderAttempts } from "@/lib/order-attempt";
import { prepayProblem } from "@/lib/payment";
import { showToast } from "@/lib/toast";

export type CartSelection = { groupKey: string; optionKeys: string[] };

export type CartShop = { id: Id<"shops">; name: string };

export type CartLine = {
  key: string;
  shop: CartShop;
  productId: Id<"products">;
  name: string;
  optionsLabel: string;
  selections: CartSelection[];
  note?: string;
  unitPrice: number;
  quantity: number;
};

type CartState = {
  lines: CartLine[];
  note: string;
  setNote: (note: string) => void;
  add: (line: Omit<CartLine, "key">) => void;
  setQuantity: (key: string, quantity: number) => void;
  clear: () => void;
};

function lineKey(productId: string, selections: CartSelection[], note = "") {
  const normalized = selections
    .map((s) => `${s.groupKey}:${[...s.optionKeys].sort().join(",")}`)
    .sort()
    .join("|");
  return note ? `${productId}#${normalized}#${note}` : `${productId}#${normalized}`;
}

type SingleShopCart = { shop: CartShop | null; lines: Omit<CartLine, "shop">[] };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSingleShopCart(state: unknown): state is SingleShopCart {
  if (!isObject(state) || !Array.isArray(state.lines)) return false;
  const shop = state.shop;
  return (
    (shop === null || (isObject(shop) && typeof shop.id === "string" && typeof shop.name === "string")) &&
    state.lines.every(
      (l: unknown) =>
        isObject(l) &&
        typeof l.key === "string" &&
        typeof l.productId === "string" &&
        typeof l.name === "string" &&
        typeof l.optionsLabel === "string" &&
        Array.isArray(l.selections) &&
        typeof l.unitPrice === "number" &&
        typeof l.quantity === "number",
    )
  );
}

export function cartIsWaiting() {
  if (!isPending(useOrderAttempts.getState().cart)) return false;
  showToast({ message: "السلة مقفولة لحد ما نتأكد من طلبك", icon: "time" });
  return true;
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      note: "",
      setNote: (note) => {
        if (cartIsWaiting()) return;
        forgetMissing("cart");
        set({ note });
      },
      add: (line) => {
        if (cartIsWaiting()) return;
        forgetMissing("cart");
        set((state) => {
          const key = lineKey(line.productId, line.selections, line.note);
          const existing = state.lines.find((l) => l.key === key);
          return {
            note: state.lines.length > 0 ? state.note : "",
            lines: existing
              ? state.lines.map((l) =>
                  l.key === key ? { ...l, quantity: Math.min(MAX_QUANTITY, l.quantity + line.quantity) } : l,
                )
              : [...state.lines, { ...line, key }],
          };
        });
        posthog?.capture("dish added to cart", {
          shop_id: line.shop.id,
          shop_name: line.shop.name,
          dish_id: line.productId,
          dish_name: line.name,
          unit_price: line.unitPrice,
          quantity: line.quantity,
        });
      },
      setQuantity: (key, quantity) => {
        if (cartIsWaiting()) return;
        forgetMissing("cart");
        set((state) => ({
          lines:
            quantity <= 0
              ? state.lines.filter((l) => l.key !== key)
              : state.lines.map((l) => (l.key === key ? { ...l, quantity: Math.min(MAX_QUANTITY, quantity) } : l)),
        }));
      },
      clear: () => {
        useOrderAttempts.setState({ cart: null });
        set({ lines: [], note: "" });
      },
    }),
    {
      name: "cart",
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ lines, note }) => ({ lines, note }),
      migrate: (persisted) => {
        if (!isSingleShopCart(persisted) || persisted.shop === null) return { lines: [] };
        const shop = persisted.shop;
        return { lines: persisted.lines.map((line) => ({ ...line, shop })) };
      },
    },
  ),
);

export function cartSubtotal(lines: CartLine[]) {
  return lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
}

export function cartShops(lines: CartLine[]) {
  const groups = new Map<Id<"shops">, { shop: CartShop; lines: { line: CartLine; quoteIndex: number }[] }>();
  lines.forEach((line, quoteIndex) => {
    const group = groups.get(line.shop.id) ?? { shop: line.shop, lines: [] };
    group.lines.push({ line, quoteIndex });
    groups.set(line.shop.id, group);
  });
  return [...groups.values()];
}

// Saved unit prices can go stale; the cart and checkout show the server's current prices.
export function useCartQuote() {
  const lines = useCart((s) => s.lines);
  return useQuery(
    api.orders.quote,
    lines.length > 0
      ? { items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, selections: l.selections })) }
      : "skip",
  );
}

export function cartCount(lines: CartLine[]) {
  return lines.reduce((sum, l) => sum + l.quantity, 0);
}

// Why the cart can't be ordered right now, or null when it can.
type QuotedShop = Extract<ReturnType<typeof useCartQuote>, { kind: "ok" }>["shops"][number];

export function shopUnavailable(shop: QuotedShop, now: number) {
  if (shop.paused) return "واقف استقبال طلبات مؤقتاً";
  if (!isOpenAt(shop.hours, now)) return "مقفول دلوقتي";
  return null;
}

export function pricedLines(quote: ReturnType<typeof useCartQuote>) {
  return quote?.kind === "invalid" ? quote.rest : quote;
}

export function cartProblem(quote: ReturnType<typeof useCartQuote>, now: number) {
  if (quote === undefined) return null;
  if (quote.kind === "invalid") return quote.message;
  if (quote.deliveryPaused) return "التوصيل واقف دلوقتي، جرب كمان شوية";
  for (const shop of quote.shops) {
    const reason = shopUnavailable(shop, now);
    if (reason) return `${shop.name} ${reason}، شيل أصنافه أو ${shop.paused ? "جرب كمان شوية" : "اطلب لما يفتح"}`;
  }
  return prepayProblem(quote.payment, quote.shops);
}

export const OVER_LIMIT = `أقصى كمية من الصنف ${MAX_QUANTITY}`;

export function goesOverLimit(line: Omit<CartLine, "key">) {
  const key = lineKey(line.productId, line.selections, line.note);
  const inCart = useCart.getState().lines.find((l) => l.key === key)?.quantity ?? 0;
  return inCart + line.quantity > MAX_QUANTITY;
}

export function addToCart(line: Omit<CartLine, "key">) {
  if (cartIsWaiting()) return false;
  haptics.tap();
  const overLimit = goesOverLimit(line);
  useCart.getState().add(line);
  if (overLimit) showToast({ message: OVER_LIMIT, icon: "alert-circle" });
  return true;
}

export function usePlainLine(productId: Id<"products">) {
  return useCart((s) => s.lines.find((l) => l.productId === productId && l.selections.length === 0 && !l.note));
}
