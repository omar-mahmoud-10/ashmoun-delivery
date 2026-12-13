import { useConvex } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { router } from "expo-router";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useCart } from "./cart";
import { errorMessage } from "./errors";
import { haptics } from "./haptics";
import { showToast } from "./toast";

type Lines = FunctionReturnType<typeof api.reorder.lines>;
/** The backend can be older than the app, and then it doesn't say which dishes changed. */
type Reorder = Omit<Lines, "changed"> & Partial<Pick<Lines, "changed">>;

function missingNotes(leftOut: string[], changed: Lines["changed"]) {
  const reworded = new Set(changed.map(({ name }) => name));
  const gone = [...leftOut];
  for (const { name } of changed) gone.splice(gone.indexOf(name), 1);
  return [
    ...(gone.length > 0 ? [`${gone.join("، ")} ${gone.length === 1 ? "مش متاح" : "مش متاحين"} دلوقتي`] : []),
    ...(reworded.size > 0 ? [`اختيارات ${[...reworded].join("، ")} اتغيرت، اختار تاني`] : []),
  ];
}

const openDish = (id: Id<"products">) => router.push({ pathname: "/product/[id]", params: { id } });

export function useOrderAgain() {
  const convex = useConvex();
  const [pendingId, setPendingId] = useState<Id<"orders"> | null>(null);

  async function orderAgain(orderId: Id<"orders">) {
    if (pendingId !== null) return;
    setPendingId(orderId);
    try {
      const { lines, leftOut, changed = [], hadNotes }: Reorder = await convex.query(api.reorder.lines, { orderId });
      const missing = missingNotes(leftOut, changed);
      const action = changed.length > 0 ? { label: "اختار", onPress: () => openDish(changed[0].productId) } : undefined;
      if (lines.length === 0) {
        showToast({ message: changed.length > 0 ? missing.join(" · ") : "مفيش حاجة من الطلب ده متاحة دلوقتي", tone: "error", action });
        return;
      }
      haptics.tap();
      for (const line of lines) useCart.getState().add(line);
      router.push("/cart");
      showToast({
        message: ["اتضاف للسلة", ...missing, ...(hadNotes ? ["اكتب ملاحظات الأصناف تاني لو محتاجها"] : [])].join(" · "),
        icon: "cart",
        action,
      });
    } catch (e) {
      showToast({ message: errorMessage(e), tone: "error" });
    } finally {
      setPendingId(null);
    }
  }

  return { orderAgain, pendingId };
}
