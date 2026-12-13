import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { seedTestCatalog } from "./test.catalog";
import { modules } from "./test.setup";

async function setup() {
  const t = convexTest(schema, modules);
  await t.run(seedTestCatalog);
  const ids = await t.run(async (ctx) => {
    const adminId = await ctx.db.insert("users", { name: "مدير", phone: "01112345678", role: "admin" });
    const customerId = await ctx.db.insert("users", { name: "سارة", phone: "01012345678", role: "customer" });
    const shop = (await ctx.db.query("shops").first())!;
    const product = (await ctx.db.query("products").first())!;
    return { adminId, customerId, shopId: shop._id, productId: product._id };
  });
  return {
    t,
    asAdmin: t.withIdentity({ subject: `${ids.adminId}|s` }),
    asCustomer: t.withIdentity({ subject: `${ids.customerId}|s` }),
    ...ids,
  };
}

test("admins set the delivery fee and pause, pause shops and change products", async () => {
  const { t, asAdmin, asCustomer, shopId, productId } = await setup();
  await asAdmin.mutation(api.delivery.update, { fee: 12 });
  await asAdmin.mutation(api.delivery.update, { paused: true, minutes: 25 });
  await asAdmin.mutation(api.adminCatalog.setShopPaused, { shopId, paused: true });
  await asAdmin.mutation(api.adminCatalog.renameShop, { shopId, name: "  كشري بركة السبع " });
  await asAdmin.mutation(api.adminCatalog.updateProduct, { productId, price: 99 });
  await asAdmin.mutation(api.adminCatalog.updateProduct, { productId, available: false });
  const [shop, product] = await t.run(async (ctx) => Promise.all([ctx.db.get(shopId), ctx.db.get(productId)]));
  expect([shop?.paused, shop?.name, product?.price, product?.available]).toEqual([true, "كشري بركة السبع", 99, false]);
  expect(await asCustomer.query(api.delivery.get, {})).toEqual({ extraShopFee: 0, fee: 12, paused: true, minutes: 25 });
});

test("rejects bad values and non-admins", async () => {
  const { asAdmin, asCustomer, shopId, productId } = await setup();
  await expect(asAdmin.mutation(api.adminCatalog.renameShop, { shopId, name: "   " })).rejects.toThrow();
  await expect(asCustomer.mutation(api.adminCatalog.renameShop, { shopId, name: "محل" })).rejects.toThrow("غير مسموح");
  await expect(asAdmin.mutation(api.delivery.update, { fee: -5 })).rejects.toThrow();
  await expect(asAdmin.mutation(api.delivery.update, { minutes: 0 })).rejects.toThrow();
  await expect(asAdmin.mutation(api.adminCatalog.updateProduct, { productId, price: 0 })).rejects.toThrow();
  await expect(asCustomer.mutation(api.delivery.update, { fee: 10 })).rejects.toThrow("غير مسموح");
});

test("a product's price keeps two decimals and can't round down to nothing", async () => {
  const { t, asAdmin, productId } = await setup();
  await asAdmin.mutation(api.adminCatalog.updateProduct, { productId, price: 12.345 });
  expect((await t.run((ctx) => ctx.db.get(productId)))?.price).toBe(12.35);
  await expect(asAdmin.mutation(api.adminCatalog.updateProduct, { productId, price: 0.001 })).rejects.toThrow("السعر لازم يكون من 1");
});

test("a price can't drop below what discount options subtract", async () => {
  const { t, asAdmin } = await setup();
  const kofta = await t.run(async (ctx) => (await ctx.db.query("products").collect()).find((p) => p.name === "كفتة بالكيلو")!._id);
  await expect(asAdmin.mutation(api.adminCatalog.updateProduct, { productId: kofta, price: 280 })).rejects.toThrow("285");
  await asAdmin.mutation(api.adminCatalog.updateProduct, { productId: kofta, price: 300 });
  await t.run((ctx) =>
    ctx.db.patch(kofta, {
      optionGroups: [
        { key: "d", name: "خصم", min: 0, max: 2, options: [{ key: "a", name: "أ", priceDelta: -40 }, { key: "b", name: "ب", priceDelta: -40 }] },
      ],
    }),
  );
  await expect(asAdmin.mutation(api.adminCatalog.updateProduct, { productId: kofta, price: 50 })).rejects.toThrow("80");
});

test("only admins edit the home page", async () => {
  const { asAdmin, asCustomer, shopId } = await setup();
  const sectionId = await asAdmin.mutation(api.home.createSection, { title: "محلات مختارة", kind: "shops" });
  await expect(asCustomer.mutation(api.home.addSectionEntry, { sectionId, id: shopId })).rejects.toThrow("غير مسموح");
  await expect(asCustomer.mutation(api.home.createSection, { title: "عروض", kind: "products" })).rejects.toThrow("غير مسموح");
  await expect(asCustomer.query(api.home.adminHome, {})).rejects.toThrow("غير مسموح");
  await asAdmin.mutation(api.home.addSectionEntry, { sectionId, id: shopId });
  expect((await asCustomer.query(api.home.home, {})).sections.map((s) => s.title)).toEqual(["محلات مختارة"]);
});
