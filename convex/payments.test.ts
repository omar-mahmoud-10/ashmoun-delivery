import { expect, onTestFinished, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { refundDue, refundTargets, type PaymentChoice } from "./lib/payment";
import { seedTestCatalog } from "./test.catalog";
import { createTest } from "./test.setup";

const WALLET = "01055555555";

async function setup() {
  const t = createTest();
  await t.run(seedTestCatalog);
  const ids = await t.run(async (ctx) => {
    const customerId = await ctx.db.insert("users", { name: "سارة", phone: "01012345678", role: "customer" });
    const adminId = await ctx.db.insert("users", { name: "مدير", phone: "01112345678", role: "customer" });
    const addressId = await ctx.db.insert("addresses", { userId: customerId, street: "شارع المدرسة", lastUsedAt: 1 });
    const shops = await ctx.db.query("shops").collect();
    const market = shops.find((s) => s.name === "ماركت البركة")!;
    const burger = shops.find((s) => s.name === "برجر الميدان")!;
    await ctx.db.patch(burger._id, { hours: market.hours });
    const products = await ctx.db.query("products").collect();
    const driver = (await ctx.db.query("drivers").first())!;
    return {
      customerId, adminId, addressId, market: market._id, burger: burger._id, driverId: driver._id,
      milk: products.find((p) => p.name === "لبن كامل الدسم 1 لتر")!._id,
      rings: products.find((p) => p.name === "حلقات بصل")!._id,
    };
  });
  await t.mutation(internal.admin.promote, { phone: "01112345678" });
  const asCustomer = t.withIdentity({ subject: `${ids.customerId}|s` });
  const asAdmin = t.withIdentity({ subject: `${ids.adminId}|s` });

  const place = (products: Id<"products">[], expectedTotal: number, payment?: PaymentChoice) =>
    asCustomer.mutation(api.orders.place, {
      addressId: ids.addressId, note: "", expectedTotal, payment,
      items: products.map((productId) => ({ productId, quantity: 1, selections: [] })),
    });
  const read = async (orderId: Id<"orders">) => (await asAdmin.query(api.admin.order, { orderId }))!;
  const report = async (orderId: Id<"orders">, sender = "01012345678") => {
    await asCustomer.mutation(api.orders.reportTransfer, { orderId, sender });
    const { payment } = await read(orderId);
    if (payment.timing !== "prepaid" || payment.transfer.state !== "sent") throw new Error("not reported");
    return payment.transfer.at;
  };
  return { t, asCustomer, asAdmin, place, read, report, ...ids };
}

const prepaid = { timing: "prepaid", method: "wallet" } as const;

test("the server decides who pays first: by the limit, the shops and the accounts that are on", async () => {
  const { asAdmin, place, read, milk, rings, burger } = await setup();
  await asAdmin.mutation(api.payments.update, { limit: 60 });
  expect((await read(await place([milk, rings], 82))).payment).toEqual({ timing: "door", method: "cash" });
  await expect(asAdmin.mutation(api.payments.update, { wallet: { on: true, account: "" } })).rejects.toThrow("المحفظة");

  await asAdmin.mutation(api.payments.update, { wallet: { on: true, account: "+20 10 5555 5555" } });
  await expect(place([milk, rings], 82)).rejects.toThrow("حدّث التطبيق");
  await expect(place([milk, rings], 82, { timing: "door", method: "cash" })).rejects.toThrow("طريقة الدفع اتغيرت");
  await expect(place([milk, rings], 82, { timing: "prepaid", method: "instapay" })).rejects.toThrow("مش متاح");
  await asAdmin.mutation(api.adminCatalog.setShopTransfer, { shopId: burger, method: "wallet", accepts: false });
  await expect(place([milk, rings], 82, prepaid)).rejects.toThrow("برجر الميدان");
  expect((await read(await place([milk], 52))).payment).toEqual({ timing: "door", method: "cash" });

  await asAdmin.mutation(api.payments.update, { limit: 52 });
  expect((await read(await place([milk], 52, prepaid))).payment).toMatchObject({ timing: "prepaid", transfer: { state: "awaiting" } });
});

test("a prepaid order starts only after its money arrives, and what is owed back stays visible until it is returned", async () => {
  const { asAdmin, asCustomer, place, read, report, milk, rings, burger } = await setup();
  await asAdmin.mutation(api.payments.update, { limit: 60, wallet: { on: true, account: WALLET } });
  const orderId = await place([milk, rings], 82, prepaid);
  await expect(asAdmin.mutation(api.admin.setStatus, { orderId, status: "confirmed" })).rejects.toThrow("الفلوس وصلت");

  const firstReport = await report(orderId);
  await new Promise((done) => setTimeout(done, 2));
  const secondReport = await report(orderId, "01212345678");
  await expect(
    asAdmin.mutation(api.admin.reviewTransfer, { orderId, arrived: null, reportedAt: firstReport }),
  ).rejects.toThrow("عدّل");
  await expect(asAdmin.mutation(api.admin.removeShop, { orderId, shopId: burger })).rejects.toThrow("تحويل");
  await asAdmin.mutation(api.admin.reviewTransfer, { orderId, arrived: 82, reportedAt: secondReport });
  expect((await read(orderId)).status).toBe("confirmed");
  await expect(report(orderId)).rejects.toThrow("اتأكد");

  await asAdmin.mutation(api.admin.removeShop, { orderId, shopId: burger });
  expect(refundDue(await read(orderId))).toBe(30);
  await asAdmin.mutation(api.admin.recordRefund, { orderId, amount: 30 });
  await asAdmin.mutation(api.admin.setStatus, { orderId, status: "cancelled" });
  expect(refundDue(await read(orderId))).toBe(52);
  await expect(asAdmin.mutation(api.admin.recordRefund, { orderId, amount: 30 })).rejects.toThrow("اتغير");
  expect((await asAdmin.query(api.admin.orders, { view: "active" })).map((o) => o._id)).toEqual([orderId]);
  await asAdmin.mutation(api.admin.recordRefund, { orderId, amount: 52 });
  expect(await asAdmin.query(api.admin.orders, { view: "active" })).toEqual([]);

  const shrunkId = await place([milk, rings], 82, prepaid);
  await asAdmin.mutation(api.admin.removeShop, { orderId: shrunkId, shopId: burger });
  const lateReport = await report(shrunkId);
  await asAdmin.mutation(api.admin.reviewTransfer, { orderId: shrunkId, arrived: null, reportedAt: lateReport });
  await asAdmin.mutation(api.admin.reviewTransfer, { orderId: shrunkId, arrived: 82, reportedAt: lateReport });
  expect(refundDue(await read(shrunkId))).toBe(30);

  const cancelledId = await place([milk, rings], 82, prepaid);
  await asCustomer.mutation(api.orders.cancel, { orderId: cancelledId });
  const reportedAt = await report(cancelledId);
  await asAdmin.mutation(api.admin.reviewTransfer, { orderId: cancelledId, arrived: 50, reportedAt });
  const cancelled = await read(cancelledId);
  expect([cancelled.status, refundDue(cancelled)]).toEqual(["cancelled", 50]);
});

test("money that arrives short or unreported is kept, counted once, and goes back to whoever sent it", async () => {
  const { asAdmin, asCustomer, place, read, report, milk, rings, burger } = await setup();
  await asAdmin.mutation(api.payments.update, { limit: 60, wallet: { on: true, account: WALLET } });
  const placeShort = async () => {
    const orderId = await place([milk, rings], 82, prepaid);
    await asAdmin.mutation(api.admin.reviewTransfer, { orderId, arrived: 60.5, reportedAt: await report(orderId) });
    return orderId;
  };
  const record = (orderId: Id<"orders">, arrived: number, arrivedBefore: number) =>
    asAdmin.mutation(api.admin.recordTransfer, { orderId, method: "wallet", sender: "01212345678", arrived, arrivedBefore });

  const targets = async (id: Id<"orders">) => {
    const { payment, ...order } = await read(id);
    return payment.timing === "prepaid" ? refundTargets({ ...order, payment }) : [];
  };

  const orderId = await placeShort();
  expect(await read(orderId)).toMatchObject({ status: "created", payment: { transfer: { state: "awaiting" } } });
  await expect(report(orderId)).rejects.toThrow("60.5");
  await expect(record(orderId, 21.5, 0)).rejects.toThrow("اتغيرت");
  await record(orderId, 21.5, 60.5);
  expect(await read(orderId)).toMatchObject({ status: "confirmed", payment: { transfer: { amount: 82 } } });
  await asAdmin.mutation(api.admin.setStatus, { orderId, status: "cancelled" });
  expect(await targets(orderId)).toEqual([
    { sender: "01212345678", amount: 21.5 },
    { sender: "01012345678", amount: 60.5 },
  ]);

  const coveredId = await placeShort();
  await asAdmin.mutation(api.admin.removeShop, { orderId: coveredId, shopId: burger });
  const covered = await read(coveredId);
  expect([covered.status, refundDue(covered)]).toEqual(["confirmed", 8.5]);
  await asAdmin.mutation(api.admin.recordRefund, { orderId: coveredId, amount: 8.5 });
  await record(coveredId, 21.5, 60.5);
  expect(await targets(coveredId)).toEqual([{ sender: "01212345678", amount: 21.5 }]);

  const reportedId = await placeShort();
  await asCustomer.mutation(api.orders.reportTransfer, { orderId: reportedId, sender: "01012345678", arrivedBefore: 60.5 });
  const reported = await read(reportedId);
  if (reported.payment.timing !== "prepaid" || reported.payment.transfer.state !== "sent") throw new Error("not reported");
  const review = { orderId: reportedId, arrived: 82, reportedAt: reported.payment.transfer.at };
  await expect(asAdmin.mutation(api.admin.reviewTransfer, review)).rejects.toThrow("اتغيرت");
  await asCustomer.mutation(api.orders.cancel, { orderId: reportedId });
  expect(refundDue(await read(reportedId))).toBe(60.5);
});

test("the customer switches the transfer method only before any money, and only to one every shop takes", async () => {
  const { asAdmin, asCustomer, place, read, report, milk, rings, burger } = await setup();
  const instapay = { on: true, account: "hatly@instapay" };
  await asAdmin.mutation(api.payments.update, { limit: 60, wallet: { on: true, account: WALLET }, instapay });
  const orderId = await place([milk, rings], 82, prepaid);
  const change = (method: "wallet" | "instapay") => asCustomer.mutation(api.orders.changeTransferMethod, { orderId, method });

  await asAdmin.mutation(api.adminCatalog.setShopTransfer, { shopId: burger, method: "instapay", accepts: false });
  await expect(change("instapay")).rejects.toThrow("مينفعش");
  await asAdmin.mutation(api.adminCatalog.setShopTransfer, { shopId: burger, method: "instapay", accepts: true });
  await change("instapay");
  expect((await read(orderId)).payment).toMatchObject({ method: "instapay" });
  await report(orderId, "sara@instapay");
  await expect(change("wallet")).rejects.toThrow("مينفعش");
});

test("an order that chose a transfer at the door can't be delivered without saying how it was paid", async () => {
  const { asAdmin, place, read, milk, driverId } = await setup();
  await asAdmin.mutation(api.payments.update, { wallet: { on: true, account: WALLET } });
  const orderId = await place([milk], 52, { timing: "door", method: "wallet" });
  await asAdmin.mutation(api.admin.setStatus, { orderId, status: "confirmed" });
  await asAdmin.mutation(api.admin.setStatus, { orderId, status: "with_driver", driverId });
  await expect(asAdmin.mutation(api.admin.setStatus, { orderId, status: "delivered" })).rejects.toThrow("دفع إزاي");
  await asAdmin.mutation(api.admin.setStatus, { orderId, status: "delivered", paidBy: "cash" });
  expect((await read(orderId)).payment).toEqual({ timing: "door", method: "wallet", paidBy: "cash" });
});

test("analytics hears of each status once, under the customer, with nothing that says who or where they are", async () => {
  vi.stubEnv("POSTHOG_PROJECT_TOKEN", "phc_test");
  onTestFinished(() => void vi.unstubAllEnvs());
  const { t, asAdmin, asCustomer, customerId, addressId, report, milk, rings, burger } = await setup();
  await asAdmin.mutation(api.payments.update, { limit: 60, wallet: { on: true, account: WALLET } });
  const send = () =>
    asCustomer.mutation(api.orders.place, {
      addressId, note: "الدور التالت", expectedTotal: 82, payment: prepaid, key: "one",
      items: [milk, rings].map((productId) => ({ productId, quantity: 1, selections: [] })),
    });
  const orderId = await send();
  await send();
  await asAdmin.mutation(api.admin.reviewTransfer, { orderId, arrived: 82, reportedAt: await report(orderId) });
  await asAdmin.mutation(api.admin.removeShop, { orderId, shopId: burger });
  await asAdmin.mutation(api.admin.setStatus, { orderId, status: "cancelled" });

  const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  const sent = scheduled.flatMap(({ args: [args] }) => (args.distinctId === undefined ? [] : [args]));
  expect(sent.map(({ distinctId, properties }) => [distinctId, JSON.parse(properties).status])).toEqual([
    [customerId, "created"],
    [customerId, "confirmed"],
    [customerId, "cancelled"],
  ]);
  expect(JSON.stringify(sent)).not.toMatch(/سارة|مدير|01\d{9}|شارع|الدور/);
});
