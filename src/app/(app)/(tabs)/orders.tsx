import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { shopNames, type Order } from "@/convex/lib/orders";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { isActive, needsTransfer, orderProgress, ProgressBar, orderLook, ShopPhoto, type ActiveStatus } from "@/components/order-status";
import { Pill } from "@/components/pill";
import { SignedOut } from "@/components/signed-out";
import { StarRating } from "@/components/star-rating";
import { expectedArrival } from "@/convex/lib/orderStatus";
import { arrivalLabel } from "@/lib/eta";
import { useOrderAgain } from "@/lib/order-again";
import { useNow } from "@/lib/use-now";
import { card, colors, fonts, formatPrice, radius, space } from "@/theme";
import { cairoFormat } from "@/lib/cairo-time";

const dateFormat = cairoFormat({
  day: "numeric",
  month: "long",
});

type Segment = "current" | "past";

function openOrder(order: Order) {
  router.push({ pathname: "/order/[id]", params: { id: order._id } });
}

function itemsSummary(order: Order) {
  return order.items.map((i) => `${i.quantity}× ${i.name}`).join("، ");
}

export default function Orders() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const orders = useQuery(api.orders.mine, isAuthenticated ? {} : "skip");
  const [segment, setSegment] = useState<Segment | null>(null);
  const { orderAgain, pendingId } = useOrderAgain();

  if (!isLoading && !isAuthenticated) {
    return (
      <SignedOut icon="receipt" title="طلباتك هتظهر هنا" message="سجل الدخول عشان تتابع طلباتك وتطلب تاني بضغطة." />
    );
  }
  if (orders === undefined) return <ActivityIndicator style={styles.loading} color={colors.primary} />;

  const current = orders.filter((o) => isActive(o.status));
  const past = orders.filter((o) => !isActive(o.status));
  const shown = segment ?? (current.length > 0 ? "current" : "past");

  return (
    <FlatList
      data={shown === "current" ? current : past}
      keyExtractor={(o) => o._id}
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        <View style={styles.segments} accessibilityRole="tablist">
          {(
            [
              ["current", current.length > 0 ? `الحالية (${current.length})` : "الحالية"],
              ["past", "السابقة"],
            ] as const
          ).map(([key, label]) => {
            const selected = shown === key;
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                aria-selected={selected}
                onPress={() => setSegment(key)}
                style={[styles.segment, selected && styles.segmentOn]}>
                <AppText variant="caption" tone={selected ? "ink" : "muted"} style={styles.segmentLabel}>
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <Ionicons name={shown === "current" ? "bicycle" : "receipt"} size={48} color={colors.muted} />
          <AppText tone="muted">{shown === "current" ? "مفيش طلبات شغالة دلوقتي" : "مفيش طلبات سابقة لسه"}</AppText>
          <Button kind="secondary" label="اطلب دلوقتي" onPress={() => router.navigate("/")} />
        </View>
      }
      renderItem={({ item }) =>
        isActive(item.status) ? (
          <ActiveCard order={item} status={item.status} />
        ) : (
          <PastCard order={item} pendingId={pendingId} onOrderAgain={orderAgain} />
        )
      }
    />
  );
}

function ActiveCard({ order, status }: { order: Order; status: ActiveStatus }) {
  const now = useNow();
  const arrival = expectedArrival(order);
  const look = orderLook(order);
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => openOrder(order)}
      style={({ pressed }) => [styles.card, styles.activeCard, pressed && styles.pressed]}>
      <View style={styles.row}>
        <ShopPhoto shopId={order.shops[0].shopId} size={44} />
        <View style={styles.grow}>
          <AppText variant="subtitle" numberOfLines={1}>
            {shopNames(order.shops)}
          </AppText>
          <AppText variant="caption" style={{ color: look.color }}>
            {arrival === null ? look.short : `${look.short} · ${arrivalLabel(arrival, now)}`}
          </AppText>
        </View>
        <AppText variant="subtitle">{formatPrice(order.total)}</AppText>
      </View>
      <ProgressBar value={orderProgress(status)} />
      <Button label={needsTransfer(order) ? "كمل التحويل" : "تتبع الطلب"} size="compact" onPress={() => openOrder(order)} />
    </Pressable>
  );
}

type OrderAgain = ReturnType<typeof useOrderAgain>;

function PastCard({
  order,
  pendingId,
  onOrderAgain,
}: {
  order: Order;
  pendingId: OrderAgain["pendingId"];
  onOrderAgain: OrderAgain["orderAgain"];
}) {
  const ended = order.status === "cancelled" || order.status === "returned";
  const only = order.status === "delivered" && order.shops.length === 1 ? order.shops[0] : undefined;
  const unrated = order.shops.some((s) => s.rating === undefined);
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => openOrder(order)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.row}>
        <ShopPhoto shopId={order.shops[0].shopId} size={44} faded={ended} />
        <View style={styles.grow}>
          <AppText variant="subtitle" tone={ended ? "muted" : "ink"} numberOfLines={1}>
            {shopNames(order.shops)}
          </AppText>
          <View style={styles.metaRow}>
            <AppText variant="caption" tone="muted" numberOfLines={1} style={styles.shrink}>
              {itemsSummary(order)}
            </AppText>
            <AppText variant="caption" tone="muted" numberOfLines={1} style={styles.noShrink}>
              · {dateFormat(order._creationTime)}
            </AppText>
          </View>
        </View>
        {ended ? (
          <Pill label={orderLook(order).short} tone="muted" />
        ) : (
          <AppText variant="subtitle">{formatPrice(order.total)}</AppText>
        )}
      </View>
      <View style={styles.row}>
        <Button
          kind="secondary"
          label="اطلب تاني"
          loading={pendingId === order._id}
          disabled={pendingId !== null}
          size="compact"
          style={styles.grow}
          onPress={() => void onOrderAgain(order._id)}
        />
        <View style={[styles.grow, styles.rating]}>
          {only?.rating !== undefined ? (
            <StarRating orderId={order._id} shopId={only.shopId} rating={only.rating} size={18} />
          ) : null}
        </View>
      </View>
      {order.status === "delivered" && (only ? only.rating === undefined : unrated) ? (
        <View style={styles.rateRow}>
          <AppText variant="caption" tone={only ? "muted" : "primaryInk"}>
            {only ? "قيّم الطلب" : "قيّم كل محل من صفحة الطلب"}
          </AppText>
          {only ? <StarRating orderId={order._id} shopId={only.shopId} size={28} /> : null}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space.xxl },
  list: { padding: space.lg, gap: space.md, flexGrow: 1 },
  segments: {
    flexDirection: "row",
    padding: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  segment: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: radius.pill },
  segmentOn: { backgroundColor: colors.surface, boxShadow: "0 2px 6px rgba(60, 30, 10, 0.08)" },
  segmentLabel: { fontFamily: fonts.bold },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.sm, padding: space.xl },
  card: { gap: space.md, padding: space.lg, ...card },
  activeCard: { borderColor: colors.primary, borderWidth: 1.5 },
  pressed: { opacity: 0.85 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  grow: { flex: 1 },
  rating: { alignItems: "center" },
  rateRow: { alignItems: "center", paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  metaRow: { flexDirection: "row", gap: space.xs },
  shrink: { flexShrink: 1 },
  noShrink: { flexShrink: 0 },
});
