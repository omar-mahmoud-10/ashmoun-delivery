import { v, type Infer } from "convex/values";

export const orderStatus = v.union(
  v.literal("created"),
  v.literal("confirmed"),
  v.literal("with_driver"),
  v.literal("delivered"),
  v.literal("returned"),
  v.literal("cancelled"),
);

export type OrderStatus = Infer<typeof orderStatus>;

export const nextStatuses: Record<OrderStatus, readonly OrderStatus[]> = {
  created: ["confirmed", "cancelled"],
  confirmed: ["with_driver", "cancelled"],
  with_driver: ["delivered", "returned"],
  delivered: [],
  returned: [],
  cancelled: [],
};

export const activeStatuses = ["created", "confirmed", "with_driver"] as const;
export const doneStatuses = ["delivered", "returned", "cancelled"] as const;

export function canTransition(from: OrderStatus, to: OrderStatus) {
  return nextStatuses[from].includes(to);
}

export function canCustomerCancel(status: OrderStatus) {
  return status === "created";
}

/** When an order on its way should reach the customer, counted from the shop's confirmation. */
export function expectedArrival(order: {
  status: OrderStatus;
  history: { status: OrderStatus; at: number }[];
  etaMinutes?: number;
}) {
  if (order.etaMinutes === undefined || (order.status !== "confirmed" && order.status !== "with_driver")) return null;
  const confirmedAt = order.history.findLast((h) => h.status === "confirmed")?.at;
  return confirmedAt === undefined ? null : confirmedAt + order.etaMinutes * 60_000;
}

export function staleStatusMessage(status: OrderStatus) {
  return `الطلب بقى ${statusLabels[status]}، مينفعش تعمل كده دلوقتي`;
}

type Listed = { status: OrderStatus; _creationTime: number };

export function newThenOldest(a: Listed, b: Listed) {
  return Number(b.status === "created") - Number(a.status === "created") || a._creationTime - b._creationTime;
}

export const statusLabels: Record<OrderStatus, string> = {
  created: "تم الإنشاء",
  confirmed: "مؤكد",
  with_driver: "مع المندوب",
  delivered: "تم التسليم",
  returned: "مرتجع",
  cancelled: "ملغي",
};
