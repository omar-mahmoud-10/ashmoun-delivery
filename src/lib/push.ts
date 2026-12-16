import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation } from "convex/react";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { offerSettings } from "@/lib/permissions";

let deviceToken: string | null = null;

// expo-notifications throws on web when reading the last response.
const useLastNotificationResponse =
  Platform.OS === "web" ? () => null : Notifications.useLastNotificationResponse;

async function currentPushToken() {
  if (Platform.OS === "web" || !(await Notifications.getPermissionsAsync()).granted) return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  return projectId ? (await Notifications.getExpoPushTokenAsync({ projectId })).data : null;
}

function useRegisterDevice() {
  const savePushToken = useMutation(api.users.savePushToken);
  return useCallback(
    async ({ ask }: { ask: boolean }) => {
      if (Platform.OS === "web") return;
      if (Platform.OS === "android") {
        // Android 13 shows the permission question only once a channel exists.
        await Notifications.setNotificationChannelAsync("orders", {
          name: "حالة الطلبات",
          importance: AndroidImportance.HIGH,
        });
      }
      if (ask) await Notifications.requestPermissionsAsync();
      const token = await currentPushToken();
      if (!token) return;
      deviceToken = token;
      await savePushToken({ token });
    },
    [savePushToken],
  );
}

/**
 * Registers a device that already allows notifications for order-status pushes, and opens the order when a push is tapped,
 * including the tap that launched a closed app. Only admins are asked to allow them here; see {@link useNotificationAsk}.
 */
export function usePushNotifications(userId: Id<"users"> | undefined, isAdmin: boolean) {
  const register = useRegisterDevice();
  const lastResponse = useLastNotificationResponse();

  useEffect(() => {
    if (userId) register({ ask: isAdmin }).catch(() => {});
  }, [userId, isAdmin, register]);

  useEffect(() => {
    if (!userId || !lastResponse) return;
    const data = lastResponse.notification.request.content.data ?? {};
    const { orderId, adminOrderId, specialOrderId, adminSpecialOrderId } = data;
    if (typeof orderId === "string") router.push({ pathname: "/order/[id]", params: { id: orderId } });
    else if (typeof adminOrderId === "string") router.push({ pathname: "/admin/order/[id]", params: { id: adminOrderId } });
    else if (typeof specialOrderId === "string") router.push({ pathname: "/special/[id]", params: { id: specialOrderId } });
    else if (typeof adminSpecialOrderId === "string") router.push({ pathname: "/admin/special/[id]", params: { id: adminSpecialOrderId } });
    Notifications.clearLastNotificationResponse();
  }, [userId, lastResponse]);
}

export function useNotificationAsk() {
  const register = useRegisterDevice();
  const [needed, setNeeded] = useState(false);

  useEffect(() => {
    if (Platform.OS === "web") return;
    Notifications.getPermissionsAsync()
      .then(({ granted }) => setNeeded(!granted))
      .catch(() => {});
  }, []);

  async function ask() {
    setNeeded(false);
    const before = await Notifications.getPermissionsAsync();
    await register({ ask: true });
    const after = await Notifications.getPermissionsAsync();
    // Android also reports "can't ask again" after Back on its question, so only a second such answer means it is blocked.
    if (after.granted || after.canAskAgain || before.canAskAgain) return;
    offerSettings({ title: "الإشعارات مقفولة", message: "افتحها للتطبيق من إعدادات الموبايل عشان نعرّفك بكل جديد في طلبك." });
    const returning = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      returning.remove();
      register({ ask: false }).catch(() => {});
    });
  }

  return { needed, ask: () => void ask().catch(() => {}) };
}

export function useSignOut() {
  const { signOut } = useAuthActions();
  const removePushToken = useMutation(api.users.removePushToken);
  return useCallback(async () => {
    const token = deviceToken ?? (await currentPushToken().catch(() => null));
    if (token) await removePushToken({ token }).catch(() => {});
    deviceToken = null;
    await signOut();
  }, [removePushToken, signOut]);
}
