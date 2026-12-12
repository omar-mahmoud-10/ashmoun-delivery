import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { isMoneyPending, type OrderPayment } from "./payment";

function shopsOf(order: Doc<"orders">) {
  if (order.shops) return order.shops;
  if (order.shopId !== undefined && order.shopName !== undefined) {
    return [{ shopId: order.shopId, name: order.shopName, ...(order.rating === undefined ? {} : { rating: order.rating }) }];
  }
  throw new Error(`Order ${order._id} has no shops`);
}

function paymentOf({ payment }: Doc<"orders">): OrderPayment {
  return payment === "cod" ? { timing: "door", method: "cash" } : payment;
}

/**
 * Reads an order in its current shape, also when it was placed before orders could hold several shops or be paid by transfer.
 * A one-shop order also carries `shopId`, `shopName` and `rating` for app builds from before then.
 */
export function normalizeOrder(order: Doc<"orders">) {
  const { shopId: _shopId, shopName: _shopName, rating: _rating, shops: _shops, ...rest } = order;
  const shops = shopsOf(order);
  const [only] = shops.length === 1 ? shops : [];
  return {
    ...rest,
    ...(only && { shopId: only.shopId, shopName: only.name, ...(only.rating !== undefined && { rating: only.rating }) }),
    shops,
    removedShops: order.removedShops ?? [],
    extraShopFee: order.extraShopFee ?? 0,
    payment: paymentOf(order),
    items: order.items.map((item) => ({ ...item, shopId: item.shopId ?? shops[0].shopId })),
  };
}

type OrderChange = Partial<Omit<Doc<"orders">, "_id" | "_creationTime" | "moneyPending">>;

export async function updateOrder(ctx: MutationCtx, order: Doc<"orders">, change: OrderChange) {
  const moneyPending = isMoneyPending(normalizeOrder({ ...order, ...change }));
  await ctx.db.patch(order._id, { ...change, moneyPending });
}

export type Order = ReturnType<typeof normalizeOrder>;

export function shopNames(shops: { name: string }[]) {
  return shops.map((s) => s.name).join(" + ");
}

export function itemsByShop(order: Pick<Order, "shops" | "items">) {
  return order.shops.map((shop) => ({ shop, items: order.items.filter((i) => i.shopId === shop.shopId) }));
}
