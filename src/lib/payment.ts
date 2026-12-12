import {
  methodNames,
  type PaymentChoice,
  type PaymentMethod,
  type PaymentOptions,
  type TransferMethod,
} from "@/convex/lib/payment";
import { formatPrice, type IconName } from "@/theme";

export const methodIcons: Record<PaymentMethod, IconName> = {
  cash: "cash",
  wallet: "phone-portrait",
  instapay: "swap-horizontal",
};

export const accountLabels: Record<TransferMethod, string> = {
  wallet: "رقم المحفظة",
  instapay: "عنوان إنستاباي",
};

function offered({ transfers }: PaymentOptions) {
  return transfers.filter((t) => t.refusedBy.length === 0).map((t) => t.method);
}

/** What the customer is about to agree to: their pick while the cart still allows it, else the first way it does. */
export function paymentFor(options: PaymentOptions, picked: PaymentMethod | null): PaymentChoice | null {
  const transfers = offered(options);
  const transfer = transfers.find((method) => method === picked);
  if (!options.prepaid) return { timing: "door", method: transfer ?? "cash" };
  const method = transfer ?? transfers.at(0);
  return method === undefined ? null : { timing: "prepaid", method };
}

export function prepayProblem(options: PaymentOptions, shops: { name: string }[]) {
  if (!options.prepaid || offered(options).length > 0) return null;
  const cashOnly = shops.filter((s) => options.transfers.every((t) => t.refusedBy.includes(s.name))).map((s) => s.name);
  const limit = formatPrice(options.limit);
  if (cashOnly.length === 0) {
    return "الطلب ده لازم يتدفع مقدم، والمحلات دي ملهاش طريقة تحويل مشتركة. اطلب من كل محل لوحده.";
  }
  const reason = `الطلب ده لازم يتدفع مقدم، و${cashOnly.join(" و")} بياخد كاش بس.`;
  return cashOnly.length < shops.length ? `${reason} شيل أصنافه أو خلي الطلب أقل من ${limit}.` : `${reason} خلي الطلب أقل من ${limit}.`;
}

export function refusal(method: TransferMethod, refusedBy: string[]) {
  return refusedBy.length > 0 ? `${refusedBy.join(" و")} مش بيقبل ${methodNames[method]}` : null;
}
