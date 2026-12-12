import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { shopNames } from "@/convex/lib/orders";
import { AppText } from "@/components/app-text";
import { expectedArrival } from "@/convex/lib/orderStatus";
import { isActive, needsTransfer, orderProgress, ProgressBar, orderLook } from "@/components/order-status";
import { arrivalLabel } from "@/lib/eta";
import { useNow } from "@/lib/use-now";
import { colors, fonts, radius, space } from "@/theme";

export function LiveOrderBanner() {
  const { isAuthenticated } = useConvexAuth();
  const orders = useQuery(api.orders.mine, isAuthenticated ? {} : "skip");
  const now = useNow();
  const order = orders?.find((o) => isActive(o.status));
  if (!order || !isActive(order.status)) return null;
  const look = orderLook(order);
  const arrival = expectedArrival(order);

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint={needsTransfer(order) ? "كمل التحويل" : "تتبع الطلب"}
      onPress={() => router.push({ pathname: "/order/[id]", params: { id: order._id } })}
      style={({ pressed }) => [styles.banner, pressed && styles.pressed]}>
      <View style={styles.row}>
        <Ionicons name={look.icon} size={24} color={colors.onPrimary} />
        <View style={styles.body}>
          <AppText variant="subtitle" tone="onPrimary">
            طلبك {look.short}
          </AppText>
          <AppText variant="caption" tone="onPrimary" numberOfLines={1} style={styles.sub}>
            {arrival === null ? shopNames(order.shops) : `${arrivalLabel(arrival, now)} · ${shopNames(order.shops)}`}
          </AppText>
        </View>
        <View style={styles.track}>
          <AppText variant="caption" tone="onPrimary" style={styles.trackLabel}>
            {needsTransfer(order) ? "كمل" : "تتبع"}
          </AppText>
        </View>
      </View>
      <ProgressBar value={orderProgress(order.status)} track="#4A4038" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: { gap: space.sm, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.ink },
  pressed: { opacity: 0.9 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  body: { flex: 1 },
  sub: { opacity: 0.75 },
  track: { paddingHorizontal: space.md, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.primary },
  trackLabel: { fontFamily: fonts.bold },
});
