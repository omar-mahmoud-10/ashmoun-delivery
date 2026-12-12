import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { readDelivery } from "./lib/delivery";
import { requireAdmin } from "./lib/session";
import {
  addMessages,
  checkPhotoFile,
  contentSnippet,
  moveTo,
  notify,
  readSpecialOrderSettings,
  withSnippet,
  withThread,
} from "./lib/specialOrderThread";
import { MAX_PURCHASES, priceTotal } from "./lib/specialOrders";
import { messageContent, weeklyHours } from "./schema";

const ACTIVE = ["created", "confirmed", "with_driver"] as const;
const DONE = ["delivered", "returned", "cancelled"] as const;

async function requireOrder(ctx: MutationCtx, orderId: Id<"specialOrders">) {
  const admin = await requireAdmin(ctx);
  const order = await ctx.db.get(orderId);
  if (order === null) throw new ConvexError("الطلب غير موجود");
  return { admin, order };
}

export const list = query({
  args: { view: v.union(v.literal("active"), v.literal("done")) },
  handler: async (ctx, { view }) => {
    await requireAdmin(ctx);
    const groups = await Promise.all(
      (view === "active" ? ACTIVE : DONE).map((status) => {
        const orders = ctx.db.query("specialOrders").withIndex("by_status", (q) => q.eq("status", status));
        return view === "active" ? orders.collect() : orders.order("desc").take(50);
      }),
    );
    const direction = view === "active" ? 1 : -1;
    const orders = groups.flat().sort((a, b) => direction * (a._creationTime - b._creationTime));
    return await Promise.all((view === "active" ? orders : orders.slice(0, 50)).map((order) => withSnippet(ctx, order)));
  },
});

export const get = query({
  args: { orderId: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const orderId = ctx.db.normalizeId("specialOrders", args.orderId);
    const order = orderId === null ? null : await ctx.db.get(orderId);
    return order === null ? null : await withThread(ctx, order);
  },
});

export const reply = mutation({
  args: { orderId: v.id("specialOrders"), messages: v.array(messageContent) },
  handler: async (ctx, { orderId, messages }) => {
    const { admin, order } = await requireOrder(ctx, orderId);
    await addMessages(ctx, order, { from: "staff", by: admin._id }, messages);
    await notify(ctx, order._id, "customer", contentSnippet(messages[0]));
  },
});

export const accept = mutation({
  args: { orderId: v.id("specialOrders"), driverId: v.id("drivers") },
  handler: async (ctx, { orderId, driverId }) => {
    const { admin, order } = await requireOrder(ctx, orderId);
    const driver = await ctx.db.get(driverId);
    if (driver === null || !driver.active) throw new ConvexError("اختار مندوب");
    await moveTo(ctx, order, "confirmed", admin._id, { driver: { name: driver.name, phone: driver.phone } });
    await notify(ctx, order._id, "customer", "قبلنا طلبك، والمندوب بيشتريه دلوقتي");
  },
});

/** Typing the price is what sends the order on its way; the delivery fee and time come from the delivery settings. */
export const setPrice = mutation({
  args: { orderId: v.id("specialOrders"), purchases: v.number(), receiptId: v.optional(v.id("_storage")) },
  handler: async (ctx, { orderId, purchases, receiptId }) => {
    const { admin, order } = await requireOrder(ctx, orderId);
    if (!Number.isFinite(purchases) || purchases <= 0 || purchases > MAX_PURCHASES) throw new ConvexError("سعر غير صحيح");
    if (receiptId !== undefined) await checkPhotoFile(ctx, receiptId);
    const { fee, minutes } = await readDelivery(ctx);
    const price = { purchases: Math.round(purchases * 100) / 100, deliveryFee: fee, etaMinutes: minutes, receiptId };
    await moveTo(ctx, order, "with_driver", admin._id, { price });
    await notify(ctx, order._id, "customer", `طلبك في الطريق، جهّز ${priceTotal(price)} ج.م كاش`);
  },
});

const endings = {
  delivered: "طلبك وصل، قولنا رأيك فيه",
  returned: "الطلب رجع، لو فيه مشكلة كلمنا",
  cancelled: "اتلغى طلبك، ومفيش أي مبلغ عليك",
} as const;

export const finish = mutation({
  args: { orderId: v.id("specialOrders"), status: v.union(v.literal("delivered"), v.literal("returned"), v.literal("cancelled")) },
  handler: async (ctx, { orderId, status }) => {
    const { admin, order } = await requireOrder(ctx, orderId);
    await moveTo(ctx, order, status, admin._id);
    await notify(ctx, order._id, "customer", endings[status]);
  },
});

/** The saved opening hours, or null before an admin sets them. */
export const settings = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const saved = await readSpecialOrderSettings(ctx);
    return saved === null ? null : { hours: saved.hours, paused: saved.paused };
  },
});

const MINUTES_PER_DAY = 24 * 60;

export const updateSettings = mutation({
  args: { hours: v.optional(weeklyHours), paused: v.optional(v.boolean()) },
  handler: async (ctx, { hours, paused }) => {
    await requireAdmin(ctx);
    const isMinute = (minute: number) => Number.isInteger(minute) && minute >= 0 && minute < MINUTES_PER_DAY;
    const valid = (hours ?? []).every(
      ({ day, open, close }) => Number.isInteger(day) && day >= 0 && day <= 6 && isMinute(open) && isMinute(close),
    );
    if (!valid || new Set(hours?.map((range) => range.day)).size !== (hours?.length ?? 0)) {
      throw new ConvexError("مواعيد غير صحيحة");
    }
    const saved = await readSpecialOrderSettings(ctx);
    const next = { hours: hours ?? saved?.hours ?? [], paused: paused ?? saved?.paused ?? false };
    if (saved === null) await ctx.db.insert("specialOrderSettings", next);
    else await ctx.db.patch(saved._id, next);
  },
});
