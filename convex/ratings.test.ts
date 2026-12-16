import { expect, test } from "vitest";
import { api } from "./_generated/api";
import type { OrderStatus } from "./lib/orderStatus";
import { seedTestCatalog } from "./test.catalog";
import { createTest } from "./test.setup";

test("only the owner rates a shop in a delivered order, once, and the shop score averages real ratings", async () => {
  const t = createTest();
  await t.run(seedTestCatalog);
  const { userId, otherId, shopId, shopName } = await t.run(async (ctx) => {
    const shop = (await ctx.db.query("shops").first())!;
    return {
      userId: await ctx.db.insert("users", { name: "سارة", phone: "01012345678" }),
      otherId: await ctx.db.insert("users", { name: "علي", phone: "01112345678" }),
      shopId: shop._id,
      shopName: shop.name,
    };
  });
  const insert = (status: OrderStatus) =>
    t.run((ctx) =>
      ctx.db.insert("orders", {
        userId, shopId, shopName, customerName: "سارة", customerPhone: "01012345678",
        address: { street: "شارع النيل" },
        items: [], note: "", subtotal: 50, deliveryFee: 10, total: 60, payment: "cod",
        status, history: [{ status, at: 0, by: userId }],
      }),
    );
  const asUser = t.withIdentity({ subject: `${userId}|session` });
  const asOther = t.withIdentity({ subject: `${otherId}|session` });
  const shopScore = () => t.run(async (ctx) => (await ctx.db.get(shopId))!);

  const onTheWay = await insert("with_driver");
  await expect(asUser.mutation(api.ratings.rate, { orderId: onTheWay, shopId, stars: 5 })).rejects.toThrow("بعد ما يوصلك");

  const first = await insert("delivered");
  await expect(asOther.mutation(api.ratings.rate, { orderId: first, shopId, stars: 1 })).rejects.toThrow("غير موجود");
  await asUser.mutation(api.ratings.rate, { orderId: first, shopId, stars: 4 });
  expect(await shopScore()).toMatchObject({ rating: 4, ratingCount: 1 });
  await expect(asUser.mutation(api.ratings.rate, { orderId: first, shopId, stars: 5 })).rejects.toThrow("قبل كده");

  const second = await insert("delivered");
  await asUser.mutation(api.ratings.rate, { orderId: second, shopId, stars: 5 });
  expect(await shopScore()).toMatchObject({ rating: 4.5, ratingCount: 2 });
});
