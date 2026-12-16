import { PostHog } from "@posthog/convex";
import { components } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { env, type MutationCtx } from "../_generated/server";
import type { Order } from "./orders";
import { priceTotal } from "./specialOrders";

const posthog = new PostHog(components.posthog);

async function captureStatus(
  ctx: MutationCtx,
  { _id, userId, status }: Pick<Order | Doc<"specialOrders">, "_id" | "userId" | "status">,
  details: { order_type: "cart" | "special"; total?: number; [property: string]: unknown },
) {
  if (!env.POSTHOG_PROJECT_TOKEN) return;
  await posthog.capture(ctx, {
    distinctId: userId,
    event: status === "created" ? "order placed" : "order status changed",
    disableGeoip: true,
    properties: { environment: env.POSTHOG_ENVIRONMENT ?? "unset", order_id: _id, status, ...details },
  });
}

export async function captureOrderStatus(ctx: MutationCtx, order: Pick<Order, "_id" | "userId" | "status" | "shops" | "items" | "subtotal" | "total" | "payment">) {
  await captureStatus(ctx, order, {
    order_type: "cart",
    shop_ids: order.shops.map((shop) => shop.shopId),
    shop_names: order.shops.map((shop) => shop.name),
    item_count: order.items.reduce((count, item) => count + item.quantity, 0),
    subtotal: order.subtotal,
    total: order.total,
    payment_method: order.payment.method,
    payment_timing: order.payment.timing,
  });
}

export async function captureSpecialOrderStatus(ctx: MutationCtx, order: Pick<Doc<"specialOrders">, "_id" | "userId" | "status" | "price">) {
  await captureStatus(ctx, order, {
    order_type: "special",
    ...(order.price && { total: priceTotal(order.price) }),
  });
}
