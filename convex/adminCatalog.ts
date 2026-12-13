import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";
import { isFileOf, photoRejected } from "./lib/files";
import { acceptedTransfers, roundMoney, transferMethod } from "./lib/payment";
import { searchText } from "./lib/search";
import { requireAdmin } from "./lib/session";

export const setShopPaused = mutation({
  args: { shopId: v.id("shops"), paused: v.boolean() },
  handler: async (ctx, { shopId, paused }) => {
    await requireAdmin(ctx);
    await ctx.db.patch(shopId, { paused });
  },
});

export const setShopTransfer = mutation({
  args: { shopId: v.id("shops"), method: transferMethod, accepts: v.boolean() },
  handler: async (ctx, { shopId, method, accepts }) => {
    await requireAdmin(ctx);
    const shop = await ctx.db.get(shopId);
    if (shop === null) throw new ConvexError("المحل غير موجود");
    await ctx.db.patch(shopId, { transfers: { ...acceptedTransfers(shop), [method]: accepts } });
  },
});

const MAX_SHOP_NAME = 60;

export const renameShop = mutation({
  args: { shopId: v.id("shops"), name: v.string() },
  handler: async (ctx, { shopId, name }) => {
    await requireAdmin(ctx);
    const trimmed = name.trim();
    if (trimmed === "" || trimmed.length > MAX_SHOP_NAME) {
      throw new ConvexError(`اسم المحل لازم يكون من حرف لـ ${MAX_SHOP_NAME} حرف`);
    }
    const shop = await ctx.db.get(shopId);
    if (shop === null) throw new ConvexError("المحل غير موجود");
    await ctx.db.patch(shopId, { name: trimmed, searchText: searchText({ ...shop, name: trimmed }) });
  },
});

const MIN_PRICE = 1;
const MAX_PRICE = 100_000;

export const updateProduct = mutation({
  args: { productId: v.id("products"), price: v.optional(v.number()), available: v.optional(v.boolean()) },
  handler: async (ctx, { productId, available, ...args }) => {
    await requireAdmin(ctx);
    const price = args.price === undefined ? undefined : roundMoney(args.price);
    if (price !== undefined) {
      if (!(price >= MIN_PRICE && price <= MAX_PRICE)) {
        throw new ConvexError(`السعر لازم يكون من ${MIN_PRICE} لـ ${MAX_PRICE} ج.م`);
      }
      const product = await ctx.db.get(productId);
      if (product === null) throw new ConvexError("المنتج غير موجود");
      const largestDiscount = product.optionGroups.reduce((sum, group) => {
        const discounts = group.options
          .map((o) => o.priceDelta)
          .filter((delta) => delta < 0)
          .sort((a, b) => a - b)
          .slice(0, group.max);
        return sum + discounts.reduce((a, b) => a + b, 0);
      }, 0);
      if (price + largestDiscount < 0) {
        throw new ConvexError(`السعر لازم يكون ${-largestDiscount} ج.م على الأقل عشان اختيارات الخصم`);
      }
    }
    await ctx.db.patch(productId, {
      ...(price === undefined ? {} : { price }),
      ...(available === undefined ? {} : { available }),
    });
  },
});

export const generatePhotoUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

type PhotoCheck = { kind: "ok"; url: string } | { kind: "rejected"; message: string };

export async function checkPhoto(ctx: MutationCtx, storageId: Id<"_storage">): Promise<PhotoCheck> {
  const url = await ctx.storage.getUrl(storageId);
  if (url === null) return { kind: "rejected", message: "الصورة مش موجودة، جرب ترفعها تاني" };
  if (!(await isFileOf(ctx, storageId, "image"))) {
    await ctx.storage.delete(storageId);
    return { kind: "rejected", message: photoRejected };
  }
  return { kind: "ok", url };
}

/** Both photo setters resolve to an error message for a rejected upload (which is deleted), or null. */
export const setShopPhoto = mutation({
  args: { shopId: v.id("shops"), storageId: v.id("_storage") },
  handler: async (ctx, { shopId, storageId }) => {
    await requireAdmin(ctx);
    const shop = await ctx.db.get(shopId);
    if (shop === null) throw new ConvexError("المحل غير موجود");
    const photo = await checkPhoto(ctx, storageId);
    if (photo.kind === "rejected") return photo.message;
    if (shop.imageId !== undefined && shop.imageId !== storageId) await ctx.storage.delete(shop.imageId);
    await ctx.db.patch(shopId, { imageUrl: photo.url, imageId: storageId });
    return null;
  },
});

export const setProductPhoto = mutation({
  args: { productId: v.id("products"), storageId: v.id("_storage") },
  handler: async (ctx, { productId, storageId }) => {
    await requireAdmin(ctx);
    const product = await ctx.db.get(productId);
    if (product === null) throw new ConvexError("المنتج غير موجود");
    const photo = await checkPhoto(ctx, storageId);
    if (photo.kind === "rejected") return photo.message;
    if (product.imageId !== undefined && product.imageId !== storageId) await ctx.storage.delete(product.imageId);
    await ctx.db.patch(productId, { imageUrl: photo.url, imageId: storageId });
    return null;
  },
});
