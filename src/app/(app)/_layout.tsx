import { useConvexAuth, useQuery } from "convex/react";
import { Stack } from "expo-router";
import { Platform } from "react-native";
import { api } from "@/convex/_generated/api";
import { OrderCheck } from "@/components/order-check";
import { sheetOptions } from "@/components/sheet";
import { SUPPORT_PHONE } from "@/constants";
import { useAnalytics } from "@/lib/analytics";
import { usePushNotifications } from "@/lib/push";
import { stackScreenOptions } from "@/theme";

// Screens opened from a link still get the tabs underneath, so back always leads somewhere.
export const unstable_settings = { anchor: "(tabs)" };

export default function AppLayout() {
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  useAnalytics();
  usePushNotifications(me?._id, me?.isAdmin === true);
  return (
    <>
      <OrderCheck />
      <Stack screenOptions={stackScreenOptions}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="shop/[id]/index" options={{ title: "" }} />
        {/* On web, any presentation but a transparent one hides the menu below with display: none, which resets its scroll. */}
        <Stack.Screen name="shop/[id]/search" options={{ presentation: Platform.OS === "web" ? "transparentModal" : "fullScreenModal", headerShown: false }} />
        <Stack.Screen name="home-section/[id]" options={{ title: "" }} />
        <Stack.Screen name="checkout" options={{ title: "إتمام الطلب" }} />
        <Stack.Screen name="order/[id]/index" options={{ title: "" }} />
        <Stack.Screen name="special/new" options={{ title: "" }} />
        <Stack.Screen name="special/[id]" options={{ title: "" }} />
        <Stack.Screen name="admin" options={{ headerShown: false }} />
        <Stack.Screen name="product/[id]" options={sheetOptions} />
        <Stack.Screen name="sign-in" options={sheetOptions} />
        <Stack.Screen name="checkout-note" options={sheetOptions} />
        <Stack.Protected guard={SUPPORT_PHONE !== ""}>
          <Stack.Screen name="help" options={sheetOptions} />
        </Stack.Protected>
        <Stack.Protected guard={isAuthenticated}>
          <Stack.Screen name="addresses" options={sheetOptions} />
          <Stack.Screen name="address-new" options={sheetOptions} />
          <Stack.Screen name="address/[id]" options={sheetOptions} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
