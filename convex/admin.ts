import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { etaMinutes, extraShopsCharge, readDelivery } from "./lib/delivery";
import { normalizeOrder, updateOrder } from "./lib/orders";
import {
  arrivals,
  arrivedTotal,
  badSender,
  leftToTransfer,
  MAX_TRANSFER,
  normalizeAccount,
  paymentMethod,
  refundDue,
  refundTargets,
  roundMoney,
  transferMethod,
  type ArrivedMoney,
  type OrderPayment,
  type PaymentMethod,
  type Prepaid,
} from "./lib/payment";
import { checkDriver } from "./lib/drivers";
import { normalizePhone } from "./lib/phone";
import { activeStatuses, canTransition, doneStatuses, orderStatus, staleStatusMessage, statusLabels, type OrderStatus } from "./lib/orderStatus";
import { requireAdmin } from "./lib/session";

export const orders = query({
  args: { view: v.union(v.literal("active"), v.literal("done")) },
  handler: async (ctx, { view }) => {
    await requireAdmin(ctx);
    if (view === "active") {
      const groups = await Promise.all(
        activeStatuses.map((status) =>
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
      const ended = moneyPending.filter((o) => doneStatuses.some((status) => status === o.status));
      const isNew = (o: Doc<"orders">) => Number(o.status === "created");
      return [...groups.flat(), ...ended]
        .sort((a, b) => isNew(b) - isNew(a) || a._creationTime - b._creationTime)
        .map(normalizeOrder);
    }
    const groups = await Promise.all(
      doneStatuses.map((status) =>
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
    if (!canTransition(order.status, status)) throw new ConvexError(staleStatusMessage(order.status));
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

type Settled = Pick<Doc<"orders">, "status" | "history"> & { payment: Prepaid };

function receiveMoney(
  { status, history }: Doc<"orders">,
  payment: Prepaid,
  arrival: ArrivedMoney,
  { total, by }: { total: number; by: Id<"users"> },
): Settled {
  const before = arrivals(payment);
  const waiting = status === "created";
  if (waiting && arrival.amount < leftToTransfer(payment, total)) {
    return { status, history, payment: { ...payment, transfer: { state: "awaiting" }, earlier: [...before, arrival] } };
  }
  const at = Date.now();
  const amount = roundMoney(arrivedTotal(payment) + arrival.amount);
  return {
    status: waiting ? "confirmed" : status,
    history: waiting ? [...history, { status: "confirmed", at, by }] : history,
    payment: { ...payment, transfer: { state: "received", at, sender: arrival.sender, amount }, earlier: before },
  };
}

function settleSmallerTotal(
  doc: Doc<"orders">,
  payment: OrderPayment,
  { total, by }: { total: number; by: Id<"users"> },
): Pick<Settled, "status" | "history"> & { payment: OrderPayment } {
  const last = payment.timing === "prepaid" && doc.status === "created" ? payment.earlier?.at(-1) : undefined;
  if (payment.timing !== "prepaid" || last === undefined || leftToTransfer(payment, total) > 0) {
    return { status: doc.status, history: doc.history, payment };
  }
  return receiveMoney(doc, { ...payment, earlier: payment.earlier?.slice(0, -1) }, last, { total, by });
}

async function recordArrival(
  ctx: MutationCtx,
  doc: Doc<"orders">,
  payment: Prepaid,
  { sender, amount }: ArrivedMoney,
  by: Id<"users">,
) {
  const arrived = roundMoney(amount);
  if (!(arrived > 0 && arrived <= MAX_TRANSFER)) throw new ConvexError("اكتب المبلغ اللي وصل صح");
  const { total } = doc;
  const change = receiveMoney(doc, payment, { sender, amount: arrived }, { total, by });
  await updateOrder(ctx, doc, change);
  await ctx.scheduler.runAfter(0, internal.push.notifyCustomer, {
    orderId: doc._id,
    body:
      change.payment.transfer.state === "awaiting"
        ? `وصل ${arrived} ج.م، ناقص ${leftToTransfer(change.payment, total)} ج.م عشان نأكد طلبك`
        : `${doc.status === "created" ? "تحويلك وصل، وطلبك اتأكد" : "تحويلك وصل"}${refundNews({ ...change, total })}`,
  });
}

const TRANSFER_CHANGED = "بيانات التحويل اتغيرت، راجعها تاني. لو اتكررت حدّث التطبيق";

export const reviewTransfer = mutation({
  args: {
    orderId: v.id("orders"),
    /** The money that reached the account, or null when none did. */
    arrived: v.union(v.number(), v.null()),
    /** When the report the admin looked at was sent, so a report the customer has edited since is never judged unseen. */
    reportedAt: v.number(),
    /** Missing from app builds that read `arrived` as the whole amount, so they can't count earlier money again. */
    arrivedBefore: v.optional(v.number()),
  },
  handler: async (ctx, { orderId, arrived, reportedAt, arrivedBefore = 0 }) => {
    const admin = await requireAdmin(ctx);
    const doc = await ctx.db.get(orderId);
    if (doc === null) throw new ConvexError("الطلب غير موجود");
    const { payment } = normalizeOrder(doc);
    if (
      payment.timing !== "prepaid" ||
      (payment.transfer.state !== "sent" && !(payment.transfer.state === "not_found" && arrived !== null))
    ) {
      throw new ConvexError("مفيش تحويل مستني مراجعة في الطلب ده");
    }
    const { sender, at } = payment.transfer;
    if (at !== reportedAt) throw new ConvexError("العميل عدّل بيانات التحويل، راجعها تاني");
    if (arrivedTotal(payment) !== arrivedBefore) throw new ConvexError(TRANSFER_CHANGED);
    if (arrived === null) {
      await updateOrder(ctx, doc, { payment: { ...payment, transfer: { state: "not_found", sender, at } } });
      await ctx.scheduler.runAfter(0, internal.push.notifyCustomer, {
        orderId,
        body: "ملقيناش تحويلك. راجع البيانات وابعت تاني",
      });
      return;
    }
    await recordArrival(ctx, doc, payment, { sender, amount: arrived }, admin._id);
  },
});

export const recordTransfer = mutation({
  args: {
    orderId: v.id("orders"),
    method: transferMethod,
    sender: v.string(),
    arrived: v.number(),
    /** The money the admin saw recorded before this transfer, so the same transfer is never counted twice. */
    arrivedBefore: v.number(),
  },
  handler: async (ctx, { orderId, method, sender, arrived, arrivedBefore }) => {
    const admin = await requireAdmin(ctx);
    const doc = await ctx.db.get(orderId);
    if (doc === null) throw new ConvexError("الطلب غير موجود");
    const { payment } = normalizeOrder(doc);
    if (
      payment.timing !== "prepaid" ||
      payment.transfer.state === "sent" ||
      payment.method !== method ||
      arrivedTotal(payment) !== arrivedBefore
    ) {
      throw new ConvexError(TRANSFER_CHANGED);
    }
    const account = normalizeAccount(method, sender);
    if (account === null) throw new ConvexError(badSender[method]);
    await recordArrival(ctx, doc, payment, { sender: account, amount: arrived }, admin._id);
  },
});

export const recordRefund = mutation({
  args: { orderId: v.id("orders"), amount: v.number() },
  handler: async (ctx, { orderId, amount }) => {
    await requireAdmin(ctx);
    const doc = await ctx.db.get(orderId);
    if (doc === null) throw new ConvexError("الطلب غير موجود");
    const order = normalizeOrder(doc);
    const { payment } = order;
    const due = refundDue(order);
    if (payment.timing !== "prepaid" || due === 0) throw new ConvexError("مفيش فلوس ترجع في الطلب ده");
    if (amount !== due) throw new ConvexError("المبلغ اللي يرجع اتغير، راجعه تاني");
    const refunds = [...(payment.refunds ?? []), ...refundTargets({ ...order, payment })];
    await updateOrder(ctx, doc, { payment: { ...payment, refunded: roundMoney(payment.refunded + due), refunds } });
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
    const settled = settleSmallerTotal(doc, order.payment, { total, by: admin._id });
    await updateOrder(ctx, doc, {
      ...settled,
      shops,
      items,
      subtotal,
      total,
      etaMinutes: etaMinutes(kept.filter((s) => s !== null), delivery.minutes),
      removedShops: [...order.removedShops, { shopId, name: removed.name, at: Date.now(), by: admin._id }],
    });
    await ctx.scheduler.runAfter(0, internal.push.notifyCustomer, {
      orderId: order._id,
      body: `شلنا ${removed.name} من طلبك، والإجمالي اتعدل${settled.status === doc.status ? "" : "، وطلبك اتأكد"}${refundNews({ ...settled, total })}`,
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

async function runningOrders(ctx: QueryCtx) {
  const groups = await Promise.all(
    (["orders", "specialOrders"] as const).flatMap((table) =>
      activeStatuses.map((status) => ctx.db.query(table).withIndex("by_status", (q) => q.eq("status", status)).collect()),
    ),
  );
  return groups.flat();
}

/** The phones of the drivers who are on a running order of either kind. */
export const busyDriverPhones = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return [...new Set((await runningOrders(ctx)).flatMap(({ driver }) => driver?.phone ?? []))];
  },
});

async function driverDetails(ctx: QueryCtx, typed: { name: string; phone: string }, driverId?: Id<"drivers">) {
  const checked = checkDriver(typed);
  if (checked.kind === "bad") throw new ConvexError(checked.message);
  const { name, phone } = checked;
  const drivers = await ctx.db.query("drivers").collect();
  if (drivers.some((d) => d.phone === phone && d._id !== driverId)) throw new ConvexError("فيه مندوب بالرقم ده قبل كده");
  return { name, phone };
}

export const addDriver = mutation({
  args: { name: v.string(), phone: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db.insert("drivers", { ...(await driverDetails(ctx, args)), active: true });
  },
});

export const updateDriver = mutation({
  args: { driverId: v.id("drivers"), name: v.string(), phone: v.string() },
  handler: async (ctx, { driverId, ...args }) => {
    await requireAdmin(ctx);
    const old = await ctx.db.get(driverId);
    if (old === null) throw new ConvexError("المندوب غير موجود");
    const driver = await driverDetails(ctx, args, driverId);
    await ctx.db.patch(driverId, driver);
    for (const order of await runningOrders(ctx)) {
      if (order.driver?.phone === old.phone) await ctx.db.patch(order._id, { driver });
    }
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
