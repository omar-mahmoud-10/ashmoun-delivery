import { expect, test, vi } from "vitest";
import type { Id } from "@/convex/_generated/dataModel";
import { useCart } from "./cart";

vi.mock("@/lib/analytics", () => ({ posthog: undefined }));
vi.mock("@/lib/haptics", () => ({ haptics: {} }));
vi.mock("@/lib/toast", () => ({ showToast: () => {} }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

const dish = {
  shop: { id: "shop" as Id<"shops">, name: "محل" },
  productId: "dish" as Id<"products">,
  name: "طبق",
  optionsLabel: "",
  selections: [],
  unitPrice: 50,
  quantity: 1,
};

test("a delivery note stays with its cart and never reaches the next one", () => {
  const cart = useCart.getState;
  cart().add(dish);
  cart().setNote("سيبه عند الباب");
  cart().add({ ...dish, note: "من غير بصل" });
  expect(cart().note).toBe("سيبه عند الباب");

  for (const line of cart().lines) cart().setQuantity(line.key, 0);
  cart().add(dish);
  expect(cart().note).toBe("");
});
