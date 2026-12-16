import { getAuthUserId } from "@convex-dev/auth/server";
import type { WithoutSystemFields } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { captureSpecialOrderStatus } from "./lib/analytics";
import { readDelivery } from "./lib/delivery";
import { OUTSIDE_DELIVERY_AREA, pinnedOutside } from "./lib/deliveryArea";
import { isShopOpen } from "./lib/hours";
import { closeOrderKey, requireOpenKey } from "./lib/orderKeys";
import { canCustomerCancel } from "./lib/orderStatus";
import { requireUser } from "./lib/session";
import {
  addMessages,
  messagesSnippet,
  moveTo,
  notify,
  readSpecialOrderSettings,
  withSnippet,
  withThread,
} from "./lib/specialOrderThread";
import { messageContent } from "./schema";

async function requireOwnOrder(ctx: MutationCtx, orderId: Id<"specialOrders">) {
  const user = await requireUser(ctx);
  const order = await ctx.db.get(orderId);
  if (order === null || order.userId !== user._id) throw new ConvexError("الطلب غير موجود");
  return { user, order };
}

async function deliveryAddress(ctx: MutationCtx, userId: Id<"users">, addressId: Id<"addresses">) {
  const address = await ctx.db.get(addressId);
  if (address === null || address.userId !== userId) throw new ConvexError("العنوان غير موجود");
  if (pinnedOutside(address)) throw new ConvexError(OUTSIDE_DELIVERY_AREA);
  return { street: address.street, location: address.location };
}

/** Whether new requests are taken. The client decides open or closed from the hours, so the answer follows the clock. */
export const service = query({
  args: {},
  handler: async (ctx) => {
    const settings = await readSpecialOrderSettings(ctx);
    const delivery = await readDelivery(ctx);
    return { hours: settings?.hours ?? [], paused: settings?.paused ?? false, deliveryPaused: delivery.paused };
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

function placedWith(ctx: QueryCtx, userId: Id<"users">, key: string) {
  return ctx.db
    .query("specialOrders")
    .withIndex("by_user_place_key", (q) => q.eq("userId", userId).eq("placeKey", key))
    .first();
}

/** The request sent with `key`, for an app that never got the answer. Null means it never arrived, and is refused if it still does. */
export const settle = mutation({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    const user = await requireUser(ctx);
    const order = await placedWith(ctx, user._id, key);
    if (order === null) await closeOrderKey(ctx, user._id, key);
    return order?._id ?? null;
  },
});

export const place = mutation({
  args: {
    addressId: v.id("addresses"),
    messages: v.array(messageContent),
    /** One per request the customer means to send: sending it again returns the order it already placed. Missing from older app builds. */
    key: v.optional(v.string()),
  },
  handler: async (ctx, { addressId, messages, key }) => {
    const user = await requireUser(ctx);
    if (key !== undefined) {
      const existing = await placedWith(ctx, user._id, key);
      if (existing !== null) return existing._id;
      await requireOpenKey(ctx, user._id, key);
    }
    if (!user.name) throw new ConvexError("اكتب اسمك الأول");
    const address = await deliveryAddress(ctx, user._id, addressId);
    if ((await readDelivery(ctx)).paused) throw new ConvexError("التوصيل واقف دلوقتي");
    const settings = await readSpecialOrderSettings(ctx);
    if (settings?.paused) throw new ConvexError("الطلبات الخاصة واقفة مؤقتاً");
    const now = Date.now();
    if (settings === null || !isShopOpen(settings, now)) throw new ConvexError("الطلبات الخاصة مقفولة دلوقتي");

    const order = {
      userId: user._id,
      customerName: user.name,
      customerPhone: user.phone ?? "",
      address,
      status: "created",
      history: [{ status: "created", at: now, by: user._id }],
      placeKey: key,
    } satisfies WithoutSystemFields<Doc<"specialOrders">>;
    const orderId = await ctx.db.insert("specialOrders", order);
    await captureSpecialOrderStatus(ctx, { ...order, _id: orderId });
    await addMessages(ctx, { _id: orderId, status: "created" }, { from: "customer", by: user._id }, messages);
    await notify(ctx, orderId, "staff", `طلب خاص جديد: ${messagesSnippet(messages)}`);
    return orderId;
  },
});

export const send = mutation({
  args: { orderId: v.id("specialOrders"), messages: v.array(messageContent) },
  handler: async (ctx, { orderId, messages }) => {
    const { user, order } = await requireOwnOrder(ctx, orderId);
    await addMessages(ctx, order, { from: "customer", by: user._id }, messages);
    await notify(ctx, order._id, "staff", messagesSnippet(messages));
  },
});

export const setAddress = mutation({
  args: { orderId: v.id("specialOrders"), addressId: v.id("addresses") },
  handler: async (ctx, { orderId, addressId }) => {
    const { user, order } = await requireOwnOrder(ctx, orderId);
    if (order.status !== "created") throw new ConvexError("مينفعش تغير العنوان بعد ما الطلب اتأكد، ابعتلنا رسالة");
    await ctx.db.patch(order._id, { address: await deliveryAddress(ctx, user._id, addressId) });
  },
});

export const cancel = mutation({
  args: { orderId: v.id("specialOrders") },
  handler: async (ctx, { orderId }) => {
    const { user, order } = await requireOwnOrder(ctx, orderId);
    if (order.status === "cancelled") throw new ConvexError("الطلب ده اتلغى قبل كده");
    if (!canCustomerCancel(order.status)) throw new ConvexError("المندوب بدأ يشتري طلبك، ابعتلنا رسالة وهنساعدك");
    await moveTo(ctx, order, "cancelled", user._id);
    await notify(ctx, order._id, "staff", "العميل لغى الطلب الخاص");
  },
});

export const rate = mutation({
  args: { orderId: v.id("specialOrders"), stars: v.number() },
  handler: async (ctx, { orderId, stars }) => {
    const { order } = await requireOwnOrder(ctx, orderId);
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new ConvexError("اختار من نجمة لخمس نجوم");
    if (order.status !== "delivered") throw new ConvexError("تقدر تقيم الطلب بعد ما يوصلك");
    if (order.rating !== undefined) throw new ConvexError("قيمت الطلب ده قبل كده");
    await ctx.db.patch(order._id, { rating: stars });
  },
});

export const get = query({
  args: { orderId: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    const orderId = ctx.db.normalizeId("specialOrders", args.orderId);
    const order = userId === null || orderId === null ? null : await ctx.db.get(orderId);
    return order === null || order.userId !== userId ? null : await withThread(ctx, order);
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return [];
    const orders = await ctx.db
      .query("specialOrders")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(50);
    return await Promise.all(orders.map((order) => withSnippet(ctx, order)));
  },
});
