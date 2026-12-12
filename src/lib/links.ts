import * as WebBrowser from "expo-web-browser";
import { Linking, Share } from "react-native";
import { normalizePhone } from "@/convex/lib/phone";
import { showToast } from "@/lib/toast";

export function callPhone(phone: string, who: string) {
  Linking.openURL(`tel:${phone}`).catch(() =>
    showToast({ message: `الجهاز ده مش بيدعم الاتصال، رقم ${who} ${phone}`, tone: "error" }),
  );
}

export function mapLink(point: { lat: number; lng: number }) {
  return `https://maps.google.com/?q=${point.lat},${point.lng}`;
}

/** Opens the driver's WhatsApp chat with `message` typed, or the share sheet when the number can't be used. */
export async function sendToDriver(driverPhone: string | undefined, message: string) {
  const phone = driverPhone === undefined ? null : normalizePhone(driverPhone);
  if (phone) return void (await Linking.openURL(`https://wa.me/2${phone}?text=${encodeURIComponent(message)}`));
  try {
    await Share.share({ message });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") return;
    await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`);
  }
}

/** Opens a photo full size in the browser, where it can be zoomed. */
export function openPhoto(url: string) {
  WebBrowser.openBrowserAsync(url).catch(() => showToast({ message: "مقدرناش نفتح الصورة", tone: "error" }));
}
