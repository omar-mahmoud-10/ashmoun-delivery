import { ConvexError } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { captureSpecialOrderStatus } from "./analytics";
import { isFileOf, photoRejected } from "./files";
import { canTransition, nextStatuses, staleStatusMessage, type OrderStatus } from "./orderStatus";
import { MAX_PHOTOS, MAX_TEXT, MAX_VOICE_SECONDS, type MessageContent } from "./specialOrders";

export async function readSpecialOrderSettings(ctx: QueryCtx) {
  return await ctx.db.query("specialOrderSettings").first();
}

function isEnded(status: OrderStatus) {
  return nextStatuses[status].length === 0;
}

async function checkFile(ctx: QueryCtx, fileId: Id<"_storage">, type: "image" | "audio") {
  if (!(await isFileOf(ctx, fileId, type))) {
    throw new ConvexError(type === "image" ? photoRejected : "مقدرناش نستلم التسجيل، سجله تاني");
  }
}

export const checkPhotoFile = (ctx: QueryCtx, fileId: Id<"_storage">) => checkFile(ctx, fileId, "image");

async function checkContent(ctx: QueryCtx, content: MessageContent): Promise<MessageContent> {
  switch (content.kind) {
    case "text": {
      const text = content.text.trim();
      if (text === "" || text.length > MAX_TEXT) throw new ConvexError(`الرسالة لازم تكون من حرف لـ ${MAX_TEXT} حرف`);
      return { kind: "text", text };
    }
    case "photos": {
      if (content.photoIds.length === 0) throw new ConvexError("اختار صورة الأول");
      for (const photoId of content.photoIds) await checkFile(ctx, photoId, "image");
      return content;
    }
    case "voice": {
      if (!(content.seconds > 0 && content.seconds <= MAX_VOICE_SECONDS + 1)) throw new ConvexError("التسجيل طويل، سجله في دقيقتين بالكتير");
      await checkFile(ctx, content.audioId, "audio");
      return content;
    }
    default: {
      const _exhaustive: never = content;
      return _exhaustive;
    }
  }
}

export async function addMessages(
  ctx: MutationCtx,
  order: Pick<Doc<"specialOrders">, "_id" | "status">,
  sender: { from: "customer" | "staff"; by: Id<"users"> },
  messages: MessageContent[],
) {
  if (messages.length === 0) throw new ConvexError("اكتب طلبك أو صوّره أو سجله");
  if (isEnded(order.status)) throw new ConvexError("الطلب ده خلص، ابعت طلب جديد");
  if (sender.from === "customer") {
    const sent = await ctx.db
      .query("specialOrderMessages")
      .withIndex("by_order", (q) => q.eq("orderId", order._id))
      .collect();
    const photos = [...sent.filter((m) => m.from === "customer").map((m) => m.content), ...messages].reduce(
      (count, content) => count + (content.kind === "photos" ? content.photoIds.length : 0),
      0,
    );
    if (photos > MAX_PHOTOS) throw new ConvexError(`آخرك ${MAX_PHOTOS} صور في الطلب`);
  }
  for (const message of messages) {
    await ctx.db.insert("specialOrderMessages", { orderId: order._id, ...sender, content: await checkContent(ctx, message) });
  }
}

function contentSnippet(content: MessageContent) {
  switch (content.kind) {
    case "text":
      return content.text.replace(/\s+/g, " ");
    case "photos":
      return content.photoIds.length === 1 ? "صورة" : `${content.photoIds.length} صور`;
    case "voice":
      return "تسجيل صوتي";
    default: {
      const _exhaustive: never = content;
      return _exhaustive;
    }
  }
}

/** One line for a group of messages sent together: the written one when there is one. */
export function messagesSnippet(contents: MessageContent[]) {
  const shown = contents.find((content) => content.kind === "text") ?? contents[0];
  return shown === undefined ? "" : contentSnippet(shown);
}

export async function withSnippet(ctx: QueryCtx, order: Doc<"specialOrders">) {
  const first = await ctx.db
    .query("specialOrderMessages")
    .withIndex("by_order", (q) => q.eq("orderId", order._id))
    .take(3);
  return { ...order, snippet: messagesSnippet(first.filter((m) => m.from === "customer").map((m) => m.content)) };
}

async function contentView(ctx: QueryCtx, content: MessageContent) {
  switch (content.kind) {
    case "text":
      return content;
    case "photos": {
      const urls = await Promise.all(content.photoIds.map((photoId) => ctx.storage.getUrl(photoId)));
      return { kind: "photos" as const, urls: urls.filter((url) => url !== null) };
    }
    case "voice":
      return { kind: "voice" as const, url: await ctx.storage.getUrl(content.audioId), seconds: content.seconds };
    default: {
      const _exhaustive: never = content;
      return _exhaustive;
    }
  }
}

export async function withThread(ctx: QueryCtx, order: Doc<"specialOrders">) {
  const messages = await ctx.db
    .query("specialOrderMessages")
    .withIndex("by_order", (q) => q.eq("orderId", order._id))
    .collect();
  return {
    ...order,
    receiptUrl: order.price?.receiptId === undefined ? null : await ctx.storage.getUrl(order.price.receiptId),
    messages: await Promise.all(
      messages.map(async (m) => ({ _id: m._id, at: m._creationTime, from: m.from, content: await contentView(ctx, m.content) })),
    ),
  };
}

export type SpecialOrderThread = Awaited<ReturnType<typeof withThread>>;
export type SpecialOrderSummary = Awaited<ReturnType<typeof withSnippet>>;

export async function moveTo(
  ctx: MutationCtx,
  order: Doc<"specialOrders">,
  status: OrderStatus,
  by: Id<"users">,
  changes: Partial<Pick<Doc<"specialOrders">, "driver" | "price">> = {},
) {
  if (!canTransition(order.status, status)) throw new ConvexError(staleStatusMessage(order.status));
  await ctx.db.patch(order._id, { ...changes, status, history: [...order.history, { status, at: Date.now(), by }] });
  await captureSpecialOrderStatus(ctx, { ...order, ...changes, status });
}

export async function notify(ctx: MutationCtx, orderId: Id<"specialOrders">, to: "customer" | "staff", body: string) {
  await ctx.scheduler.runAfter(0, internal.push.notifySpecialOrder, { orderId, to, body });
}
