import type { Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { messageContent } from "../schema";

export const MAX_PHOTOS = 4;
export const MAX_TEXT = 1000;
export const MAX_VOICE_SECONDS = 120;
export const MIN_PURCHASES = 1;
export const MAX_PURCHASES = 50_000;

export type MessageContent = Infer<typeof messageContent>;

export function priceTotal(price: { purchases: number; deliveryFee: number }) {
  return Math.round((price.purchases + price.deliveryFee) * 100) / 100;
}

/** When a special order should reach the customer: unknown until the price is set, which is also when the driver leaves. */
export function specialOrderArrival({ status, history, price }: Pick<Doc<"specialOrders">, "status" | "history" | "price">) {
  if (status !== "with_driver" || price === undefined) return null;
  const leftAt = history.findLast((h) => h.status === "with_driver")?.at;
  return leftAt === undefined ? null : leftAt + price.etaMinutes * 60_000;
}
