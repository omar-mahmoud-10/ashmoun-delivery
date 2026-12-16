import { expect, test } from "vitest";
import { api } from "./_generated/api";
import { seedTestCatalog } from "./test.catalog";
import { createTest } from "./test.setup";

async function setup() {
  const t = createTest();
  await t.run(seedTestCatalog);
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", { name: "سارة", phone: "01012345678", role: "customer" });
    const otherId = await ctx.db.insert("users", { name: "علي", phone: "01112345678", role: "customer" });
    const address = (street: string, lastUsedAt: number) => ctx.db.insert("addresses", { userId, street, lastUsedAt });
    return {
      userId,
      otherId,
      home: await address("شارع المدرسة", 100),
      work: await address("شارع البحر", 300),
      family: await address("شارع النيل", 200),
    };
  });
  return {
    t,
    asUser: t.withIdentity({ subject: `${ids.userId}|s` }),
    asOther: t.withIdentity({ subject: `${ids.otherId}|s` }),
    ...ids,
  };
}

test("deleting the selected address selects the most recently used other, and undo brings it back", async () => {
  const { asUser, home, work, family } = await setup();
  const streets = async () => (await asUser.query(api.addresses.mine, {})).map((a) => a.street);
  expect(await streets()).toEqual(["شارع البحر", "شارع النيل", "شارع المدرسة"]);

  const deleted = (await asUser.query(api.addresses.mine, {}))[0];
  await asUser.mutation(api.addresses.remove, { addressId: work });
  expect(await streets()).toEqual(["شارع النيل", "شارع المدرسة"]);

  const { _id, _creationTime, userId, ...fields } = deleted;
  await asUser.mutation(api.addresses.restore, fields);
  expect(await streets()).toEqual(["شارع البحر", "شارع النيل", "شارع المدرسة"]);

  await asUser.mutation(api.addresses.remove, { addressId: family });
  await asUser.mutation(api.addresses.remove, { addressId: home });
  const [restored] = await asUser.query(api.addresses.mine, {});
  await asUser.mutation(api.addresses.remove, { addressId: restored._id });
  expect(await streets()).toEqual([]);
});

test("signed-out callers can't place orders, and nobody reads or changes another customer's addresses", async () => {
  const { t, asOther, home } = await setup();
  const milk = await t.run(
    async (ctx) => (await ctx.db.query("products").collect()).find((p) => p.name === "لبن كامل الدسم 1 لتر")!._id,
  );
  await expect(
    t.mutation(api.orders.place, {
      addressId: home, note: "", items: [{ productId: milk, quantity: 3, selections: [] }], expectedTotal: 0,
    }),
  ).rejects.toThrow("سجل الدخول");
  expect(await t.query(api.addresses.mine, {})).toEqual([]);
  expect(await asOther.query(api.addresses.mine, {})).toEqual([]);
  await expect(asOther.mutation(api.addresses.select, { addressId: home })).rejects.toThrow("غير موجود");
  await expect(asOther.mutation(api.addresses.remove, { addressId: home })).rejects.toThrow("غير موجود");
  await expect(
    asOther.mutation(api.addresses.update, { addressId: home, street: "شارع تاني" }),
  ).rejects.toThrow("غير موجود");
});

test("app builds from before names were dropped still save addresses, and the name and landmark aren't stored", async () => {
  const { t, asUser } = await setup();
  const addressId = await asUser.mutation(api.addresses.create, { label: "الشغل", street: " شارع البنك ", landmark: "قدام الجامع" });
  await asUser.mutation(api.addresses.update, { addressId, label: "البيت", street: "شارع البنك الجديد", landmark: "جنب الصيدلية" });
  const saved = await t.run((ctx) => ctx.db.get(addressId));
  expect(saved).toMatchObject({ street: "شارع البنك الجديد" });
  expect(saved).not.toHaveProperty("label");
  expect(saved).not.toHaveProperty("landmark");
});
