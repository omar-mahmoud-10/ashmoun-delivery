import AsyncStorage from "@react-native-async-storage/async-storage";
import { ConvexError } from "convex/values";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type Attempt = { key: string; contents: string; state: "sending" | "unconfirmed" | "missing" };
type Attempts = { cart: Attempt | null; special: Attempt | null };
export type OrderKind = keyof Attempts;

export const STILL_CHECKING = "لسه بنتأكد إن طلبك وصل، هنقولك أول ما نعرف";

function afterRestart(attempt: Attempt | null): Attempt | null {
  return attempt?.state === "sending" ? { ...attempt, state: "unconfirmed" } : attempt;
}

/** The last order sent of each kind, until the server has answered whether it arrived. */
export const useOrderAttempts = create<Attempts>()(
  persist((): Attempts => ({ cart: null, special: null }), {
    name: "order-attempts",
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ cart, special }) => ({ cart: afterRestart(cart), special: afterRestart(special) }),
  }),
);

/** Whether the order may still be on its way. Nothing it was made from can change until that is known. */
export function isPending(attempt: Attempt | null) {
  return attempt !== null && attempt.state !== "missing";
}

/** Lets an order that never arrived be changed or sent again, still under its key while its contents stay the same. */
export function orderMissing(kind: OrderKind) {
  const attempt = useOrderAttempts.getState()[kind];
  if (attempt) useOrderAttempts.setState({ [kind]: { ...attempt, state: "missing" } });
}

/**
 * Sends an order under a key that a later try with the same contents reuses, so the server places it once.
 * A `ConvexError` is the server refusing it; any other error leaves the attempt unconfirmed.
 */
export async function sendOrder<OrderId>(kind: OrderKind, contents: string, send: (key: string) => Promise<OrderId>) {
  const last = useOrderAttempts.getState()[kind];
  const key = last?.contents === contents ? last.key : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  useOrderAttempts.setState({ [kind]: { key, contents, state: "sending" } });
  try {
    const orderId = await send(key);
    useOrderAttempts.setState({ [kind]: null });
    return orderId;
  } catch (e) {
    useOrderAttempts.setState({ [kind]: e instanceof ConvexError ? null : { key, contents, state: "unconfirmed" } });
    throw e;
  }
}
