import { Linking } from "react-native";
import { confirm } from "@/lib/confirm";

export async function offerSettings(ask: { title: string; message: string }) {
  if (await confirm({ ...ask, confirmLabel: "افتح الإعدادات", cancelLabel: "مش دلوقتي", kind: "primary" })) await Linking.openSettings();
}
