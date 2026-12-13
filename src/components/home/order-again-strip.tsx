import { useConvexAuth, useQuery } from "convex/react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { shopNames, type Order } from "@/convex/lib/orders";
import { AppText } from "@/components/app-text";
import { ShopPhoto } from "@/components/order-status";
import { useOrderAgain } from "@/lib/order-again";
import { useNow } from "@/lib/use-now";
import { card, colors, fonts, formatPrice, radius, space } from "@/theme";

const MAX_CARDS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

function since(at: number, now: number) {
  const days = Math.floor((now - at) / DAY_MS);
  if (days <= 0) return "النهارده";
  if (days === 1) return "امبارح";
  if (days === 2) return "من يومين";
  return days <= 10 ? `من ${days} أيام` : `من ${days} يوم`;
}

function latestPerShops(orders: Order[]) {
  const seen = new Set<string>();
  return orders.filter((o) => {
    const shops = o.shops.map((s) => s.shopId).sort().join();
    if (o.status !== "delivered" || seen.has(shops)) return false;
    seen.add(shops);
    return true;
  });
}

export function OrderAgainStrip() {
  const { isAuthenticated } = useConvexAuth();
  const orders = useQuery(api.orders.mine, isAuthenticated ? {} : "skip");
  const { orderAgain, pendingId } = useOrderAgain();
  const now = useNow();
  const recent = latestPerShops(orders ?? []).slice(0, MAX_CARDS);
  if (recent.length === 0) return null;

  return (
    <View style={styles.section}>
      <AppText variant="title">اطلب تاني</AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards} style={styles.bleed}>
        {recent.map((order) => (
          <Pressable
            key={order._id}
            accessibilityRole="button"
            accessibilityLabel={`اطلب تاني من ${shopNames(order.shops)}`}
            disabled={pendingId !== null}
            onPress={() => void orderAgain(order._id)}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
            <View style={styles.row}>
              <ShopPhoto shopId={order.shops[0].shopId} size={40} />
              <View style={styles.grow}>
                <AppText variant="subtitle" numberOfLines={1}>
                  {shopNames(order.shops)}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {since(order._creationTime, now)}
                </AppText>
              </View>
            </View>
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {order.items.map((i) => `${i.quantity}× ${i.name}`).join("، ")}
            </AppText>
            <View style={styles.row}>
              <AppText variant="subtitle" style={styles.grow}>
                {formatPrice(order.total)}
              </AppText>
              <View style={styles.pill}>
                {pendingId === order._id ? (
                  <ActivityIndicator size="small" color={colors.primaryInk} />
                ) : (
                  <AppText variant="caption" tone="primaryInk" style={styles.pillLabel}>
                    اطلب تاني
                  </AppText>
                )}
              </View>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  bleed: { marginHorizontal: -space.lg },
  cards: { gap: space.md, paddingHorizontal: space.lg },
  card: { width: 220, gap: space.sm, padding: space.md, ...card },
  pressed: { opacity: 0.85 },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  grow: { flex: 1 },
  pill: {
    minWidth: 76,
    minHeight: 28,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  pillLabel: { fontFamily: fonts.bold },
});
