import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "convex/react";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { shopNames } from "@/convex/lib/orders";
import { AdminGrid, adminPage } from "@/components/admin-grid";
import { PrepaidPill } from "@/components/admin-payment";
import { AppText } from "@/components/app-text";
import { StatusPill } from "@/components/order-status";
import { cairoFormat } from "@/lib/cairo-time";
import { orderCode } from "@/lib/order-code";
import { card, colors, formatPrice, radius, space, type IconName } from "@/theme";

const timeFormat = cairoFormat({
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

export default function AdminOrders() {
  const [view, setView] = useState<"active" | "done">("active");
  const orders = useQuery(api.admin.orders, { view });

  return (
    <ScrollView contentContainerStyle={[styles.list, adminPage]}>
      <View style={styles.header}>
        <View style={styles.segments}>
          <Segment label="طلبات شغالة" selected={view === "active"} onPress={() => setView("active")} />
          <Segment label="خلصت" selected={view === "done"} onPress={() => setView("done")} />
        </View>
        <View style={styles.links}>
          <AdminLink icon="bicycle" label="المندوبين" onPress={() => router.push("/admin/drivers")} />
          <AdminLink icon="location" label="إعدادات التوصيل" onPress={() => router.push("/admin/delivery")} />
          <AdminLink icon="card" label="طرق الدفع" onPress={() => router.push("/admin/payments")} />
          <AdminLink icon="storefront" label="المحلات" onPress={() => router.push("/admin/shops")} />
          <AdminLink icon="home" label="الصفحة الرئيسية" onPress={() => router.push("/admin/home")} />
        </View>
      </View>
      {orders === undefined ? (
        <ActivityIndicator color={colors.primary} />
      ) : orders.length === 0 ? (
        <AppText tone="muted">مفيش طلبات هنا</AppText>
      ) : (
        <AdminGrid>
          {orders.map((order) => (
            <Pressable
              key={order._id}
              accessibilityRole="link"
              onPress={() => router.push({ pathname: "/admin/order/[id]", params: { id: order._id } })}
              style={styles.card}>
              <View style={styles.row}>
                <AppText variant="subtitle">
                  {orderCode(order._id)} · {shopNames(order.shops)}
                </AppText>
                <StatusPill status={order.status} />
              </View>
              <PrepaidPill order={order} />
              <AppText variant="caption" tone="muted">
                {order.customerName} · {timeFormat(order._creationTime)}
              </AppText>
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {order.address.street}
              </AppText>
              <AppText variant="subtitle" tone="primary">
                {formatPrice(order.total)}
              </AppText>
            </Pressable>
          ))}
        </AdminGrid>
      )}
    </ScrollView>
  );
}

function AdminLink({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={styles.link}>
      <Ionicons name={icon} size={16} color={colors.primaryInk} />
      <AppText variant="caption" tone="primaryInk">
        {label}
      </AppText>
    </Pressable>
  );
}

function Segment({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.segment, selected && styles.segmentOn]}>
      <AppText variant="caption" tone={selected ? "onPrimary" : "ink"}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { padding: space.lg, gap: space.md },
  header: { gap: space.sm },
  links: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  segments: { flexDirection: "row", gap: space.sm },
  segment: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  segmentOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  link: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.xs },
  card: {
    flexGrow: 1,
    gap: space.xs,
    padding: space.lg,
    ...card,
  },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.sm },
});
