import { useConvexAuth, useQuery } from "convex/react";
import { router, usePathname } from "expo-router";
import { useEffect, useEffectEvent } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { orderMissing, useOrderAttempts, type OrderKind } from "@/lib/order-attempt";
import { cartPlaced, specialPlaced } from "@/lib/placed-order";
import { showToast } from "@/lib/toast";

const screens = { cart: "/checkout", special: "/special/new" } as const;

/** Asks the server about orders sent without hearing back, from any screen and after a restart. */
export function OrderCheck() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const signedOut = !isLoading && !isAuthenticated;
  const cart = useOrderAttempts((s) => (s.cart?.state === "unconfirmed" ? s.cart : null));
  const special = useOrderAttempts((s) => (s.special?.state === "unconfirmed" ? s.special : null));
  const cartAnswer = useQuery(api.orders.placed, cart && isAuthenticated ? { key: cart.key } : "skip");
  const specialAnswer = useQuery(api.specialOrders.placed, special && isAuthenticated ? { key: special.key } : "skip");
  const path = usePathname();

  const sayMissing = useEffectEvent((kind: OrderKind) => {
    orderMissing(kind);
    const screen = screens[kind];
    showToast({
      message: "طلبك ماوصلش، ابعته تاني",
      tone: "error",
      action: path === screen ? undefined : { label: "كمل", onPress: () => router.push(screen) },
    });
  });
  const openCartOrder = useEffectEvent((orderId: Id<"orders">) =>
    cartPlaced(orderId, { atCheckout: path === screens.cart, message: "طلبك وصل" }),
  );
  const openSpecialOrder = useEffectEvent((orderId: Id<"specialOrders">) => {
    if (special) specialPlaced(orderId, JSON.parse(special.contents), { atRequest: path === screens.special });
  });

  useEffect(() => {
    if (!cartAnswer) return;
    if (cartAnswer.orderId) openCartOrder(cartAnswer.orderId);
    else sayMissing("cart");
  }, [cartAnswer]);

  useEffect(() => {
    if (!specialAnswer) return;
    if (specialAnswer.orderId) openSpecialOrder(specialAnswer.orderId);
    else sayMissing("special");
  }, [specialAnswer]);

  useEffect(() => {
    if (!signedOut) return;
    if (cart) orderMissing("cart");
    if (special) orderMissing("special");
  }, [signedOut, cart, special]);

  return null;
}
