import { v, type Infer } from "convex/values";
import type { QueryCtx } from "../_generated/server";
import type { OrderStatus } from "./orderStatus";
import { cleanText, normalizePhone } from "./phone";

export const transferMethod = v.union(v.literal("wallet"), v.literal("instapay"));
export const paymentMethod = v.union(v.literal("cash"), ...transferMethod.members);

export type TransferMethod = Infer<typeof transferMethod>;
export type PaymentMethod = Infer<typeof paymentMethod>;

export const TRANSFER_METHODS = ["wallet", "instapay"] as const satisfies readonly TransferMethod[];

export const PAYMENT_METHODS = [...TRANSFER_METHODS, "cash"] as const satisfies readonly PaymentMethod[];

export const methodNames: Record<PaymentMethod, string> = {
  cash: "كاش",
  wallet: "محفظة كاش",
  instapay: "إنستاباي",
};

export const paymentChoice = v.union(
  v.object({ timing: v.literal("door"), method: paymentMethod }),
  v.object({ timing: v.literal("prepaid"), method: transferMethod }),
);

const arrivedMoney = v.object({ sender: v.string(), amount: v.number() });

const transfer = v.union(
  v.object({ state: v.literal("awaiting") }),
  v.object({ state: v.literal("sent"), sender: v.string(), at: v.number() }),
  v.object({ state: v.literal("not_found"), sender: v.string(), at: v.number() }),
  v.object({ state: v.literal("received"), sender: v.string(), at: v.number(), amount: v.number() }),
);

export const orderPayment = v.union(
  v.object({ timing: v.literal("door"), method: paymentMethod, paidBy: v.optional(paymentMethod) }),
  v.object({
    timing: v.literal("prepaid"),
    method: transferMethod,
    transfer,
    /** Transfers that arrived before the one `transfer` is about. The amount in `received` counts them too. */
    earlier: v.optional(v.array(arrivedMoney)),
    refunded: v.number(),
    /** Who each part of `refunded` went back to. */
    refunds: v.optional(v.array(arrivedMoney)),
  }),
);

export type PaymentChoice = Infer<typeof paymentChoice>;
export type OrderPayment = Infer<typeof orderPayment>;
export type Prepaid = Extract<OrderPayment, { timing: "prepaid" }>;
export type ArrivedMoney = Infer<typeof arrivedMoney>;

export const receivingAccount = v.object({ on: v.boolean(), account: v.string() });
export const shopTransfers = v.object({ wallet: v.boolean(), instapay: v.boolean() });

type ShopTransferChoice = { transfers?: Infer<typeof shopTransfers> };

export function acceptedTransfers(shop: ShopTransferChoice) {
  return shop.transfers ?? { wallet: true, instapay: true };
}

export const badSender: Record<TransferMethod, string> = {
  wallet: "رقم الموبايل غير صحيح",
  instapay: "عنوان إنستاباي غير صحيح",
};

export const MAX_PREPAY_LIMIT = 100_000;
export const MAX_TRANSFER = 1_000_000;
const OFF = { on: false, account: "" };
const NOT_SET_UP = { limit: 500, wallet: OFF, instapay: OFF };

export async function readPayments(ctx: QueryCtx) {
  const settings = await ctx.db.query("paymentSettings").first();
  return settings ? { limit: settings.limit, wallet: settings.wallet, instapay: settings.instapay } : NOT_SET_UP;
}

export type PaymentSettings = Awaited<ReturnType<typeof readPayments>>;

function normalizeInstapay(input: string) {
  const phone = normalizePhone(input);
  if (phone) return phone;
  const name = cleanText(input).toLowerCase().replace(/@instapay$/, "");
  return /^[a-z0-9._-]{3,50}$/.test(name) && /[a-z]/.test(name) ? `${name}@instapay` : null;
}

export function normalizeAccount(method: TransferMethod, input: string) {
  return method === "wallet" ? normalizePhone(input) : normalizeInstapay(input);
}

export function paymentOptions(
  settings: PaymentSettings,
  shops: ({ name: string } & ShopTransferChoice)[],
  total: number,
) {
  const transfers = TRANSFER_METHODS.filter((method) => settings[method].on).map((method) => ({
    method,
    refusedBy: shops.filter((s) => !acceptedTransfers(s)[method]).map((s) => s.name),
  }));
  return { limit: settings.limit, prepaid: transfers.length > 0 && roundMoney(total) >= settings.limit, transfers };
}

export type PaymentOptions = ReturnType<typeof paymentOptions>;

export function offeredTransfers({ transfers }: Pick<PaymentOptions, "transfers">) {
  return transfers.filter((t) => t.refusedBy.length === 0).map((t) => t.method);
}

export function roundMoney(amount: number) {
  return Math.round(amount * 100) / 100;
}

export function arrivals({ transfer, earlier = [] }: Prepaid): ArrivedMoney[] {
  if (transfer.state !== "received") return [...earlier];
  return [...earlier, { sender: transfer.sender, amount: roundMoney(transfer.amount - sumMoney(earlier)) }];
}

export function arrivedTotal({ transfer, earlier = [] }: Prepaid) {
  return transfer.state === "received" ? transfer.amount : sumMoney(earlier);
}

function sumMoney(money: ArrivedMoney[]) {
  return roundMoney(money.reduce((sum, { amount }) => sum + amount, 0));
}

export function leftToTransfer(payment: Prepaid, total: number) {
  return roundMoney(total - arrivedTotal(payment));
}

export function refundDue({ payment, status, total }: { payment: OrderPayment; status: OrderStatus; total: number }) {
  if (payment.timing !== "prepaid") return 0;
  const owed = status === "cancelled" || status === "returned" ? 0 : total;
  return Math.max(0, roundMoney(arrivedTotal(payment) - payment.refunded - owed));
}

/** Who gets the money back, starting from whoever sent last. */
export function refundTargets(order: { payment: Prepaid; status: OrderStatus; total: number }): ArrivedMoney[] {
  const held = new Map<string, number>();
  for (const { sender, amount } of arrivals(order.payment).reverse()) held.set(sender, (held.get(sender) ?? 0) + amount);
  for (const { sender, amount } of order.payment.refunds ?? []) held.set(sender, (held.get(sender) ?? 0) - amount);
  let due = refundDue(order);
  return [...held]
    .map(([sender, amount]) => {
      const back = roundMoney(Math.min(due, amount));
      due -= back;
      return { sender, amount: back };
    })
    .filter(({ amount }) => amount > 0);
}

export function isMoneyPending(order: { payment: OrderPayment; status: OrderStatus; total: number }) {
  const { payment } = order;
  return refundDue(order) > 0 || (payment.timing === "prepaid" && payment.transfer.state === "sent");
}
