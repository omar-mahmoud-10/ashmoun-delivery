import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const photoRejected = "لازم تكون صورة أصغر من 5 ميجا";

export async function isFileOf(ctx: QueryCtx, fileId: Id<"_storage">, type: "image" | "audio") {
  const file = await ctx.db.system.get(fileId);
  return file !== null && Boolean(file.contentType?.startsWith(`${type}/`)) && file.size <= MAX_FILE_BYTES;
}
