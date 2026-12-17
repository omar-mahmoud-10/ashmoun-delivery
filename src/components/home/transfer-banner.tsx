import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { shopNames } from "@/convex/lib/orders";
import { AppText } from "@/components/app-text";
import { needsTransfer, orderLook, orderProgress, ProgressBar } from "@/components/order-status";
import { colors, fonts, radius, space } from "@/theme";

export function TransferBanner() {
  const { isAuthenticated } = useConvexAuth();
  const orders = useQuery(api.orders.mine, isAuthenticated ? {} : "skip");
  const order = orders?.find(needsTransfer);
  if (!order) return null;
  const look = orderLook(order);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint="كمل التحويل"
      onPress={() => router.push({ pathname: "/order/[id]", params: { id: order._id } })}
      style={({ pressed }) => [styles.banner, pressed && styles.pressed]}>
      <View style={styles.row}>
        <Ionicons name={look.icon} size={24} color={colors.onPrimary} />
        <View style={styles.body}>
          <AppText variant="subtitle" tone="onPrimary">
            {`طلبك ${look.short}`}
          </AppText>
          <AppText variant="caption" tone="onPrimary" numberOfLines={1} style={styles.sub}>
            {shopNames(order.shops)}
          </AppText>
        </View>
        <View style={styles.action}>
          <AppText variant="caption" tone="onPrimary" style={styles.actionLabel}>
            كمل
          </AppText>
        </View>
      </View>
      <ProgressBar value={orderProgress("created")} track="#4A4038" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: { gap: space.sm, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.ink },
  pressed: { opacity: 0.9 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  body: { flex: 1 },
  sub: { opacity: 0.75 },
  action: { paddingHorizontal: space.md, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.primary },
  actionLabel: { fontFamily: fonts.bold },
});
