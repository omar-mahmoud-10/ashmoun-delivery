import AsyncStorage from "@react-native-async-storage/async-storage";
import { ConvexError } from "convex/values";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Draft } from "./special-draft";

type Attempt = { key: string; state: "sending" | "unconfirmed" | "missing"; draft?: Draft };
type Attempts = { cart: Attempt | null; special: Attempt | null };
export type OrderKind = keyof Attempts;

export const STILL_CHECKING = "مش متأكدين إن طلبك اتبعت، هنتأكد أول ما النت يظبط";
export const NOT_ARRIVED = "طلبك ماتبعتش، ابعته تاني";

const unconfirmed = (attempt: Attempt): Attempt => ({ ...attempt, state: "unconfirmed" });
const saved = (attempt: Attempt | null) => (attempt?.state === "sending" ? unconfirmed(attempt) : attempt);

export const isPending = (attempt: Attempt | null) => attempt !== null && attempt.state !== "missing";

export const useOrderAttempts = create<Attempts>()(
  persist((): Attempts => ({ cart: null, special: null }), {
    name: "order-attempts",
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ cart, special }) => ({ cart: saved(cart), special: saved(special) }),
  }),
);

export function forgetMissing(kind: OrderKind) {
  if (useOrderAttempts.getState()[kind]?.state === "missing") useOrderAttempts.setState({ [kind]: null });
}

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
