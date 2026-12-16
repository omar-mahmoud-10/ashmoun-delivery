import { useConvex } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { router } from "expo-router";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { cartIsWaiting, goesOverLimit, OVER_LIMIT, useCart } from "./cart";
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
    ...(reworded.size > 0 ? [`اختيارات ${[...reworded].join("، ")} اتغيرت`] : []),
  ];
}

function chooseAgain(changed: Lines["changed"]) {
  const [first, ...rest] = changed;
  if (first === undefined) return undefined;
  const { productId, shopId } = first;
  const onPress = rest.every((other) => other.productId === productId)
    ? () => router.push({ pathname: "/product/[id]", params: { id: productId, from: "reorder" } })
    : () => router.push({ pathname: "/shop/[id]", params: { id: shopId, dish: productId } });
  return { label: "اختار", onPress };
}

export function useOrderAgain() {
  const convex = useConvex();
  const [pendingId, setPendingId] = useState<Id<"orders"> | null>(null);

  async function orderAgain(orderId: Id<"orders">) {
    if (pendingId !== null || cartIsWaiting()) return;
    setPendingId(orderId);
    try {
      const { lines, leftOut, changed = [], hadNotes }: Reorder = await convex.query(api.reorder.lines, { orderId });
      const missing = missingNotes(leftOut, changed);
      const action = chooseAgain(changed);
      if (lines.length === 0) {
        showToast(action ? { message: missing.join(" · "), action } : { message: "مفيش حاجة من الطلب ده متاحة دلوقتي", tone: "error" });
        return;
      }
      haptics.tap();
      const overLimit = lines.some(goesOverLimit);
      for (const line of lines) useCart.getState().add(line);
      router.push("/cart");
      showToast({
        message: [
          "اتضاف للسلة",
          ...(overLimit ? [OVER_LIMIT] : []),
          ...missing,
          ...(hadNotes ? ["اكتب ملاحظات الأصناف تاني لو محتاجها"] : []),
        ].join(" · "),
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
