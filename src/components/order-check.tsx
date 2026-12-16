import { useConvexAuth, useMutation } from "convex/react";
import { router, usePathname } from "expo-router";
import { useEffect, useEffectEvent } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { forgetMissing, NOT_ARRIVED, useOrderAttempts, type OrderKind } from "@/lib/order-attempt";
import { cartPlaced, ORDER_SENT, specialPlaced } from "@/lib/placed-order";
import { emptyDraft } from "@/lib/special-draft";
import { showToast } from "@/lib/toast";

const screens = { cart: "/checkout", special: "/special/new" } as const;

const useUnconfirmedKey = (kind: OrderKind) =>
  useOrderAttempts((s) => (s[kind]?.state === "unconfirmed" ? s[kind].key : null));

export function OrderCheck() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const signedOut = !isLoading && !isAuthenticated;
  const cartKey = useUnconfirmedKey("cart");
  const specialKey = useUnconfirmedKey("special");
  const settleCart = useMutation(api.orders.settle);
  const settleSpecial = useMutation(api.specialOrders.settle);
  const path = usePathname();

  const sayMissing = useEffectEvent((kind: OrderKind) => {
    useOrderAttempts.setState((attempts) => ({ [kind]: attempts[kind] && { ...attempts[kind], state: "missing" } }));
    const screen = screens[kind];
    if (path === screen) return;
    showToast({ message: NOT_ARRIVED, tone: "error", action: { label: "كمل", onPress: () => router.push(screen) } });
  });
  const cartSettled = useEffectEvent((key: string, orderId: Id<"orders"> | null) => {
    if (useOrderAttempts.getState().cart?.key !== key) return;
    if (orderId) cartPlaced(orderId, { atCheckout: path === screens.cart, message: ORDER_SENT });
    else sayMissing("cart");
  });
  const specialSettled = useEffectEvent((key: string, orderId: Id<"specialOrders"> | null) => {
    const attempt = useOrderAttempts.getState().special;
    if (attempt?.key !== key) return;
    if (orderId) specialPlaced(orderId, attempt.draft ?? emptyDraft, { atRequest: path === screens.special });
    else sayMissing("special");
  });

  useEffect(() => {
    if (cartKey && isAuthenticated) void settleCart({ key: cartKey }).then((orderId) => cartSettled(cartKey, orderId));
  }, [cartKey, isAuthenticated, settleCart]);

  useEffect(() => {
    if (specialKey && isAuthenticated) void settleSpecial({ key: specialKey }).then((orderId) => specialSettled(specialKey, orderId));
  }, [specialKey, isAuthenticated, settleSpecial]);

  useEffect(() => {
    if (!signedOut) return;
    if (cartKey) useOrderAttempts.setState({ cart: null });
    if (specialKey) useOrderAttempts.setState({ special: null });
    forgetMissing("cart");
    forgetMissing("special");
  }, [signedOut, cartKey, specialKey]);

  return null;
}
