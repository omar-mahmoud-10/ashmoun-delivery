import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";

test("seeding a deployment without a catalog keeps Home content an admin already made", async () => {
  const t = convexTest(schema, modules);
  const bannerId = await t.run(async (ctx) => {
    const imageId = await ctx.storage.store(new Blob(["banner"]));
    return await ctx.db.insert("homeBanners", { imageId, imageUrl: "https://x/banner.jpg", link: { kind: "none" }, sortOrder: 0, visible: true });
  });

  expect(await t.mutation(internal.seed.replaceSeed, { replace: false, images: [] })).toBe("seeded");

  await t.run(async (ctx) => {
    const banners = await ctx.db.query("homeBanners").collect();
    expect(banners.map((b) => b._id)).toEqual([bannerId]);
    expect(await ctx.storage.getUrl(banners[0]!.imageId)).not.toBeNull();
    expect(await ctx.db.query("homeSections").first()).toBeNull();
    expect(await ctx.db.query("categories").first()).not.toBeNull();
  });
});

test("adding cut-outs keeps every picture a category already has", async () => {
  const t = convexTest(schema, modules);
  const { own, kept, uploads } = await t.run(async (ctx) => {
    const store = (text: string) => ctx.storage.store(new Blob([text]));
    const photo = { imageId: await store("photo"), imageUrl: "https://x/photo.jpg" };
    const own = await ctx.db.insert("categories", {
      name: "مطاعم",
      sortOrder: 0,
      ...photo,
      cutoutId: await store("own"),
      cutoutUrl: "https://x/own.webp",
    });
    await ctx.db.insert("categories", { name: "مخابز", sortOrder: 1, ...photo });
    const uploads = [];
    for (const category of ["مطاعم", "مخابز", "غير موجود"]) uploads.push({ category, storageId: await store(category) });
    return { own, kept: await ctx.db.get(own), uploads };
  });

  expect(await t.mutation(internal.seed.insertCutouts, { uploads })).toEqual(["مخابز"]);

  await t.run(async (ctx) => {
    expect(await ctx.db.get(own)).toEqual(kept);
    const bakery = (await ctx.db.query("categories").collect()).find((c) => c.name === "مخابز");
    expect(bakery).toMatchObject({ imageUrl: "https://x/photo.jpg", cutoutId: uploads[1]?.storageId });
    expect(await ctx.db.system.query("_storage").collect()).toHaveLength(3);
  });
});
