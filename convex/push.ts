import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type ActionCtx, type QueryCtx } from "./_generated/server";
import { normalizeOrder, shopNames } from "./lib/orders";
import { roundMoney } from "./lib/payment";

async function userTokens(ctx: QueryCtx, userId: Id<"users">) {
  const rows = await ctx.db
    .query("pushTokens")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();
  return rows.map((row) => row.token);
}

async function adminTokens(ctx: QueryCtx) {
  const admins = await ctx.db
    .query("users")
    .withIndex("by_role", (q) => q.eq("role", "admin"))
    .collect();
  return (await Promise.all(admins.map((admin) => userTokens(ctx, admin._id)))).flat();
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

type PushError = { status: "error"; message: string; details?: { error?: string } };
type PushTicket = { status: "ok"; id: string } | PushError;
type PushReceipt = { status: "ok" } | PushError;

function hasStatus(value: unknown) {
  return typeof value === "object" && value !== null && "status" in value;
}

function hasTickets(body: unknown): body is { data: PushTicket[] } {
  return typeof body === "object" && body !== null && "data" in body && Array.isArray(body.data) && body.data.every(hasStatus);
}

function hasReceipts(body: unknown): body is { data: Record<string, PushReceipt> } {
  return (
    typeof body === "object" &&
    body !== null &&
    "data" in body &&
    typeof body.data === "object" &&
    body.data !== null &&
    Object.values(body.data).every(hasStatus)
  );
}

async function callExpo(path: "send" | "getReceipts", body: unknown): Promise<unknown> {
  const response = await fetch(`https://exp.host/--/api/v2/push/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Expo push ${path} failed: ${response.status} ${await response.text()}`);
  return await response.json();
}

async function handleErrors(ctx: ActionCtx, results: { token: string; result: PushTicket | PushReceipt | undefined }[]) {
  const unregistered: string[] = [];
  const failures: PushError[] = [];
  for (const { token, result } of results) {
    if (result?.status !== "error") continue;
    if (result.details?.error === "DeviceNotRegistered") unregistered.push(token);
    else failures.push(result);
  }
  if (unregistered.length > 0) await ctx.runMutation(internal.push.forgetTokens, { tokens: unregistered });
  if (failures.length > 0) throw new Error(`Expo push failed: ${JSON.stringify(failures)}`);
}

// Expo has the delivery result from FCM or APNs about 15 minutes after a send.
const RECEIPT_DELAY_MS = 15 * 60_000;

type Push = { title: string; body: string; data: Record<string, string> };

async function sendPush(ctx: ActionCtx, recipients: string[], push: Push) {
  if (recipients.length === 0) return;
  const body = await callExpo(
    "send",
    recipients.map((to) => ({ to, ...push, sound: "default", channelId: "orders" })),
  );
  if (!hasTickets(body)) throw new Error(`Unexpected Expo push response: ${JSON.stringify(body)}`);
  const results = recipients.map((token, i) => ({ token, result: body.data[i] }));
  const accepted = results.flatMap(({ token, result }) => (result?.status === "ok" ? [{ token, id: result.id }] : []));
  if (accepted.length > 0) await ctx.scheduler.runAfter(RECEIPT_DELAY_MS, internal.push.checkReceipts, { accepted });
  await handleErrors(ctx, results);
}

export const checkReceipts = internalAction({
  args: { accepted: v.array(v.object({ token: v.string(), id: v.string() })) },
  handler: async (ctx, { accepted }) => {
    const body = await callExpo("getReceipts", { ids: accepted.map(({ id }) => id) });
    if (!hasReceipts(body)) throw new Error(`Unexpected Expo receipts response: ${JSON.stringify(body)}`);
    await handleErrors(
      ctx,
      accepted.map(({ token, id }) => ({ token, result: body.data[id] })),
    );
  },
});

export const notifyCustomer = internalAction({
  args: { orderId: v.id("orders"), body: v.string() },
  handler: async (ctx, { orderId, body }) => {
    const recipient = await ctx.runQuery(internal.push.orderRecipient, { orderId });
    if (recipient === null) return;
    await sendPush(ctx, recipient.tokens, { title: recipient.title, body, data: { orderId } });
  },
});

export const newOrderNotice = internalQuery({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }) => {
    const order = await ctx.db.get(orderId);
    if (order === null) return null;
    const { customerName, shops, total } = normalizeOrder(order);
    return { tokens: await adminTokens(ctx), title: `طلب جديد من ${customerName}`, body: `${shopNames(shops)} · ${roundMoney(total)} ج.م` };
  },
});

export const notifyNewOrder = internalAction({
  args: { orderId: v.id("orders") },
  handler: async (ctx, { orderId }) => {
    const notice = await ctx.runQuery(internal.push.newOrderNotice, { orderId });
    if (notice === null) return;
    const { tokens, title, body } = notice;
    await sendPush(ctx, tokens, { title, body, data: { adminOrderId: orderId } });
  },
});

const audience = v.union(v.literal("customer"), v.literal("staff"));

export const specialOrderRecipients = internalQuery({
  args: { orderId: v.id("specialOrders"), to: audience },
  handler: async (ctx, { orderId, to }) => {
    const order = await ctx.db.get(orderId);
    if (order === null) return null;
    return to === "customer"
      ? { tokens: await userTokens(ctx, order.userId), title: "طلبك الخاص" }
      : { tokens: await adminTokens(ctx), title: order.customerName };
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
