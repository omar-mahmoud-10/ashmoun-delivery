import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { seedTestCatalog } from "./test.catalog";
import { modules } from "./test.setup";

async function setup() {
  const t = convexTest(schema, modules);
  await t.run(seedTestCatalog);
  const ids = await t.run(async (ctx) => {
    const customerId = await ctx.db.insert("users", { name: "سارة", phone: "01012345678", role: "customer" });
    const adminId = await ctx.db.insert("users", { name: "مدير", phone: "01112345678", role: "customer" });
    const addressId = await ctx.db.insert("addresses", {
      userId: customerId, street: "شارع المدرسة", lastUsedAt: 1,
    });
    const shops = await ctx.db.query("shops").collect();
    const products = await ctx.db.query("products").collect();
    const drivers = await ctx.db.query("drivers").collect();
    const milk = products.find((p) => p.name === "لبن كامل الدسم 1 لتر")!;
    return {
      customerId, adminId, addressId,
      market: shops.find((s) => s.name === "ماركت البركة")!._id,
      milk: milk._id,
      milkTotal: milk.price + 10,
      driverId: drivers[0]._id,
    };
  });
  await t.mutation(internal.admin.promote, { phone: "+20 111 234 5678" });
  const asCustomer = t.withIdentity({ subject: `${ids.customerId}|s` });
  const asAdmin = t.withIdentity({ subject: `${ids.adminId}|s` });
  const orderId = await asCustomer.mutation(api.orders.place, {
    addressId: ids.addressId, note: "", items: [{ productId: ids.milk, quantity: 1, selections: [] }],
    expectedTotal: ids.milkTotal,
  });
  return { t, asCustomer, asAdmin, orderId, ...ids };
}

describe("admin.setStatus", () => {
  test("moves an order through the flow and records each step", async () => {
    const { asAdmin, asCustomer, orderId, driverId } = await setup();
    await asAdmin.mutation(api.admin.setStatus, { orderId, status: "confirmed" });
    await expect(asAdmin.mutation(api.admin.setStatus, { orderId, status: "with_driver" })).rejects.toThrow("اختار مندوب");
    await asAdmin.mutation(api.admin.setStatus, { orderId, status: "with_driver", driverId });
    await asAdmin.mutation(api.admin.setStatus, { orderId, status: "delivered" });
    const order = await asCustomer.query(api.orders.get, { orderId });
    expect(order?.status).toBe("delivered");
    expect(order?.driver?.name).toBe("محمود حسن");
    expect(order?.history.map((h) => h.status)).toEqual(["created", "confirmed", "with_driver", "delivered"]);
  });

  test("rejects skipped steps and inactive drivers", async () => {
    const { t, asAdmin, orderId, driverId } = await setup();
    await expect(asAdmin.mutation(api.admin.setStatus, { orderId, status: "delivered" })).rejects.toThrow("مينفعش");
    await asAdmin.mutation(api.admin.setStatus, { orderId, status: "confirmed" });
    await t.run((ctx) => ctx.db.patch(driverId, { active: false }));
    await expect(
      asAdmin.mutation(api.admin.setStatus, { orderId, status: "with_driver", driverId }),
    ).rejects.toThrow("اختار مندوب");
  });

  test("customers can't use admin functions", async () => {
    const { asCustomer, orderId } = await setup();
    await expect(asCustomer.mutation(api.admin.setStatus, { orderId, status: "confirmed" })).rejects.toThrow("غير مسموح");
    await expect(asCustomer.query(api.admin.orders, { view: "active" })).rejects.toThrow("غير مسموح");
  });
});

test("removing a shop drops its items and recalculates the totals, but never the last shop", async () => {
  const { t, asAdmin, asCustomer, addressId, market, milk } = await setup();
  const { burger, rings } = await t.run(async (ctx) => {
    const settings = (await ctx.db.query("deliverySettings").first())!;
    await ctx.db.patch(settings._id, { extraShopFee: 4 });
    const burger = (await ctx.db.query("shops").collect()).find((s) => s.name === "برجر الميدان")!;
    await ctx.db.patch(burger._id, { hours: (await ctx.db.get(market))!.hours });
    const rings = (await ctx.db.query("products").collect()).find((p) => p.name === "حلقات بصل")!;
    return { burger: burger._id, rings: rings._id };
  });
  const items = [
    { productId: milk, quantity: 1, selections: [] },
    { productId: rings, quantity: 2, selections: [] },
  ];
  const orderId = await asCustomer.mutation(api.orders.place, { addressId, note: "", items, expectedTotal: 42 + 60 + 10 + 4 });
  await asAdmin.mutation(api.admin.setStatus, { orderId, status: "confirmed" });

  await asAdmin.mutation(api.admin.removeShop, { orderId, shopId: burger });
  const order = await asCustomer.query(api.orders.get, { orderId });
  expect(order).toMatchObject({ subtotal: 42, total: 52, shops: [{ shopId: market }], removedShops: [{ shopId: burger }] });
  expect(order?.items.map((i) => i.productId)).toEqual([milk]);
  await expect(asAdmin.mutation(api.admin.removeShop, { orderId, shopId: market })).rejects.toThrow("آخر محل");
});

test("admin.orders lists active orders and finished ones separately", async () => {
  const { asAdmin, orderId } = await setup();
  expect((await asAdmin.query(api.admin.orders, { view: "active" })).map((o) => o._id)).toEqual([orderId]);
  await asAdmin.mutation(api.admin.setStatus, { orderId, status: "cancelled" });
  expect(await asAdmin.query(api.admin.orders, { view: "active" })).toEqual([]);
  expect((await asAdmin.query(api.admin.orders, { view: "done" })).map((o) => o._id)).toEqual([orderId]);
});

test("a device's push token belongs to whoever signed in last, and is dropped on sign-out", async () => {
  const { t, asCustomer, asAdmin, customerId, adminId } = await setup();
  const owners = () => t.run(async (ctx) => (await ctx.db.query("pushTokens").collect()).map((r) => [r.token, r.userId]));
  await asCustomer.mutation(api.users.savePushToken, { token: "ExponentPushToken[device1]" });
  await asCustomer.mutation(api.users.savePushToken, { token: "ExponentPushToken[device1]" });
  expect(await owners()).toEqual([["ExponentPushToken[device1]", customerId]]);
  await asAdmin.mutation(api.users.savePushToken, { token: "ExponentPushToken[device1]" });
  expect(await owners()).toEqual([["ExponentPushToken[device1]", adminId]]);
  await asCustomer.mutation(api.users.removePushToken, { token: "ExponentPushToken[device1]" });
  expect(await owners()).toHaveLength(1);
  await asAdmin.mutation(api.users.removePushToken, { token: "ExponentPushToken[device1]" });
  expect(await owners()).toEqual([]);
  await expect(asCustomer.mutation(api.users.savePushToken, { token: "garbage" })).rejects.toThrow();
});

test("pushes announce the status that triggered them and forget devices reported gone at once or in a receipt", async () => {
  vi.useFakeTimers();
  const { t, asCustomer, asAdmin, orderId, driverId } = await setup();
  for (const device of ["live", "gone", "goneLater"]) {
    await asCustomer.mutation(api.users.savePushToken, { token: `ExponentPushToken[${device}]` });
  }
  const gone = { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } };
  const bodies: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
    if (url.endsWith("/getReceipts")) {
      const { ids }: { ids: string[] } = JSON.parse(init.body);
      return Response.json({ data: Object.fromEntries(ids.map((id) => [id, id.endsWith("[goneLater]") ? gone : { status: "ok" }])) });
    }
    const messages: { to: string; body: string }[] = JSON.parse(init.body);
    bodies.push(...messages.filter((m) => m.to.endsWith("[live]")).map((m) => m.body));
    return Response.json({ data: messages.map(({ to }) => (to.endsWith("[gone]") ? gone : { status: "ok", id: to })) });
  });
  await asAdmin.mutation(api.admin.setStatus, { orderId, status: "confirmed" });
  await asAdmin.mutation(api.admin.setStatus, { orderId, status: "with_driver", driverId });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(bodies).toEqual(["حالة طلبك: مؤكد", "حالة طلبك: مع المندوب"]);
  expect(await t.run(async (ctx) => (await ctx.db.query("pushTokens").collect()).map((r) => r.token))).toEqual([
    "ExponentPushToken[live]",
  ]);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("a new order is pushed to admins only, and opens the admin page", async () => {
  vi.useFakeTimers();
  const { t, asCustomer, asAdmin, addressId, milk, milkTotal } = await setup();
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  await asCustomer.mutation(api.users.savePushToken, { token: "ExponentPushToken[customer]" });
  await asAdmin.mutation(api.users.savePushToken, { token: "ExponentPushToken[admin]" });
  const sent: { to: string; data: Record<string, string> }[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    sent.push(...JSON.parse(init.body));
    return new Response(JSON.stringify({ data: sent.map(() => ({ status: "ok" })) }));
  });
  const items = [{ productId: milk, quantity: 1, selections: [] }];
  const adminOrderId = await asCustomer.mutation(api.orders.place, { addressId, note: "", items, expectedTotal: milkTotal });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(sent.map(({ to, data }) => ({ to, data }))).toEqual([{ to: "ExponentPushToken[admin]", data: { adminOrderId } }]);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("a driver phone can only be added once", async () => {
  const { asAdmin } = await setup();
  await asAdmin.mutation(api.admin.addDriver, { name: "كريم", phone: "01234567890" });
  await expect(asAdmin.mutation(api.admin.addDriver, { name: "كريم تاني", phone: "+20 123 456 7890" })).rejects.toThrow("قبل كده");
});

test("correcting a driver's number reaches the order being delivered, and can't take another driver's number", async () => {
  const { t, asAdmin, asCustomer, orderId, driverId } = await setup();
  const otherPhone = await t.run(async (ctx) => (await ctx.db.query("drivers").collect()).find((d) => d._id !== driverId)!.phone);
  await asAdmin.mutation(api.admin.setStatus, { orderId, status: "confirmed" });
  await asAdmin.mutation(api.admin.setStatus, { orderId, status: "with_driver", driverId });
  await asAdmin.mutation(api.admin.updateDriver, { driverId, name: "محمود حسن علي", phone: "01200000000" });
  const order = await asCustomer.query(api.orders.get, { orderId });
  expect(order?.driver).toEqual({ name: "محمود حسن علي", phone: "01200000000" });
  await expect(asAdmin.mutation(api.admin.updateDriver, { driverId, name: "محمود", phone: otherPhone })).rejects.toThrow("فيه مندوب بالرقم ده");
});
