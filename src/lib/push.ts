import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation } from "convex/react";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

let deviceToken: string | null = null;

// expo-notifications throws on web when reading the last response.
const useLastNotificationResponse =
  Platform.OS === "web" ? () => null : Notifications.useLastNotificationResponse;

async function currentPushToken() {
  if (Platform.OS === "web" || !Device.isDevice) return null;
  if (!(await Notifications.getPermissionsAsync()).granted) return null;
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
 * Registers a device that already allows notifications for order-status pushes, under whoever is signed in, and opens the
 * order when a push is tapped, including the tap that launched a closed app. Customers are asked on their order's page
 * ({@link useNotificationAsk}); admins don't get there, so they are asked here.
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
    const { orderId, specialOrderId, adminSpecialOrderId } = data;
    if (typeof orderId === "string") router.push({ pathname: "/order/[id]", params: { id: orderId } });
    else if (typeof specialOrderId === "string") router.push({ pathname: "/special/[id]", params: { id: specialOrderId } });
    else if (typeof adminSpecialOrderId === "string") router.push({ pathname: "/admin/special/[id]", params: { id: adminSpecialOrderId } });
    Notifications.clearLastNotificationResponse();
  }, [userId, lastResponse]);
}

/** Whether the phone can still be asked to allow notifications, and the call that asks. */
export function useNotificationAsk() {
  const register = useRegisterDevice();
  const [needed, setNeeded] = useState(false);

  useEffect(() => {
    if (Platform.OS === "web") return;
    Notifications.getPermissionsAsync()
      .then(({ granted, canAskAgain }) => setNeeded(!granted && canAskAgain))
      .catch(() => {});
  }, []);

  function ask() {
    register({ ask: true })
      .catch(() => {})
      .finally(() => setNeeded(false));
  }

  return { needed, ask };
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
