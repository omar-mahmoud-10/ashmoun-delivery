import * as WebBrowser from "expo-web-browser";
import { Linking, Platform, Share } from "react-native";
import { normalizePhone } from "@/convex/lib/phone";
import { SUPPORT_PHONE } from "@/constants";
import { showToast } from "@/lib/toast";

export function callPhone(phone: string, who: string) {
  // A browser can't say whether anything handled the call, and most desktops do nothing.
  if (Platform.OS === "web") showToast({ message: `رقم ${who} ${phone}`, icon: "call" });
  Linking.openURL(`tel:${phone}`).catch(() =>
    showToast({ message: `الجهاز ده مش بيدعم الاتصال، رقم ${who} ${phone}`, tone: "error" }),
  );
}

function whatsappLink(phone: string, message: string) {
  return `https://wa.me/2${phone}?text=${encodeURIComponent(message)}`;
}

export function callSupport() {
  callPhone(SUPPORT_PHONE, "الدعم");
}

export function messageSupport(message = "") {
  Linking.openURL(whatsappLink(SUPPORT_PHONE, message)).catch(() =>
    showToast({ message: `مقدرناش نفتح واتساب، رقم الدعم ${SUPPORT_PHONE}`, tone: "error" }),
  );
}

export function mapLink(point: { lat: number; lng: number }) {
  return `https://maps.google.com/?q=${point.lat},${point.lng}`;
}

/** Opens the driver's WhatsApp chat with `message` typed, or the share sheet when the number can't be used. */
export async function sendToDriver(driverPhone: string | undefined, message: string) {
  const phone = driverPhone === undefined ? null : normalizePhone(driverPhone);
  if (phone) return void (await Linking.openURL(whatsappLink(phone, message)));
  try {
    await Share.share({ message });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") return;
    await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`);
  }
}

function openInBrowser(url: string, failure: string) {
  WebBrowser.openBrowserAsync(url).catch(() => showToast({ message: failure, tone: "error" }));
}

/** Opens a photo full size in the browser, where it can be zoomed. */
export function openPhoto(url: string) {
  openInBrowser(url, "مقدرناش نفتح الصورة");
}

export function openPage(url: string) {
  openInBrowser(url, "مقدرناش نفتح الصفحة");
}
