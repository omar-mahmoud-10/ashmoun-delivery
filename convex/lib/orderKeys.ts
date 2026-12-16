import { ConvexError } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export async function closeOrderKey(ctx: MutationCtx, userId: Id<"users">, key: string) {
  if (!(await isClosed(ctx, userId, key))) await ctx.db.insert("closedOrderKeys", { userId, key });
}

export async function requireOpenKey(ctx: MutationCtx, userId: Id<"users">, key: string) {
  if (await isClosed(ctx, userId, key)) throw new ConvexError("الطلب ده اتأخر وماتسجلش، ابعته تاني");
}

async function isClosed(ctx: MutationCtx, userId: Id<"users">, key: string) {
  const closed = await ctx.db
    .query("closedOrderKeys")
    .withIndex("by_user_key", (q) => q.eq("userId", userId).eq("key", key))
    .first();
  return closed !== null;
}
