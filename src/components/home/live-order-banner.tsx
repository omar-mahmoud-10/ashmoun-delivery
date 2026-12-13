import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { shopNames } from "@/convex/lib/orders";
import { AppText } from "@/components/app-text";
import { expectedArrival } from "@/convex/lib/orderStatus";
import { specialOrderArrival } from "@/convex/lib/specialOrders";
import { isActive, needsTransfer, orderLook, orderProgress, ProgressBar, type ActiveStatus } from "@/components/order-status";
import { specialLook } from "@/components/special/special-status";
import { arrivalLabel, isLate } from "@/lib/eta";
import { useNow } from "@/lib/use-now";
import { colors, fonts, radius, space, type IconName } from "@/theme";

export function LiveOrderBanner() {
  const { isAuthenticated } = useConvexAuth();
  const orders = useQuery(api.orders.mine, isAuthenticated ? {} : "skip");
  const order = orders?.find(needsTransfer) ?? orders?.find((o) => isActive(o.status));
  if (!order || !isActive(order.status)) return null;
  const look = orderLook(order);
  return (
    <Banner
      icon={look.icon}
      title={`طلبك ${look.short}`}
      about={shopNames(order.shops)}
      arrival={expectedArrival(order)}
      status={order.status}
      action={needsTransfer(order) ? { label: "كمل", hint: "كمل التحويل" } : follow}
      onPress={() => router.push({ pathname: "/order/[id]", params: { id: order._id } })}
    />
  );
}

export function LiveSpecialOrderBanner() {
  const { isAuthenticated } = useConvexAuth();
  const orders = useQuery(api.specialOrders.mine, isAuthenticated ? {} : "skip");
  const order = orders?.find((o) => isActive(o.status));
  if (!order || !isActive(order.status)) return null;
  return (
    <Banner
      icon={specialLook[order.status].icon}
      title={specialLook[order.status].title}
      about={order.snippet}
      arrival={specialOrderArrival(order)}
      status={order.status}
      action={follow}
      onPress={() => router.push({ pathname: "/special/[id]", params: { id: order._id } })}
    />
  );
}

const follow = { label: "تتبع", hint: "تتبع الطلب" };

type BannerProps = {
  icon: IconName;
  title: string;
  about: string;
  arrival: number | null;
  status: ActiveStatus;
  action: { label: string; hint: string };
  onPress: () => void;
};

function Banner({ icon, title, about, arrival, status, action, onPress }: BannerProps) {
  const now = useNow();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint={action.hint}
      onPress={onPress}
      style={({ pressed }) => [styles.banner, pressed && styles.pressed]}>
      <View style={styles.row}>
        <Ionicons name={icon} size={24} color={colors.onPrimary} />
        <View style={styles.body}>
          <AppText variant="subtitle" tone="onPrimary">
            {title}
          </AppText>
          <AppText variant="caption" tone="onPrimary" numberOfLines={1} style={arrival !== null && isLate(arrival, now) ? styles.late : styles.sub}>
            {arrival === null ? about : `${arrivalLabel(arrival, now)} · ${about}`}
          </AppText>
        </View>
        <View style={styles.track}>
          <AppText variant="caption" tone="onPrimary" style={styles.trackLabel}>
            {action.label}
          </AppText>
        </View>
      </View>
      <ProgressBar value={orderProgress(status)} track="#4A4038" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: { gap: space.sm, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.ink },
  pressed: { opacity: 0.9 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  body: { flex: 1 },
  sub: { opacity: 0.75 },
  late: { fontFamily: fonts.bold },
  track: { paddingHorizontal: space.md, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.primary },
  trackLabel: { fontFamily: fonts.bold },
});
