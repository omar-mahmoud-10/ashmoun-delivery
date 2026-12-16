import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { captureOrderStatus } from "./analytics";
import { normalizeOrder } from "./orders";
import { isMoneyPending } from "./payment";

type OrderChange = Partial<Omit<Doc<"orders">, "_id" | "_creationTime" | "moneyPending">>;

export async function updateOrder(ctx: MutationCtx, order: Doc<"orders">, change: OrderChange) {
  const changed = normalizeOrder({ ...order, ...change });
  await ctx.db.patch(order._id, { ...change, moneyPending: isMoneyPending(changed) });
  if (changed.status !== order.status) await captureOrderStatus(ctx, changed);
}
