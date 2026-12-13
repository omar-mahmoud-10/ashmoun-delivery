import AsyncStorage from "@react-native-async-storage/async-storage";
import { ConvexError } from "convex/values";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Draft } from "./special-draft";

type Attempt = { key: string; state: "sending" | "unconfirmed"; draft?: Draft };
type Attempts = { cart: Attempt | null; special: Attempt | null };
export type OrderKind = keyof Attempts;

export const STILL_CHECKING = "لسه بنتأكد إن طلبك وصل، هنقولك أول ما نعرف";

const unconfirmed = (attempt: Attempt | null): Attempt | null => attempt && { ...attempt, state: "unconfirmed" };

export const useOrderAttempts = create<Attempts>()(
  persist((): Attempts => ({ cart: null, special: null }), {
    name: "order-attempts",
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ cart, special }) => ({ cart: unconfirmed(cart), special: unconfirmed(special) }),
  }),
);

export async function sendOrder<OrderId>(kind: OrderKind, send: (key: string) => Promise<OrderId>, draft?: Draft) {
  const key = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const attempt: Attempt = { key, state: "sending", draft };
  useOrderAttempts.setState({ [kind]: attempt });
  try {
    const orderId = await send(key);
    useOrderAttempts.setState({ [kind]: null });
    return orderId;
  } catch (e) {
    useOrderAttempts.setState({ [kind]: e instanceof ConvexError ? null : unconfirmed(attempt) });
    throw e;
  }
}
