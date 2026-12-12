import { ConvexError, v, type Infer } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  MAX_PREPAY_LIMIT,
  normalizeAccount,
  readPayments,
  receivingAccount,
  type TransferMethod,
} from "./lib/payment";
import { requireAdmin } from "./lib/session";

const badAccount: Record<TransferMethod, string> = {
  wallet: "اكتب رقم المحفظة اللي بيستقبل الفلوس صح",
  instapay: "اكتب عنوان إنستاباي اللي بيستقبل الفلوس صح",
};

type Receiving = Infer<typeof receivingAccount>;

// An account in use can change but never go empty: placed orders show it to customers who still have to pay.
function checkAccount(method: TransferMethod, next: Receiving | undefined, current: Receiving): Receiving {
  if (next === undefined) return current;
  if (next.account.trim() === "" && !next.on && current.account === "") return { on: false, account: "" };
  const account = normalizeAccount(method, next.account);
  if (account === null) throw new ConvexError(badAccount[method]);
  return { on: next.on, account };
}

export const get = query({
  args: {},
  handler: (ctx) => readPayments(ctx),
});

export const update = mutation({
  args: {
    limit: v.optional(v.number()),
    wallet: v.optional(receivingAccount),
    instapay: v.optional(receivingAccount),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const current = await readPayments(ctx);
    const limit = args.limit ?? current.limit;
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PREPAY_LIMIT) {
      throw new ConvexError(`الحد لازم يكون رقم صحيح بين 1 و ${MAX_PREPAY_LIMIT} ج.م`);
    }
    const next = {
      limit,
      wallet: checkAccount("wallet", args.wallet, current.wallet),
      instapay: checkAccount("instapay", args.instapay, current.instapay),
    };
    const settings = await ctx.db.query("paymentSettings").first();
    if (settings === null) await ctx.db.insert("paymentSettings", next);
    else await ctx.db.patch(settings._id, next);
  },
});
