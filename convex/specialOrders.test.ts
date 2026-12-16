import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { everyDay, h } from "./seed";
import { seedTestCatalog } from "./test.catalog";
import { modules } from "./test.setup";

const NOON = Date.UTC(2026, 0, 14, 10);

beforeEach(() => vi.useFakeTimers({ now: NOON }));
afterEach(() => vi.useRealTimers());

async function setup() {
  const t = convexTest(schema, modules);
  await t.run(seedTestCatalog);
  const ids = await t.run(async (ctx) => {
    const customerId = await ctx.db.insert("users", { name: "سارة", phone: "01012345678", role: "customer" });
    const otherId = await ctx.db.insert("users", { name: "علي", phone: "01512345678", role: "customer" });
    const adminId = await ctx.db.insert("users", { name: "مدير", phone: "01112345678", role: "admin" });
    const addressId = await ctx.db.insert("addresses", { userId: customerId, street: "شارع المدرسة", lastUsedAt: 1 });
    const driverId = (await ctx.db.query("drivers").first())!._id;
    return { customerId, otherId, adminId, addressId, driverId };
  });
  const as = (id: string) => t.withIdentity({ subject: `${id}|s` });
  const asCustomer = as(ids.customerId);
  const text = (body: string) => [{ kind: "text" as const, text: body }];
  return {
    t, ...ids, text, asCustomer, asOther: as(ids.otherId), asAdmin: as(ids.adminId),
    place: () => asCustomer.mutation(api.specialOrders.place, { addressId: ids.addressId, messages: text("علبة لبن نيدو") }),
  };
}

test("a cancel that loses the race to accept is refused, and a cancelled request can't be bought", async () => {
  const { asCustomer, asAdmin, driverId, place } = await setup();
  const accepted = await place();
  await asAdmin.mutation(api.adminSpecialOrders.accept, { orderId: accepted, driverId });
  await expect(asCustomer.mutation(api.specialOrders.cancel, { orderId: accepted })).rejects.toThrow("المندوب بدأ");

  const cancelled = await place();
  await asCustomer.mutation(api.specialOrders.cancel, { orderId: cancelled });
  await expect(asAdmin.mutation(api.adminSpecialOrders.accept, { orderId: cancelled, driverId })).rejects.toThrow("ملغي");
  await expect(asAdmin.mutation(api.adminSpecialOrders.setPrice, { orderId: cancelled, purchases: 50 })).rejects.toThrow("ملغي");
});

test("a price with the driver is only corrected by an admin who saw it, and the order ends at the corrected total", async () => {
  const { t, asCustomer, asAdmin, driverId, place } = await setup();
  const orderId = await place();
  await expect(asAdmin.mutation(api.adminSpecialOrders.setPrice, { orderId, purchases: 175 })).rejects.toThrow();
  await asAdmin.mutation(api.adminSpecialOrders.accept, { orderId, driverId });
  await asAdmin.mutation(api.adminSpecialOrders.setPrice, { orderId, purchases: 1750 });
  await expect(asAdmin.mutation(api.adminSpecialOrders.setPrice, { orderId, purchases: 175 })).rejects.toThrow("مع المندوب");

  await t.run(async (ctx) => ctx.db.patch((await ctx.db.query("deliverySettings").first())!._id, { fee: 30 }));
  await asAdmin.mutation(api.adminSpecialOrders.setPrice, { orderId, purchases: 175, replaces: 1750 });
  await expect(asAdmin.mutation(api.adminSpecialOrders.setPrice, { orderId, purchases: 1570, replaces: 1750 })).rejects.toThrow("عدّل السعر");
  const order = await asCustomer.query(api.specialOrders.get, { orderId });
  expect(order).toMatchObject({ status: "with_driver", price: { purchases: 175, deliveryFee: 10 } });

  const deliver = (total: number) => asAdmin.mutation(api.adminSpecialOrders.finish, { orderId, status: "delivered", total });
  await expect(deliver(1760)).rejects.toThrow("عدّل السعر");
  await deliver(185);
  await expect(asAdmin.mutation(api.adminSpecialOrders.setPrice, { orderId, purchases: 1, replaces: 175 })).rejects.toThrow("تم التسليم");
});

test("only the customer and staff reach a request, and nobody writes to it once it ends", async () => {
  const { asCustomer, asOther, asAdmin, driverId, place, text } = await setup();
  const orderId = await place();
  expect(await asOther.query(api.specialOrders.get, { orderId })).toBeNull();
  await expect(asOther.mutation(api.specialOrders.send, { orderId, messages: text("؟") })).rejects.toThrow("غير موجود");
  await expect(asOther.mutation(api.specialOrders.cancel, { orderId })).rejects.toThrow("غير موجود");
  await expect(asCustomer.query(api.adminSpecialOrders.get, { orderId })).rejects.toThrow("غير مسموح");
  await expect(asCustomer.mutation(api.adminSpecialOrders.accept, { orderId, driverId })).rejects.toThrow("غير مسموح");

  await asCustomer.mutation(api.specialOrders.cancel, { orderId });
  await expect(asCustomer.mutation(api.specialOrders.send, { orderId, messages: text("استنى") })).rejects.toThrow("خلص");
  await expect(asAdmin.mutation(api.adminSpecialOrders.reply, { orderId, messages: text("حاضر") })).rejects.toThrow("خلص");
});

test("an address pinned outside the delivery area is refused when sending and when changing it", async () => {
  const { t, asCustomer, customerId, addressId, place } = await setup();
  const orderId = await place();
  const outside = { userId: customerId, street: "القرية اللي جنبنا", location: { lat: 30.6339, lng: 31.1048 }, lastUsedAt: 2 };
  const outsideId = await t.run((ctx) => ctx.db.insert("addresses", outside));
  await expect(asCustomer.mutation(api.specialOrders.setAddress, { orderId, addressId: outsideId })).rejects.toThrow("بره منطقة التوصيل");
  await t.run((ctx) => ctx.db.patch(addressId, { location: outside.location }));
  await expect(place()).rejects.toThrow("بره منطقة التوصيل");
});

test("requests are refused outside the opening hours and while paused", async () => {
  const { asAdmin, place } = await setup();
  await asAdmin.mutation(api.adminSpecialOrders.updateSettings, { hours: everyDay(h(14), h(22)) });
  await expect(place()).rejects.toThrow("مقفولة");
  vi.setSystemTime(NOON + 3 * 3_600_000);
  await place();
  await asAdmin.mutation(api.adminSpecialOrders.updateSettings, { paused: true });
  await expect(place()).rejects.toThrow("واقفة");
  await asAdmin.mutation(api.adminSpecialOrders.updateSettings, { paused: false });
  await asAdmin.mutation(api.delivery.update, { paused: true });
  await expect(place()).rejects.toThrow("التوصيل واقف");
});
