import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v, type ObjectType } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { inDeliveryArea, OUTSIDE_DELIVERY_AREA, type Point } from "./lib/deliveryArea";
import { requireUser } from "./lib/session";
import { geoPoint } from "./schema";

const MAX_ADDRESSES = 20;
const MAX_STREET = 300;

const fields = {
  street: v.string(),
  location: v.optional(geoPoint),
  /** Sent by app builds from before addresses lost their names; ignored. */
  label: v.optional(v.string()),
  landmark: v.optional(v.string()),
};

function clean({ street, location }: ObjectType<typeof fields>) {
  const text = street.trim();
  if (text.length < 3) throw new ConvexError("اكتب العنوان");
  if (text.length > MAX_STREET) throw new ConvexError("العنوان طويل، اختصره شوية");
  return { street: text, location };
}

function checkArea(location: Point | undefined) {
  if (location && !inDeliveryArea(location)) throw new ConvexError(OUTSIDE_DELIVERY_AREA);
}

async function ownAddress(ctx: QueryCtx, addressId: Id<"addresses">) {
  const user = await requireUser(ctx);
  const address = await ctx.db.get(addressId);
  if (address === null || address.userId !== user._id) throw new ConvexError("العنوان غير موجود");
  return address;
}

async function makeRoom(ctx: QueryCtx, userId: Id<"users">) {
  const count = (await ctx.db.query("addresses").withIndex("by_user", (q) => q.eq("userId", userId)).collect()).length;
  if (count >= MAX_ADDRESSES) throw new ConvexError("عندك عناوين كتير، امسح واحد الأول");
}

/** The signed-in customer's addresses, most recently picked first; the first one is the selected address. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return [];
    return await ctx.db
      .query("addresses")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(MAX_ADDRESSES);
  },
});

export const create = mutation({
  args: fields,
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    checkArea(args.location);
    await makeRoom(ctx, user._id);
    return await ctx.db.insert("addresses", { userId: user._id, ...clean(args), lastUsedAt: Date.now() });
  },
});

export const update = mutation({
  args: { addressId: v.id("addresses"), ...fields },
  handler: async (ctx, { addressId, ...args }) => {
    const address = await ownAddress(ctx, addressId);
    const { location, ...rest } = clean(args);
    checkArea(location);
    // In a Convex patch an undefined value deletes the field, so keep a saved location inside the area unless a new one came.
    const keepPin = location === undefined && address.location !== undefined && inDeliveryArea(address.location);
    await ctx.db.patch(address._id, keepPin ? rest : { ...rest, location });
  },
});

export const select = mutation({
  args: { addressId: v.id("addresses") },
  handler: async (ctx, { addressId }) => {
    const address = await ownAddress(ctx, addressId);
    await ctx.db.patch(address._id, { lastUsedAt: Date.now() });
  },
});

export const remove = mutation({
  args: { addressId: v.id("addresses") },
  handler: async (ctx, { addressId }) => {
    const address = await ownAddress(ctx, addressId);
    await ctx.db.delete(address._id);
  },
});

/** Undoes a delete: the address comes back with its old last-used time, so the selection returns too. */
export const restore = mutation({
  args: { ...fields, lastUsedAt: v.number() },
  handler: async (ctx, { lastUsedAt, ...args }) => {
    const user = await requireUser(ctx);
    await makeRoom(ctx, user._id);
    return await ctx.db.insert("addresses", {
      userId: user._id,
      ...clean(args),
      lastUsedAt: Math.min(lastUsedAt, Date.now()),
    });
  },
});
