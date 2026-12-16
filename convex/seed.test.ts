import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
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

test("shrinking demo photos leaves an admin's own photo alone and gives each record its own file", async () => {
  const t = convexTest(schema, modules);
  const { categoryIds, ownId, swaps } = await t.run(async (ctx) => {
    const store = (text: string) => ctx.storage.store(new Blob([text]));
    const insert = async (sortOrder: number, imageId: Id<"_storage">) =>
      await ctx.db.insert("categories", { name: "مخابز", sortOrder, imageId, imageUrl: "https://x/full.jpg" });
    const demoId = await store("demo");
    const ownId = await store("own");
    const categoryIds = [await insert(0, demoId), await insert(1, await store("demo")), await insert(2, ownId)];
    const sha256 = (await ctx.db.system.get(demoId))!.sha256;
    return { categoryIds, ownId, swaps: [{ sha256, storageId: await store("small") }, { sha256, storageId: await store("small") }] };
  });

  expect(await t.mutation(internal.migrations.swapPhotos, { swaps })).toBe(2);

  await t.run(async (ctx) => {
    const photos = await Promise.all(categoryIds.map(async (id) => (await ctx.db.get(id))?.imageId));
    expect(photos).toEqual([swaps[0]!.storageId, swaps[1]!.storageId, ownId]);
    expect(await ctx.db.system.query("_storage").collect()).toHaveLength(3);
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
