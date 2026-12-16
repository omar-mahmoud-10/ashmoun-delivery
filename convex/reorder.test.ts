import { expect, test } from "vitest";
import { api } from "./_generated/api";
import { seedTestCatalog } from "./test.catalog";
import { createTest } from "./test.setup";

test("order again uses today's prices and options and leaves out a sold-out dish", async () => {
  const t = createTest();
  await t.run(seedTestCatalog);
  const { userId, orderId } = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", { name: "سارة", phone: "01012345678" });
    const shop = (await ctx.db.query("shops").collect()).find((s) => s.name === "برجر الميدان")!;
    const products = await ctx.db.query("products").withIndex("by_shop", (q) => q.eq("shopId", shop._id)).collect();
    const burger = products.find((p) => p.name === "كلاسيك برجر")!;
    const rings = products.find((p) => p.name === "حلقات بصل")!;
    const selections = [
      { groupKey: "patty", optionKeys: ["double"] },
      { groupKey: "extras", optionKeys: ["cheese"] },
    ];
    const orderId = await ctx.db.insert("orders", {
      userId, shopId: shop._id, shopName: shop.name, customerName: "سارة", customerPhone: "01012345678",
      address: { street: "شارع النيل" },
      items: [
        { productId: burger._id, name: burger.name, optionsLabel: "دبل، جبنة شيدر", unitPrice: 140, quantity: 2, selections },
        { productId: rings._id, name: rings.name, optionsLabel: "", unitPrice: 30, quantity: 1, selections: [] },
      ],
      note: "", subtotal: 310, deliveryFee: 10, total: 320, payment: "cod",
      status: "delivered", history: [{ status: "delivered", at: 0, by: userId }],
    });
    await ctx.db.patch(burger._id, { price: 90 });
    await ctx.db.patch(rings._id, { available: false });
    return { userId, orderId };
  });

  const result = await t.withIdentity({ subject: `${userId}|session` }).query(api.reorder.lines, { orderId });
  expect(result.lines).toEqual([
    expect.objectContaining({ name: "كلاسيك برجر", unitPrice: 145, quantity: 2, optionsLabel: "دبل، جبنة شيدر" }),
  ]);
  expect(result.leftOut).toEqual(["حلقات بصل"]);
});
