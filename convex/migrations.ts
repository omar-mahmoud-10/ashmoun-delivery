import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation } from "./_generated/server";
import { searchText } from "./lib/search";
import { demoPhotos, fetchPhoto } from "./seed";

/** Fills `searchText` on shops and products written before it existed: `convex run migrations:backfillSearchText`. */
export const backfillSearchText = internalMutation({
  args: {},
  handler: async (ctx) => {
    let updated = 0;
    for (const table of ["shops", "products"] as const) {
      for (const doc of await ctx.db.query(table).collect()) {
        const text = searchText(doc);
        if (doc.searchText === text) continue;
        await ctx.db.patch(doc._id, { searchText: text });
        updated++;
      }
    }
    return updated;
  },
});

const FULL_SIZE_PHOTOS = "dbd4bfaf111fc8a8dc291c31bf2342b394d1cdda";

export const swapPhotos = internalMutation({
  args: { swaps: v.array(v.object({ sha256: v.string(), storageId: v.id("_storage") })) },
  handler: async (ctx, { swaps }) => {
    const unused = [...swaps];
    let swapped = 0;
    for (const table of ["categories", "shops", "products", "homeBanners"] as const) {
      for (const { _id, imageId } of await ctx.db.query(table).collect()) {
        const stored = imageId && (await ctx.db.system.get(imageId));
        const match = unused.findIndex((swap) => swap.sha256 === stored?.sha256);
        if (!stored || match === -1) continue;
        const [{ storageId }] = unused.splice(match, 1);
        const imageUrl = await ctx.storage.getUrl(storageId);
        if (imageUrl === null) throw new Error(`${storageId} is not stored`);
        await ctx.db.patch(_id, { imageId: storageId, imageUrl });
        await ctx.storage.delete(stored._id);
        swapped++;
      }
    }
    for (const { storageId } of unused) await ctx.storage.delete(storageId);
    return swapped;
  },
});

/**
 * Swaps the full-size demo photos seeded before they were shrunk for the small ones: `convex run migrations:shrinkDemoPhotos`.
 * Shops, menus and photos an admin chose stay as they are.
 */
export const shrinkDemoPhotos = internalAction({
  args: { ref: v.optional(v.string()) },
  handler: async (ctx, { ref = "main" }): Promise<number> => {
    const swaps = await Promise.all(
      demoPhotos().map(async (name) => {
        const [full, small] = await Promise.all([fetchPhoto(FULL_SIZE_PHOTOS, `${name}.jpg`), fetchPhoto(ref, `${name}.webp`)]);
        const digest = await crypto.subtle.digest("SHA-256", await full.arrayBuffer());
        return { sha256: btoa(String.fromCharCode(...new Uint8Array(digest))), storageId: await ctx.storage.store(small) };
      }),
    );
    return await ctx.runMutation(internal.migrations.swapPhotos, { swaps });
  },
});
