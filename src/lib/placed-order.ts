import { router } from "expo-router";
import type { Id } from "@/convex/_generated/dataModel";
import { useCart } from "./cart";
import { haptics } from "./haptics";
import { useOrderAttempts } from "./order-attempt";
import { useSpecialDraft, withoutSent, type Draft } from "./special-draft";
import { showToast } from "./toast";

export const ORDER_SENT = "طلبك اتبعت";

export function cartPlaced(orderId: Id<"orders">, { atCheckout, message }: { atCheckout: boolean; message?: string }) {
  const openOrder = () => router.push({ pathname: "/order/[id]", params: { id: orderId } });
  haptics.success();
  useCart.getState().clear();
  if (atCheckout) {
    router.dismissAll();
    openOrder();
    if (message) showToast({ message, icon: "checkmark-circle" });
  } else {
    showToast({ message: ORDER_SENT, icon: "checkmark-circle", action: { label: "افتحه", onPress: openOrder } });
  }
}

export function specialPlaced(orderId: Id<"specialOrders">, sent: Draft, { atRequest }: { atRequest: boolean }) {
  const thread = { pathname: "/special/[id]", params: { id: orderId } } as const;
  haptics.success();
  useOrderAttempts.setState({ special: null });
  useSpecialDraft.setState((latest) => withoutSent(latest, sent));
  if (atRequest) return router.replace(thread);
  showToast({ message: ORDER_SENT, icon: "checkmark-circle", action: { label: "افتحه", onPress: () => router.push(thread) } });
}
