import type { Point } from "@/convex/lib/deliveryArea";

export type { Point };

export const canPickOnMap = false;

export function PinPicker(_: { initial?: Point; onClose: () => void; onConfirm: (point: Point) => void }) {
  return null;
}

export function PinPreview(_: { point: Point; onPress: () => void }) {
  return null;
}
