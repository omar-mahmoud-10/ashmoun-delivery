import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type ActionCtx, type QueryCtx } from "./_generated/server";
import { normalizeOrder, shopNames } from "./lib/orders";

async function userTokens(ctx: QueryCtx, userId: Id<"users">) {
  const rows = await ctx.db
    .query("pushTokens")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();
  return rows.map((row) => row.token);
}

export const orderRecipient = internalQuery({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }) => {
    const order = await ctx.db.get(orderId);
    if (order === null) return null;
    return { tokens: await userTokens(ctx, order.userId), title: shopNames(normalizeOrder(order).shops) };
  },
});

export const forgetTokens = internalMutation({
  args: { tokens: v.array(v.string()) },
  handler: async (ctx, { tokens }) => {
    for (const token of tokens) {
      const row = await ctx.db
        .query("pushTokens")
        .withIndex("by_token", (q) => q.eq("token", token))
        .unique();
      if (row !== null) await ctx.db.delete(row._id);
    }
  },
});

type PushTicket = { status: "ok" } | { status: "error"; message: string; details?: { error?: string } };

function hasTickets(body: unknown): body is { data: PushTicket[] } {
  return (
    typeof body === "object" &&
    body !== null &&
    "data" in body &&
    Array.isArray(body.data) &&
    body.data.every((t: unknown) => typeof t === "object" && t !== null && "status" in t)
  );
}

type Push = { title: string; body: string; data: Record<string, string> };

async function sendPush(ctx: ActionCtx, recipients: string[], push: Push) {
  if (recipients.length === 0) return;
  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(recipients.map((to) => ({ to, ...push, sound: "default", channelId: "orders" }))),
  });
  if (!response.ok) throw new Error(`Expo push failed: ${response.status} ${await response.text()}`);
  const body: unknown = await response.json();
  if (!hasTickets(body)) throw new Error(`Unexpected Expo push response: ${JSON.stringify(body)}`);
  const tickets = body.data;
  const unregistered = recipients.filter((_, i) => {
    const ticket = tickets[i];
    return ticket?.status === "error" && ticket.details?.error === "DeviceNotRegistered";
  });
  if (unregistered.length > 0) await ctx.runMutation(internal.push.forgetTokens, { tokens: unregistered });
  const failures = tickets.filter((t) => t.status === "error" && t.details?.error !== "DeviceNotRegistered");
  if (failures.length > 0) throw new Error(`Expo push tickets failed: ${JSON.stringify(failures)}`);
}

export const notifyCustomer = internalAction({
  args: { orderId: v.id("orders"), body: v.string() },
  handler: async (ctx, { orderId, body }) => {
    const recipient = await ctx.runQuery(internal.push.orderRecipient, { orderId });
    if (recipient === null) return;
    await sendPush(ctx, recipient.tokens, { title: recipient.title, body, data: { orderId } });
  },
});

const audience = v.union(v.literal("customer"), v.literal("staff"));

export const specialOrderRecipients = internalQuery({
  args: { orderId: v.id("specialOrders"), to: audience },
  handler: async (ctx, { orderId, to }) => {
    const order = await ctx.db.get(orderId);
    if (order === null) return null;
    const userIds =
      to === "customer"
        ? [order.userId]
        : (
            await ctx.db
              .query("users")
              .withIndex("by_role", (q) => q.eq("role", "admin"))
              .collect()
          ).map((admin) => admin._id);
    const tokens = await Promise.all(userIds.map((userId) => userTokens(ctx, userId)));
    return { tokens: tokens.flat(), title: to === "customer" ? "طلبك الخاص" : order.customerName };
  },
});

export const notifySpecialOrder = internalAction({
  args: { orderId: v.id("specialOrders"), to: audience, body: v.string() },
  handler: async (ctx, { orderId, to, body }) => {
    const recipients = await ctx.runQuery(internal.push.specialOrderRecipients, { orderId, to });
    if (recipients === null) return;
    const data: Record<string, string> = to === "customer" ? { specialOrderId: orderId } : { adminSpecialOrderId: orderId };
    await sendPush(ctx, recipients.tokens, { title: recipients.title, body, data });
  },
});
