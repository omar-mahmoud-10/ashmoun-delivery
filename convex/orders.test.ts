import { convexTest } from "convex-test";
import type { FunctionArgs } from "convex/server";
import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { seedTestCatalog } from "./test.catalog";
import { modules } from "./test.setup";

async function setup() {
  const t = convexTest(schema, modules);
  await t.run(seedTestCatalog);
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", { name: "سارة", phone: "01012345678", role: "customer" });
    const otherId = await ctx.db.insert("users", { name: "علي", phone: "01112345678", role: "customer" });
    const addressId = await ctx.db.insert("addresses", {
      userId, street: "شارع المدرسة", lastUsedAt: 1,
    });
    const otherAddressId = await ctx.db.insert("addresses", {
      userId: otherId, street: "شارع النيل", lastUsedAt: 1,
    });
    const shops = await ctx.db.query("shops").collect();
    const products = await ctx.db.query("products").collect();
    const shop = (name: string) => shops.find((s) => s.name === name)!;
    const product = (name: string) => products.find((p) => p.name === name)!._id;
    return {
      userId, otherId, addressId, otherAddressId,
      market: shop("ماركت البركة")._id,
      burger: shop("برجر الميدان")._id,
      sweets: shop("حلواني الشروق")._id,
      milk: product("لبن كامل الدسم 1 لتر"),
      bread: product("عيش بلدي (5 أرغفة)"),
      basbousa: product("بسبوسة بالقشطة"),
      rings: product("حلقات بصل"),
    };
  });
  const asUser = t.withIdentity({ subject: `${ids.userId}|session` });
  return { t, asUser, ...ids };
}

type Caller = Awaited<ReturnType<typeof setup>>["asUser"];
type PlaceArgs = Omit<FunctionArgs<typeof api.orders.place>, "expectedTotal">;

async function place(caller: Caller, args: PlaceArgs) {
  const quote = await caller.query(api.orders.quote, { items: args.items });
  const expectedTotal = quote.kind === "ok" ? quote.total : 0;
  return await caller.mutation(api.orders.place, { ...args, expectedTotal });
}

const line = (productId: Id<"products">, quantity = 1) => ({ productId, quantity, selections: [] });

describe("orders.quote", () => {
  test("prices the cart from current product data", async () => {
    const { t, asUser, market, milk } = await setup();
    await t.run((ctx) => ctx.db.patch(milk, { price: 50 }));
    expect(await asUser.query(api.orders.quote, { items: [line(milk, 2)] })).toMatchObject({
      kind: "ok", unitPrices: [50], subtotal: 100, shops: [{ id: market, paused: false }],
    });
  });

  test("still answers app builds that send the cart's one shop", async () => {
    const { asUser, market, milk } = await setup();
    expect(await asUser.query(api.orders.quote, { shopId: market, items: [line(milk)] })).toMatchObject({
      kind: "ok", paused: false, hours: expect.any(Array),
    });
  });

  test("explains a product removed from the menu", async () => {
    const { t, asUser, milk } = await setup();
    await t.run((ctx) => ctx.db.delete(milk));
    expect(await asUser.query(api.orders.quote, { items: [line(milk)] })).toMatchObject({
      kind: "invalid", message: expect.stringContaining("اتشال"),
    });
  });
});

describe("orders.place", () => {
  test("charges the single delivery fee, refuses while delivery is paused or the total moved", async () => {
    const { t, asUser, addressId, milk, bread } = await setup();
    const args = { addressId, note: " بسرعة ", items: [line(milk, 2), line(bread)] };
    const orderId = await place(asUser, args);
    const order = await asUser.query(api.orders.get, { orderId });
    expect(order).toMatchObject({
      subtotal: 94, deliveryFee: 10, total: 104, payment: { timing: "door", method: "cash" }, status: "created", note: "بسرعة",
      address: { street: "شارع المدرسة" }, customerPhone: "01012345678",
    });
    expect(order?.history).toHaveLength(1);

    const settings = await t.run(async (ctx) => (await ctx.db.query("deliverySettings").first())!._id);
    await t.run((ctx) => ctx.db.patch(settings, { paused: true }));
    await expect(place(asUser, args)).rejects.toThrow("التوصيل واقف");

    await t.run((ctx) => ctx.db.patch(settings, { paused: false, fee: 15 }));
    await expect(asUser.mutation(api.orders.place, { ...args, expectedTotal: 104 })).rejects.toThrow("الإجمالي اتغير");
  });

  test("places one order per key for the customer who sent it, and none once it has said the order never arrived", async () => {
    const { t, asUser, otherId, addressId, otherAddressId, milk } = await setup();
    const args = { addressId, note: "", items: [line(milk)], key: "k1" };
    const orderId = await place(asUser, args);
    await t.run((ctx) => ctx.db.patch(milk, { price: 99, available: false }));
    expect(await place(asUser, args)).toBe(orderId);
    await t.run((ctx) => ctx.db.patch(milk, { available: true }));
    expect(await place(asUser, { ...args, key: "k2" })).not.toBe(orderId);

    expect(await asUser.mutation(api.orders.settle, { key: "late" })).toBeNull();
    await expect(place(asUser, { ...args, key: "late" })).rejects.toThrow("ماتسجلش");

    const asOther = t.withIdentity({ subject: `${otherId}|session` });
    expect(await place(asOther, { ...args, addressId: otherAddressId })).not.toBe(orderId);
    expect(await asUser.mutation(api.orders.settle, { key: "k1" })).toBe(orderId);
    expect(await asUser.query(api.orders.mine, {})).toHaveLength(2);
  });

  test("keeps each dish's note on its own order item", async () => {
    const { asUser, addressId, milk } = await setup();
    const items = [{ ...line(milk), note: "  من غير سكر " }, line(milk, 2)];
    const orderId = await place(asUser, { addressId, note: "", items });
    const order = await asUser.query(api.orders.get, { orderId });
    expect(order?.items.map((i) => [i.quantity, i.note])).toEqual([[1, "من غير سكر"], [2, undefined]]);
  });

  test("charges one extra-shop fee per shop after the first and keeps each item's shop", async () => {
    const { t, asUser, market, burger, addressId, milk, rings } = await setup();
    await t.run(async (ctx) => {
      const settings = (await ctx.db.query("deliverySettings").first())!;
      await ctx.db.patch(settings._id, { extraShopFee: 4 });
      await ctx.db.patch(burger, { hours: (await ctx.db.get(market))!.hours });
    });
    const items = [line(milk, 2), line(rings)];
    const orderId = await place(asUser, { addressId, note: "", items });
    const order = await asUser.query(api.orders.get, { orderId });
    expect(order).toMatchObject({
      subtotal: 114, deliveryFee: 10, extraShopFee: 4, total: 128,
      shops: [{ shopId: market }, { shopId: burger }],
    });
    expect(order?.items.map((i) => i.shopId)).toEqual([market, burger]);

    await t.run(async (ctx) => ctx.db.patch((await ctx.db.query("deliverySettings").first())!._id, { extraShopFee: 6 }));
    await expect(asUser.mutation(api.orders.place, { addressId, note: "", items, expectedTotal: order!.total })).rejects.toThrow(
      "الإجمالي اتغير",
    );
  });

  test("rejects a closed (paused) shop", async () => {
    const { asUser, addressId, basbousa } = await setup();
    await expect(
      place(asUser, { addressId, note: "", items: [line(basbousa)] }),
    ).rejects.toThrow("واقف");
  });

  test("rejects a shop outside its hours", async () => {
    const { t, asUser, market, addressId, milk } = await setup();
    await t.run((ctx) => ctx.db.patch(market, { hours: [] }));
    await expect(
      place(asUser, { addressId, note: "", items: [line(milk)] }),
    ).rejects.toThrow("مقفول");
  });

  test("places an order under a shop's stored minimum", async () => {
    const { t, asUser, market, addressId, bread } = await setup();
    await t.run((ctx) => ctx.db.patch(market, { minOrder: 100 }));
    await expect(place(asUser, { addressId, note: "", items: [line(bread)] })).resolves.toBeTruthy();
  });

  test("rejects someone else's address and bad quantities", async () => {
    const { asUser, addressId, otherAddressId, milk } = await setup();
    await expect(
      place(asUser, { addressId: otherAddressId, note: "", items: [line(milk)] }),
    ).rejects.toThrow("العنوان");
    await expect(
      place(asUser, { addressId, note: "", items: [line(milk, 0.5)] }),
    ).rejects.toThrow("كمية");
  });

  test("an address pinned outside the delivery area can't be saved or ordered to, one inside can", async () => {
    const { t, asUser, addressId, milk } = await setup();
    const inTown = { lat: 30.6339, lng: 31.0848 };
    const nextVillage = { lat: 30.6339, lng: 31.1048 };
    const order = { addressId, note: "", items: [line(milk)] };

    await expect(asUser.mutation(api.addresses.create, { street: "شارع البحر", location: nextVillage })).rejects.toThrow("بره منطقة التوصيل");
    await expect(asUser.mutation(api.addresses.update, { addressId, street: "شارع البحر", location: nextVillage })).rejects.toThrow("بره منطقة التوصيل");

    await t.run((ctx) => ctx.db.patch(addressId, { location: nextVillage }));
    await expect(place(asUser, order)).rejects.toThrow("بره منطقة التوصيل");

    await asUser.mutation(api.addresses.update, { addressId, street: "شارع البحر" });
    await expect(place(asUser, order)).resolves.toBeTruthy();

    await asUser.mutation(api.addresses.update, { addressId, street: "شارع البحر", location: inTown });
    await asUser.mutation(api.addresses.update, { addressId, street: "شارع البنك" });
    expect((await t.run((ctx) => ctx.db.get(addressId)))?.location).toEqual(inTown);
    await expect(place(asUser, order)).resolves.toBeTruthy();
  });

  test("other users can't read the order", async () => {
    const { t, asUser, addressId, milk } = await setup();
    const orderId = await place(asUser, { addressId, note: "", items: [line(milk)] });
    const otherId = await t.run(async (ctx) => (await ctx.db.query("users").collect())[1]._id);
    expect(await t.withIdentity({ subject: `${otherId}|s` }).query(api.orders.get, { orderId })).toBeNull();
  });
});

describe("orders.cancel", () => {
  test("customers can cancel while the order is created, not after it's confirmed", async () => {
    const { t, asUser, addressId, milk } = await setup();
    const first = await place(asUser, { addressId, note: "", items: [line(milk)] });
    await asUser.mutation(api.orders.cancel, { orderId: first });
    expect((await asUser.query(api.orders.get, { orderId: first }))?.status).toBe("cancelled");
    await expect(asUser.mutation(api.orders.cancel, { orderId: first })).rejects.toThrow("اتلغى قبل كده");

    const second = await place(asUser, { addressId, note: "", items: [line(milk)] });
    await t.run((ctx) => ctx.db.patch(second, { status: "confirmed" }));
    await expect(asUser.mutation(api.orders.cancel, { orderId: second })).rejects.toThrow("مينفعش");
  });

  test("other users can't cancel someone's order", async () => {
    const { t, asUser, addressId, milk } = await setup();
    const orderId = await place(asUser, { addressId, note: "", items: [line(milk)] });
    const otherId = await t.run(async (ctx) => (await ctx.db.query("users").collect())[1]._id);
    await expect(
      t.withIdentity({ subject: `${otherId}|s` }).mutation(api.orders.cancel, { orderId }),
    ).rejects.toThrow("غير موجود");
  });
});
