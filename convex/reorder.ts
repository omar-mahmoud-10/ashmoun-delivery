import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { normalizeOrder } from "./lib/orders";
import { priceLine } from "./lib/pricing";
import { requireUser } from "./lib/session";

/**
 * `shop` is set for a one-shop order, for app builds from before carts could mix shops.
 * `leftOut` names every item that can't be added; `changed` is the part of it that is still sold, with different options.
 */
export const lines = query({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }) => {
    const user = await requireUser(ctx);
    const doc = await ctx.db.get(orderId);
    if (doc === null || doc.userId !== user._id) throw new ConvexError("الطلب غير موجود");
    const order = normalizeOrder(doc);

    const lines = [];
    const leftOut: string[] = [];
    const changed: { productId: Id<"products">; shopId: Id<"shops">; name: string }[] = [];
    for (const item of order.items) {
      const [shop, product] = await Promise.all([ctx.db.get(item.shopId), ctx.db.get(item.productId)]);
      const selections = item.selections ?? (item.optionsLabel === "" ? [] : null);
      const priced = product?.available && selections ? priceLine(product, selections) : null;
      if (shop === null || product === null || selections === null || priced?.kind !== "ok") {
        leftOut.push(item.name);
        if (shop !== null && product?.available) changed.push({ productId: product._id, shopId: shop._id, name: item.name });
        continue;
      }
      lines.push({
        shop: { id: shop._id, name: shop.name },
        productId: product._id,
        name: product.name,
        optionsLabel: priced.optionsLabel,
        selections,
        unitPrice: priced.unitPrice,
        quantity: item.quantity,
      });
    }
    const [only] = order.shops.length === 1 ? order.shops : [];
    return {
      ...(only && { shop: { id: only.shopId, name: only.name } }),
      lines,
      leftOut,
      changed,
      hadNotes: order.items.some((i) => i.note),
    };
  },
});
