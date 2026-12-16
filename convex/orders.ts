import { getAuthUserId } from "@convex-dev/auth/server";
import type { WithoutSystemFields } from "convex/server";
import { ConvexError, v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { captureOrderStatus } from "./lib/analytics";
import { etaMinutes, extraShopsCharge, readDelivery } from "./lib/delivery";
import { OUTSIDE_DELIVERY_AREA, pinnedOutside } from "./lib/deliveryArea";
import { normalizeOrder, type Order } from "./lib/orders";
import { closeOrderKey, requireOpenKey } from "./lib/orderKeys";
import { isShopOpen } from "./lib/hours";
import { canCustomerCancel } from "./lib/orderStatus";
import {
  arrivals,
  arrivedTotal,
  badSender,
  methodNames,
  normalizeAccount,
  offeredTransfers,
  paymentChoice,
  paymentOptions,
  readPayments,
  transferMethod,
  type OrderPayment,
  type PaymentChoice,
  type PaymentOptions,
} from "./lib/payment";
import { MAX_DISH_NOTE, MAX_QUANTITY, priceLine } from "./lib/pricing";
import { requireUser } from "./lib/session";
import { updateOrder } from "./lib/updateOrder";
import { cartSelection } from "./schema";

const MAX_LINES = 30;
const MAX_NOTE = 300;

const cartItems = v.array(
  v.object({
    productId: v.id("products"),
    quantity: v.number(),
    selections: v.array(cartSelection),
    note: v.optional(v.string()),
  }),
);

type CartLine = Infer<typeof cartItems>[number];

async function readLine(ctx: QueryCtx, line: CartLine) {
  const product = await ctx.db.get(line.productId);
  if (product === null) {
    return {
      kind: "bad" as const,
      name: "منتج اتشال من المنيو",
      label: "اتشال من المنيو",
      message: "فيه منتج في السلة اتشال من المنيو، شيله وكمل",
    };
  }
  const { name, imageUrl } = product;
  const shop = await ctx.db.get(product.shopId);
  if (shop === null) {
    return { kind: "bad" as const, name, imageUrl, label: "محله مش متاح", message: `المحل بتاع ${name} مش متاح دلوقتي، شيله وكمل` };
  }
  if (!product.available) {
    return { kind: "bad" as const, name, imageUrl, label: "خلص", message: `${name} خلص، شيله وكمل` };
  }
  const priced = priceLine(product, line.selections);
  if (priced.kind === "invalid") {
    return { kind: "bad" as const, name, imageUrl, label: "اختياراته اتغيرت", message: `اختيارات ${name} اتغيرت، شيله وضيفه تاني` };
  }
  return { kind: "ok" as const, product, shop, priced, imageUrl };
}

type BadLine = { index: number; name: string; label: string; message: string };

function badLinesMessage(badLines: BadLine[]) {
  if (badLines.length === 1) return badLines[0].message;
  return `${[...new Set(badLines.map((l) => l.name))].join("، ")} مش متاحين دلوقتي، شيلهم وكمل`;
}

// The one place cart lines are priced, shared by the live quote and by place().
async function priceCart(ctx: QueryCtx, lines: CartLine[]) {
  if (lines.length === 0) throw new ConvexError("السلة فاضية");
  if (lines.length > MAX_LINES) throw new ConvexError("الطلب كبير، قسمه على أكتر من طلب");
  const shops = new Map<Id<"shops">, Doc<"shops">>();
  const items = [];
  const badLines: BadLine[] = [];
  const unitPrices = [];
  const imageUrls = [];
  for (const [index, line] of lines.entries()) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_QUANTITY) {
      throw new ConvexError("كمية غير صحيحة");
    }
    const read = await readLine(ctx, line);
    imageUrls.push(read.imageUrl ?? null);
    if (read.kind === "bad") {
      unitPrices.push(null);
      badLines.push({ index, name: read.name, label: read.label, message: read.message });
      continue;
    }
    const { product, shop, priced } = read;
    const note = line.note?.trim() ?? "";
    if (note.length > MAX_DISH_NOTE) throw new ConvexError(`ملاحظة ${product.name} لازم تكون أقل من ${MAX_DISH_NOTE} حرف`);
    shops.set(shop._id, shop);
    unitPrices.push(priced.unitPrice);
    items.push({
      productId: product._id,
      shopId: shop._id,
      name: product.name,
      optionsLabel: priced.optionsLabel,
      unitPrice: priced.unitPrice,
      quantity: line.quantity,
      selections: line.selections,
      ...(note ? { note } : {}),
    });
  }
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  return { items, subtotal, shops: [...shops.values()], badLines, unitPrices, imageUrls };
}

function agreedPayment(options: PaymentOptions, choice: PaymentChoice | undefined): OrderPayment {
  if (choice === undefined) {
    if (options.prepaid) {
      throw new ConvexError(`الطلبات من ${options.limit} ج.م بتتدفع مقدم. حدّث التطبيق عشان تقدر تدفع`);
    }
    return { timing: "door", method: "cash" };
  }
  if ((choice.timing === "prepaid") !== options.prepaid) throw new ConvexError("طريقة الدفع اتغيرت، راجعها وأكد تاني");
  if (choice.method !== "cash") {
    const option = options.transfers.find((t) => t.method === choice.method);
    if (option === undefined) throw new ConvexError(`${methodNames[choice.method]} مش متاح دلوقتي، اختار طريقة تانية`);
    if (option.refusedBy.length > 0) {
      throw new ConvexError(`${option.refusedBy.join(" و")} مش بيقبل ${methodNames[choice.method]}`);
    }
  }
  return choice.timing === "door" ? choice : { ...choice, transfer: { state: "awaiting" }, refunded: 0 };
}

async function withCharges(ctx: QueryCtx, { subtotal, shops, unitPrices, imageUrls }: Awaited<ReturnType<typeof priceCart>>) {
  const delivery = await readDelivery(ctx);
  const extraShopsFee = extraShopsCharge(delivery.extraShopFee, shops.length);
  const total = subtotal + delivery.fee + extraShopsFee;
  return {
    unitPrices,
    imageUrls,
    subtotal,
    deliveryFee: delivery.fee,
    extraShopsFee,
    total,
    payment: paymentOptions(await readPayments(ctx), shops, total),
    // The client decides open/closed from these so the answer follows the clock.
    shops: shops.map((shop) => ({ id: shop._id, name: shop.name, hours: shop.hours, paused: shop.paused })),
    deliveryPaused: delivery.paused,
    etaMinutes: etaMinutes(shops, delivery.minutes),
  };
}

/**
 * `badLines` are the lines that can't be ordered and `rest` prices the others; older app builds read only `message`.
 * `shopId` and the top-level `hours` and `paused` serve app builds from before carts could mix
 * shops, which send the cart's one shop and read its state from the top of the answer.
 */
export const quote = query({
  args: { items: cartItems, shopId: v.optional(v.id("shops")) },
  handler: async (ctx, args) => {
    try {
      const cart = await priceCart(ctx, args.items);
      const { shops, badLines } = cart;
      const priced = shops.length === 0 ? undefined : await withCharges(ctx, cart);
      if (priced === undefined || badLines.length > 0) {
        return {
          kind: "invalid" as const,
          message: badLinesMessage(badLines),
          badLines: badLines.map(({ index, label }) => ({ index, label })),
          rest: priced,
        };
      }
      return {
        kind: "ok" as const,
        ...priced,
        ...(args.shopId === undefined ? {} : { hours: shops[0].hours, paused: shops[0].paused }),
      };
    } catch (error) {
      if (error instanceof ConvexError && typeof error.data === "string") {
        return { kind: "invalid" as const, message: error.data };
      }
      throw error;
    }
  },
});

function placedWith(ctx: QueryCtx, userId: Id<"users">, key: string) {
  return ctx.db
    .query("orders")
    .withIndex("by_user_place_key", (q) => q.eq("userId", userId).eq("placeKey", key))
    .first();
}

/** The order sent with `key`, for an app that never got the answer. Null means it never arrived, and is refused if it still does. */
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
    note: v.string(),
    items: cartItems,
    expectedTotal: v.number(),
    /** Missing from app builds from before transfers existed, which only know cash at the door. */
    payment: v.optional(paymentChoice),
    /** Sent by app builds from before carts could mix shops; each item's product names its shop. */
    shopId: v.optional(v.id("shops")),
    /** One per order the customer means to place: sending it again returns the order it already placed. Missing from older app builds. */
    key: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    if (args.key !== undefined) {
      const existing = await placedWith(ctx, user._id, args.key);
      if (existing !== null) return existing._id;
      await requireOpenKey(ctx, user._id, args.key);
    }
    if (!user.name) throw new ConvexError("اكتب اسمك الأول");
    const address = await ctx.db.get(args.addressId);
    if (address === null || address.userId !== user._id) throw new ConvexError("العنوان غير موجود");
    if (pinnedOutside(address)) throw new ConvexError(OUTSIDE_DELIVERY_AREA);
    const delivery = await readDelivery(ctx);
    if (delivery.paused) throw new ConvexError("التوصيل واقف دلوقتي");

    const note = args.note.trim();
    if (note.length > MAX_NOTE) throw new ConvexError(`الملاحظات لازم تكون أقل من ${MAX_NOTE} حرف`);

    const { items, subtotal, shops, badLines } = await priceCart(ctx, args.items);
    if (badLines.length > 0) throw new ConvexError(badLinesMessage(badLines));
    const now = Date.now();
    for (const shop of shops) {
      if (shop.paused) throw new ConvexError(`${shop.name} واقف استقبال طلبات مؤقتاً`);
      if (!isShopOpen(shop, now)) throw new ConvexError(`${shop.name} مقفول دلوقتي`);
    }
    const total = subtotal + delivery.fee + extraShopsCharge(delivery.extraShopFee, shops.length);
    if (total !== args.expectedTotal) throw new ConvexError("الإجمالي اتغير، راجعه وأكد تاني");
    const payment = agreedPayment(paymentOptions(await readPayments(ctx), shops, total), args.payment);

    const order = {
      userId: user._id,
      shops: shops.map((shop) => ({ shopId: shop._id, name: shop.name })),
      removedShops: [],
      address: { street: address.street, location: address.location },
      customerName: user.name,
      customerPhone: user.phone ?? "",
      items,
      note,
      subtotal,
      deliveryFee: delivery.fee,
      extraShopFee: delivery.extraShopFee,
      etaMinutes: etaMinutes(shops, delivery.minutes),
      total,
      payment,
      status: "created",
      history: [{ status: "created", at: now, by: user._id }],
      placeKey: args.key,
    } satisfies WithoutSystemFields<Doc<"orders">>;
    const orderId = await ctx.db.insert("orders", order);
    await captureOrderStatus(ctx, { ...order, _id: orderId });
    await ctx.scheduler.runAfter(0, internal.push.notifyNewOrder, { orderId });
    return orderId;
  },
});

async function switchableMethods(ctx: QueryCtx, { payment, status, shops, total }: Order) {
  if (status !== "created" || payment.timing !== "prepaid") return [];
  if (payment.transfer.state !== "awaiting" || arrivals(payment).length > 0) return [];
  const current = await Promise.all(shops.map((s) => ctx.db.get(s.shopId)));
  const options = paymentOptions(await readPayments(ctx), current.filter((s) => s !== null), total);
  return offeredTransfers(options).filter((method) => method !== payment.method);
}

export const get = query({
  args: { orderId: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    const orderId = ctx.db.normalizeId("orders", args.orderId);
    const order = userId === null || orderId === null ? null : await ctx.db.get(orderId);
    if (order === null || order.userId !== userId) return null;
    const current = normalizeOrder(order);
    return { ...current, switchableMethods: await switchableMethods(ctx, current) };
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return [];
    const orders = await ctx.db
      .query("orders")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(50);
    return orders.map(normalizeOrder);
  },
});

export const reportTransfer = mutation({
  args: {
    orderId: v.id("orders"),
    sender: v.string(),
    /** The money the customer saw recorded, so a report that crosses an admin's record never asks to count it again. */
    arrivedBefore: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const order = await ctx.db.get(args.orderId);
    if (order === null || order.userId !== user._id) throw new ConvexError("الطلب غير موجود");
    const { payment } = normalizeOrder(order);
    if (payment.timing !== "prepaid") throw new ConvexError("الطلب ده بيتدفع لما المندوب يوصل");
    if (payment.transfer.state === "received") throw new ConvexError("تحويلك وصل واتأكد خلاص");
    const arrived = arrivedTotal(payment);
    if (arrived !== (args.arrivedBefore ?? 0)) {
      throw new ConvexError(`وصل ${arrived} ج.م من تحويلك خلاص، راجع الباقي. لو مش ظاهر حدّث التطبيق`);
    }
    const sender = normalizeAccount(payment.method, args.sender);
    if (sender === null) throw new ConvexError(badSender[payment.method]);
    await updateOrder(ctx, order, { payment: { ...payment, transfer: { state: "sent", sender, at: Date.now() } } });
  },
});

export const changeTransferMethod = mutation({
  args: { orderId: v.id("orders"), method: transferMethod },
  handler: async (ctx, { orderId, method }) => {
    const user = await requireUser(ctx);
    const doc = await ctx.db.get(orderId);
    if (doc === null || doc.userId !== user._id) throw new ConvexError("الطلب غير موجود");
    const order = normalizeOrder(doc);
    if (order.payment.timing !== "prepaid" || !(await switchableMethods(ctx, order)).includes(method)) {
      throw new ConvexError("مينفعش تغير طريقة التحويل دلوقتي");
    }
    await updateOrder(ctx, doc, { payment: { ...order.payment, method } });
  },
});

export const cancel = mutation({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }) => {
    const user = await requireUser(ctx);
    const order = await ctx.db.get(orderId);
    if (order === null || order.userId !== user._id) throw new ConvexError("الطلب غير موجود");
    if (order.status === "cancelled") throw new ConvexError("الطلب ده اتلغى قبل كده");
    if (!canCustomerCancel(order.status)) {
      throw new ConvexError("مينفعش تلغي الطلب بعد ما المحل أكده، كلم خدمة العملاء");
    }
    await updateOrder(ctx, order, {
      status: "cancelled",
      history: [...order.history, { status: "cancelled", at: Date.now(), by: user._id }],
    });
  },
});
