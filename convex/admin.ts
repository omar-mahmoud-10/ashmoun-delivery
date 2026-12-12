import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { etaMinutes, extraShopsCharge, readDelivery } from "./lib/delivery";
import { normalizeOrder, updateOrder } from "./lib/orders";
import { MAX_TRANSFER, paymentMethod, refundDue, roundMoney, type OrderPayment, type PaymentMethod } from "./lib/payment";
import { normalizePhone } from "./lib/phone";
import { canTransition, orderStatus, statusLabels, type OrderStatus } from "./lib/orderStatus";
import { requireAdmin } from "./lib/session";

const ACTIVE = ["created", "confirmed", "with_driver"] as const;
const DONE = ["delivered", "returned", "cancelled"] as const;

export const orders = query({
  args: { view: v.union(v.literal("active"), v.literal("done")) },
  handler: async (ctx, { view }) => {
    await requireAdmin(ctx);
    if (view === "active") {
      const groups = await Promise.all(
        ACTIVE.map((status) =>
          ctx.db
            .query("orders")
            .withIndex("by_status", (q) => q.eq("status", status))
            .collect(),
        ),
      );
      const moneyPending = await ctx.db
        .query("orders")
        .withIndex("by_money_pending", (q) => q.eq("moneyPending", true))
        .collect();
      const ended = moneyPending.filter((o) => DONE.some((status) => status === o.status));
      return [...groups.flat(), ...ended].sort((a, b) => a._creationTime - b._creationTime).map(normalizeOrder);
    }
    const groups = await Promise.all(
      DONE.map((status) =>
        ctx.db
          .query("orders")
          .withIndex("by_status", (q) => q.eq("status", status))
          .order("desc")
          .take(100),
      ),
    );
    return groups
      .flat()
      .sort((a, b) => b._creationTime - a._creationTime)
      .slice(0, 100)
      .map(normalizeOrder);
  },
});

export const order = query({
  args: { orderId: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const orderId = ctx.db.normalizeId("orders", args.orderId);
    const order = orderId === null ? null : await ctx.db.get(orderId);
    return order === null ? null : normalizeOrder(order);
  },
});

function settlePayment(payment: OrderPayment, status: OrderStatus, paidBy: PaymentMethod | undefined): OrderPayment {
  if (payment.timing === "prepaid") {
    if (status === "confirmed") throw new ConvexError("أكد إن الفلوس وصلت الأول");
    return payment;
  }
  if (status !== "delivered") return payment;
  if (paidBy === undefined && payment.method !== "cash") throw new ConvexError("اختار العميل دفع إزاي");
  return { ...payment, paidBy: paidBy ?? "cash" };
}

function refundNews(order: Parameters<typeof refundDue>[0]) {
  const due = refundDue(order);
  return due > 0 ? `، وهنرجعلك ${due} ج.م` : "";
}

export const setStatus = mutation({
  args: {
    orderId: v.id("orders"),
    status: orderStatus,
    driverId: v.optional(v.id("drivers")),
    /** How a customer who pays at the door really paid. Required on delivery when they chose a transfer. */
    paidBy: v.optional(paymentMethod),
  },
  handler: async (ctx, { orderId, status, driverId, paidBy }) => {
    const admin = await requireAdmin(ctx);
    const order = await ctx.db.get(orderId);
    if (order === null) throw new ConvexError("الطلب غير موجود");
    if (!canTransition(order.status, status)) throw new ConvexError("مينفعش تنقل الطلب للحالة دي");
    const payment = settlePayment(normalizeOrder(order).payment, status, paidBy);

    let driver = order.driver;
    if (status === "with_driver") {
      const chosen = driverId === undefined ? null : await ctx.db.get(driverId);
      if (chosen === null || !chosen.active) throw new ConvexError("اختار مندوب");
      driver = { name: chosen.name, phone: chosen.phone };
    }
    await updateOrder(ctx, order, {
      status,
      driver,
      payment,
      history: [...order.history, { status, at: Date.now(), by: admin._id }],
    });
    await ctx.scheduler.runAfter(0, internal.push.notifyCustomer, {
      orderId: order._id,
      body: `حالة طلبك: ${statusLabels[status]}${refundNews({ ...order, status, payment })}`,
    });
  },
});

export const reviewTransfer = mutation({
  args: {
    orderId: v.id("orders"),
    /** The money that reached the account, or null when none did. */
    arrived: v.union(v.number(), v.null()),
    /** When the report the admin looked at was sent, so a report the customer has edited since is never judged unseen. */
    reportedAt: v.number(),
  },
  handler: async (ctx, { orderId, arrived, reportedAt }) => {
    const admin = await requireAdmin(ctx);
    const doc = await ctx.db.get(orderId);
    if (doc === null) throw new ConvexError("الطلب غير موجود");
    const { payment, status, total } = normalizeOrder(doc);
    if (
      payment.timing !== "prepaid" ||
      (payment.transfer.state !== "sent" && !(payment.transfer.state === "not_found" && arrived !== null))
    ) {
      throw new ConvexError("مفيش تحويل مستني مراجعة في الطلب ده");
    }
    const { sender, at } = payment.transfer;
    if (at !== reportedAt) throw new ConvexError("العميل عدّل بيانات التحويل، راجعها تاني");
    if (arrived === null) {
      await updateOrder(ctx, doc, { payment: { ...payment, transfer: { state: "not_found", sender, at } } });
      await ctx.scheduler.runAfter(0, internal.push.notifyCustomer, {
        orderId,
        body: "ملقيناش تحويلك. راجع البيانات وابعت تاني",
      });
      return;
    }
    const least = status === "cancelled" ? 1 : roundMoney(total);
    if (!(arrived >= least && arrived <= MAX_TRANSFER)) {
      throw new ConvexError(`المبلغ اللي وصل لازم يكون ${least} ج.م أو أكتر`);
    }
    const paid: OrderPayment = { ...payment, transfer: { state: "received", sender, at, amount: arrived } };
    await updateOrder(ctx, doc, {
      payment: paid,
      ...(status === "created" && {
        status: "confirmed",
        history: [...doc.history, { status: "confirmed", at: Date.now(), by: admin._id }],
      }),
    });
    await ctx.scheduler.runAfter(0, internal.push.notifyCustomer, {
      orderId,
      body: `${status === "created" ? "تحويلك وصل، وطلبك اتأكد" : "تحويلك وصل"}${refundNews({ status, total, payment: paid })}`,
    });
  },
});

export const recordRefund = mutation({
  args: { orderId: v.id("orders"), amount: v.number() },
  handler: async (ctx, { orderId, amount }) => {
    await requireAdmin(ctx);
    const doc = await ctx.db.get(orderId);
    if (doc === null) throw new ConvexError("الطلب غير موجود");
    const order = normalizeOrder(doc);
    const due = refundDue(order);
    if (order.payment.timing !== "prepaid" || due === 0) throw new ConvexError("مفيش فلوس ترجع في الطلب ده");
    if (amount !== due) throw new ConvexError("المبلغ اللي يرجع اتغير، راجعه تاني");
    await updateOrder(ctx, doc, { payment: { ...order.payment, refunded: order.payment.refunded + due } });
    await ctx.scheduler.runAfter(0, internal.push.notifyCustomer, { orderId, body: `رجعنالك ${due} ج.م` });
  },
});

export const removeShop = mutation({
  args: { orderId: v.id("orders"), shopId: v.id("shops") },
  handler: async (ctx, { orderId, shopId }) => {
    const admin = await requireAdmin(ctx);
    const doc = await ctx.db.get(orderId);
    if (doc === null) throw new ConvexError("الطلب غير موجود");
    if (doc.status !== "created" && doc.status !== "confirmed") {
      throw new ConvexError("مينفعش تشيل محل بعد ما الطلب خرج مع المندوب أو خلص");
    }
    const order = normalizeOrder(doc);
    const removed = order.shops.find((s) => s.shopId === shopId);
    if (removed === undefined) throw new ConvexError("المحل ده مش في الطلب");
    if (order.shops.length === 1) throw new ConvexError("ده آخر محل في الطلب، الغي الطلب بدل ما تشيله");
    if (order.payment.timing === "prepaid" && order.payment.transfer.state === "sent") {
      throw new ConvexError("راجع تحويل العميل الأول، وبعدين شيل المحل");
    }

    const shops = order.shops.filter((s) => s.shopId !== shopId);
    const items = order.items.filter((i) => i.shopId !== shopId);
    const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const kept = await Promise.all(shops.map((s) => ctx.db.get(s.shopId)));
    const delivery = await readDelivery(ctx);
    const total = subtotal + order.deliveryFee + extraShopsCharge(order.extraShopFee, shops.length);
    await updateOrder(ctx, doc, {
      shops,
      items,
      subtotal,
      total,
      etaMinutes: etaMinutes(kept.filter((s) => s !== null), delivery.minutes),
      removedShops: [...order.removedShops, { shopId, name: removed.name, at: Date.now(), by: admin._id }],
    });
    await ctx.scheduler.runAfter(0, internal.push.notifyCustomer, {
      orderId: order._id,
      body: `شلنا ${removed.name} من طلبك، والإجمالي اتعدل${refundNews({ ...order, total })}`,
    });
  },
});

export const drivers = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.db.query("drivers").collect();
  },
});

export const addDriver = mutation({
  args: { name: v.string(), phone: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const name = args.name.trim();
    const phone = normalizePhone(args.phone);
    if (name.length < 2) throw new ConvexError("اكتب اسم المندوب");
    if (!phone) throw new ConvexError("رقم الموبايل غير صحيح");
    const drivers = await ctx.db.query("drivers").collect();
    if (drivers.some((d) => d.phone === phone)) throw new ConvexError("فيه مندوب بالرقم ده قبل كده");
    return await ctx.db.insert("drivers", { name, phone, active: true });
  },
});

export const setDriverActive = mutation({
  args: { driverId: v.id("drivers"), active: v.boolean() },
  handler: async (ctx, { driverId, active }) => {
    await requireAdmin(ctx);
    await ctx.db.patch(driverId, { active });
  },
});

// Bootstrap: pnpm exec convex run admin:promote '{"phone":"01xxxxxxxxx"}'
export const promote = internalMutation({
  args: { phone: v.string() },
  handler: async (ctx, args) => {
    const phone = normalizePhone(args.phone);
    const user =
      phone === null ? null : await ctx.db.query("users").withIndex("phone", (q) => q.eq("phone", phone)).unique();
    if (user === null) throw new ConvexError("مفيش مستخدم بالرقم ده");
    await ctx.db.patch(user._id, { role: "admin" });
    return user._id;
  },
});
