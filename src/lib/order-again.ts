import { useConvex } from "convex/react";
import { router } from "expo-router";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { cartIsWaiting, goesOverLimit, OVER_LIMIT, useCart } from "./cart";
import { errorMessage } from "./errors";
import { haptics } from "./haptics";
import { showToast } from "./toast";

function leftOutNote(names: string[]) {
  if (names.length === 0) return "";
  return names.length === 1 ? ` · ${names[0]} مش متاح دلوقتي` : ` · ${names.join("، ")} مش متاحين دلوقتي`;
}

export function useOrderAgain() {
  const convex = useConvex();
  const [pendingId, setPendingId] = useState<Id<"orders"> | null>(null);

  async function orderAgain(orderId: Id<"orders">) {
    if (pendingId !== null || cartIsWaiting()) return;
    setPendingId(orderId);
    try {
      const { lines, leftOut, hadNotes } = await convex.query(api.reorder.lines, { orderId });
      if (lines.length === 0) {
        showToast({ message: "مفيش حاجة من الطلب ده متاحة دلوقتي", tone: "error" });
        return;
      }
      haptics.tap();
      const overLimit = lines.some(goesOverLimit);
      for (const line of lines) useCart.getState().add(line);
      router.push("/cart");
      showToast({
        message: `اتضاف للسلة${overLimit ? ` · ${OVER_LIMIT}` : ""}${leftOutNote(leftOut)}${hadNotes ? " · اكتب ملاحظات الأصناف تاني لو محتاجها" : ""}`,
        icon: "cart",
      });
    } catch (e) {
      showToast({ message: errorMessage(e), tone: "error" });
    } finally {
      setPendingId(null);
    }
  }

  return { orderAgain, pendingId };
}
