import { router } from "expo-router";
import type { Id } from "@/convex/_generated/dataModel";
import { useCart } from "./cart";
import { haptics } from "./haptics";
import { useOrderAttempts } from "./order-attempt";
import { useSpecialDraft, withoutSent, type Draft } from "./special-draft";
import { showToast } from "./toast";

/** Empties the cart its order was made from, then opens the order, or offers to when the customer has left checkout. */
export function cartPlaced(orderId: Id<"orders">, { atCheckout, message }: { atCheckout: boolean; message?: string }) {
  const openOrder = () => router.push({ pathname: "/order/[id]", params: { id: orderId } });
  haptics.success();
  useCart.getState().clear();
  if (atCheckout) {
    router.dismissAll();
    openOrder();
    if (message) showToast({ message, icon: "checkmark-circle" });
  } else {
    showToast({ message: "طلبك وصل", icon: "checkmark-circle", action: { label: "افتحه", onPress: openOrder } });
  }
}

/** Takes the sent request out of the draft, then opens its chat, or offers to when the customer has left the screen. */
export function specialPlaced(orderId: Id<"specialOrders">, sent: Draft, { atRequest }: { atRequest: boolean }) {
  const thread = { pathname: "/special/[id]", params: { id: orderId } } as const;
  haptics.success();
  useOrderAttempts.setState({ special: null });
  useSpecialDraft.setState((latest) => withoutSent(latest, sent));
  if (atRequest) return router.replace(thread);
  showToast({ message: "طلبك اتبعت", icon: "checkmark-circle", action: { label: "افتحه", onPress: () => router.push(thread) } });
}
