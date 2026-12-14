import type { Doc } from "@/convex/_generated/dataModel";

export type DishShop = Pick<Doc<"shops">, "_id" | "name" | "hours" | "paused">;

type OpenedDish = { product: Doc<"products">; shop: DishShop };

let opened: OpenedDish | undefined;

/** Keeps the dish a list already has, so its sheet opens full while the live copy loads. */
export function rememberDish(dish: OpenedDish) {
  opened = dish;
}

export function rememberedDish(productId: string) {
  return opened?.product._id === productId ? opened : undefined;
}
