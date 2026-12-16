import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { isOpenAt } from "@/convex/lib/hours";
import type { SpecialOrderThread } from "@/convex/lib/specialOrderThread";
import { priceTotal } from "@/convex/lib/specialOrders";
import { nextOpeningTime } from "@/components/shop-status";
import { errorMessage } from "@/lib/errors";
import { mapLink, sendToDriver } from "@/lib/links";
import { orderCode } from "@/lib/order-code";
import { showToast } from "@/lib/toast";
import { useNow } from "@/lib/use-now";
import { formatPrice } from "@/theme";

/** Why new special orders aren't taken now, null when they are, undefined while loading. */
export function useSpecialClosed() {
  const service = useQuery(api.specialOrders.service);
  const now = useNow();
  if (service === undefined) return undefined;
  if (service.deliveryPaused) return "التوصيل واقف دلوقتي، جرب كمان شوية";
  if (service.paused) return "واقفين مؤقتاً، جرب كمان شوية";
  if (isOpenAt(service.hours, now)) return null;
  const opening = nextOpeningTime(service.hours, now);
  return opening === null ? "مقفول دلوقتي" : `مقفول دلوقتي، هنفتح ${opening}`;
}

/** Moves a request staff haven't accepted yet to another of the customer's addresses. */
export function useSpecialAddress() {
  const setAddress = useMutation(api.specialOrders.setAddress);
  return async (orderId: Id<"specialOrders">, addressId: Id<"addresses">) => {
    try {
      await setAddress({ orderId, addressId });
      showToast({ message: "هنوصل الطلب للعنوان ده", icon: "location" });
    } catch (e) {
      showToast({ message: errorMessage(e), icon: "alert-circle", tone: "error" });
    }
  };
}

function requestLines({ content }: SpecialOrderThread["messages"][number]) {
  switch (content.kind) {
    case "text":
      return [content.text];
    case "photos":
      return content.urls.map((url) => `صورة: ${url}`);
    case "voice":
      return content.url === null ? [] : [`تسجيل صوتي: ${content.url}`];
    default: {
      const _exhaustive: never = content;
      return _exhaustive;
    }
  }
}

function driverMessage(order: SpecialOrderThread) {
  const { street, location } = order.address;
  return [
    `طلب خاص ${orderCode(order._id)}`,
    ...order.messages.filter((m) => m.from === "customer").flatMap(requestLines),
    "",
    `${order.customerName} · ${order.customerPhone}`,
    `📍 ${street}`,
    ...(location ? [mapLink(location)] : []),
    "",
    order.price
      ? `المطلوب كاش: ${formatPrice(priceTotal(order.price))}`
      : "بعد ما تشتري، كلمنا قول لنا السعر قبل ما تتحرك للعميل.",
  ].join("\n");
}

export async function sendRequestToDriver(order: SpecialOrderThread, driverPhone: string | undefined) {
  try {
    await sendToDriver(driverPhone, driverMessage(order));
  } catch {
    showToast({ message: "مقدرناش نفتح واتساب، ابعت الطلب من صفحة الطلب", tone: "error" });
  }
}
