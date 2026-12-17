import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { router, useNavigation } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { shopNames, type Order } from "@/convex/lib/orders";
import type { SpecialOrderSummary } from "@/convex/lib/specialOrderThread";
import { priceTotal, specialOrderArrival } from "@/convex/lib/specialOrders";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { isActive, needsTransfer, orderProgress, ProgressBar, orderLook, ShopPhoto, type ActiveStatus } from "@/components/order-status";
import { Pill } from "@/components/pill";
import { SignedOut } from "@/components/signed-out";
import { FadeInView, Placeholder, Skeleton, SkeletonCard, SkeletonRow, useWaited } from "@/components/skeleton";
import { specialLook } from "@/components/special/special-status";
import { StarRating } from "@/components/star-rating";
import { expectedArrival } from "@/convex/lib/orderStatus";
import { arrivalLabel, isLate } from "@/lib/eta";
import { useOrderAgain } from "@/lib/order-again";
import { useNow } from "@/lib/use-now";
import { card, colors, fonts, formatPrice, radius, space } from "@/theme";
import { cairoFormat } from "@/lib/cairo-time";

const dateFormat = cairoFormat({
  day: "numeric",
  month: "long",
});

type Segment = "current" | "past";

type Entry = { kind: "order"; order: Order } | { kind: "special"; order: SpecialOrderSummary };

function openOrder(order: Order) {
  router.push({ pathname: "/order/[id]", params: { id: order._id } });
}

function openSpecial(order: SpecialOrderSummary) {
  router.push({ pathname: "/special/[id]", params: { id: order._id } });
}

function itemsSummary(order: Order) {
  return order.items.map((i) => `${i.quantity}× ${i.name}`).join("، ");
}

export default function Orders() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const orders = useQuery(api.orders.mine, isAuthenticated ? {} : "skip");
  const specialOrders = useQuery(api.specialOrders.mine, isAuthenticated ? {} : "skip");
  const [segment, setSegment] = useState<Segment | null>(null);
  const { orderAgain, pendingId } = useOrderAgain();
  const waited = useWaited(orders === undefined || specialOrders === undefined);
  const navigation = useNavigation();

  useEffect(
    () =>
      navigation.addListener("blur", () => {
        const tabs = navigation.getState();
        if (tabs && tabs.routes[tabs.index]?.name !== "orders") setSegment(null);
      }),
    [navigation],
  );

  if (!isLoading && !isAuthenticated) {
    return (
      <SignedOut icon="receipt" title="طلباتك هتظهر هنا" message="سجل الدخول عشان تتابع طلباتك وتطلب تاني بضغطة." />
    );
  }
  if (orders === undefined || specialOrders === undefined) return <OrdersSkeleton />;

  const entries: Entry[] = [
    ...orders.map((order) => ({ kind: "order" as const, order })),
    ...specialOrders.map((order) => ({ kind: "special" as const, order })),
  ].sort((a, b) => b.order._creationTime - a.order._creationTime);
  const current = entries.filter(({ order }) => isActive(order.status));
  const past = entries.filter(({ order }) => !isActive(order.status));
  const shown = segment ?? (current.length > 0 ? "current" : "past");

  return (
    <FadeInView when={waited}>
      <FlatList
        data={shown === "current" ? current : past}
        keyExtractor={({ order }) => order._id}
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
        renderItem={({ item }) => {
          if (item.kind === "special") return <SpecialCard order={item.order} />;
          const { order } = item;
          return isActive(order.status) ? (
            <ActiveCard order={order} status={order.status} />
          ) : (
            <PastCard order={order} pendingId={pendingId} onOrderAgain={orderAgain} />
          );
        }}
      />
    </FadeInView>
  );
}

function OrdersSkeleton() {
  return (
    <Placeholder style={styles.list}>
      <Skeleton height={48} radius={radius.pill} />
      {[0, 1, 2].map((i) => (
        <SkeletonCard key={i}>
          <SkeletonRow />
          <Skeleton height={44} />
        </SkeletonCard>
      ))}
    </Placeholder>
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
          <AppText variant="caption" style={[{ color: look.color }, arrival !== null && isLate(arrival, now) && styles.late]}>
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

function SpecialCard({ order }: { order: SpecialOrderSummary }) {
  const now = useNow();
  const rate = useMutation(api.specialOrders.rate);
  const { status, price, rating } = order;
  const look = specialLook[status];
  const active = isActive(status);
  const ended = status === "cancelled" || status === "returned";
  const arrival = specialOrderArrival(order);
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => openSpecial(order)}
      style={({ pressed }) => [styles.card, active && styles.activeCard, pressed && styles.pressed]}>
      <View style={styles.row}>
        <View style={[styles.specialIcon, ended && styles.faded]}>
          <Ionicons name="chatbubble-ellipses" size={22} color={colors.primary} />
        </View>
        <View style={styles.grow}>
          <AppText variant="subtitle" tone={ended ? "muted" : "ink"} numberOfLines={1}>
            {order.snippet}
          </AppText>
          <AppText variant="caption" tone="muted" style={active && [{ color: look.color }, arrival !== null && isLate(arrival, now) && styles.late]}>
            {active ? (arrival === null ? look.short : `${look.short} · ${arrivalLabel(arrival, now)}`) : `طلب خاص · ${dateFormat(order._creationTime)}`}
          </AppText>
        </View>
        {ended ? (
          <Pill label={look.short} tone="muted" />
        ) : price ? (
          <AppText variant="subtitle">{formatPrice(priceTotal(price))}</AppText>
        ) : (
          <AppText variant="caption" tone="muted">
            السعر بعد الشراء
          </AppText>
        )}
      </View>
      {active ? (
        <>
          <ProgressBar value={orderProgress(status)} />
          <Button label="افتح المحادثة" size="compact" onPress={() => openSpecial(order)} />
        </>
      ) : null}
      {status === "delivered" ? (
        <View style={styles.rateRow}>
          {rating === undefined ? (
            <AppText variant="caption" tone="muted">
              قيّم الطلب
            </AppText>
          ) : null}
          <StarRating rating={rating} onRate={(stars) => rate({ orderId: order._id, stars })} size={rating === undefined ? 28 : 18} />
        </View>
      ) : null}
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
  const rate = useMutation(api.ratings.rate);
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
          busy={pendingId === order._id && "بنجهز السلة"}
          disabled={pendingId !== null}
          size="compact"
          style={styles.grow}
          onPress={() => void onOrderAgain(order._id)}
        />
        <View style={[styles.grow, styles.rating]}>
          {only?.rating !== undefined ? (
            <StarRating rating={only.rating} size={18} />
          ) : null}
        </View>
      </View>
      {order.status === "delivered" && (only ? only.rating === undefined : unrated) ? (
        <View style={styles.rateRow}>
          <AppText variant="caption" tone={only ? "muted" : "primaryInk"}>
            {only ? "قيّم الطلب" : "قيّم كل محل من صفحة الطلب"}
          </AppText>
          {only ? <StarRating onRate={(stars) => rate({ orderId: order._id, shopId: only.shopId, stars })} size={28} /> : null}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
  specialIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft,
  },
  faded: { opacity: 0.5 },
  grow: { flex: 1 },
  late: { fontFamily: fonts.bold },
  rating: { alignItems: "center" },
  rateRow: { alignItems: "center", paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  metaRow: { flexDirection: "row", gap: space.xs },
  shrink: { flexShrink: 1 },
  noShrink: { flexShrink: 0 },
});
