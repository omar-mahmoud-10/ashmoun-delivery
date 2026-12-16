import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { OrderStatus } from "@/convex/lib/orderStatus";
import { shopNames } from "@/convex/lib/orders";
import type { SpecialOrderSummary } from "@/convex/lib/specialOrderThread";
import { priceTotal } from "@/convex/lib/specialOrders";
import { AdminGrid, adminPage } from "@/components/admin-grid";
import { PrepaidPill } from "@/components/admin-payment";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { FormScreen } from "@/components/form-screen";
import { StatusPill } from "@/components/order-status";
import { FadeInView, Placeholder, SkeletonLine, SkeletonCard, SkeletonPair, useWaited } from "@/components/skeleton";
import { StaffStatusPill } from "@/components/special/special-status";
import { cairoFormat } from "@/lib/cairo-time";
import { orderCode } from "@/lib/order-code";
import { useNow } from "@/lib/use-now";
import { card, colors, formatPrice, radius, space, type IconName } from "@/theme";

const timeFormat = cairoFormat({
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

const listViews = ["active", "special", "done"] as const;
type ListView = (typeof listViews)[number];
type NormalOrder = FunctionReturnType<typeof api.admin.orders>[number];
type Card = { kind: "order"; order: NormalOrder } | { kind: "special"; order: SpecialOrderSummary };
type Lists = Record<"running" | "finished", SpecialOrderSummary[] | undefined> & { orders: NormalOrder[] | undefined };

function cardsFor(view: ListView, { orders, running, finished }: Lists): Card[] | undefined {
  if (view === "special") return running?.map((order) => ({ kind: "special", order }));
  if (view === "active") return orders?.map((order) => ({ kind: "order", order }));
  if (orders === undefined || finished === undefined) return undefined;
  return [
    ...orders.map((order) => ({ kind: "order" as const, order })),
    ...finished.map((order) => ({ kind: "special" as const, order })),
  ].sort((a, b) => b.order._creationTime - a.order._creationTime);
}

function withNewCount(label: string, orders: { status: OrderStatus }[] | undefined) {
  const count = orders?.filter(({ status }) => status === "created").length;
  return count ? `${label} (${count} جديد)` : label;
}

export default function AdminOrders() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const view = listViews.find((name) => name === tab) ?? "active";
  const setView = (next: ListView) => router.setParams({ tab: next });
  const active = useQuery(api.admin.orders, { view: "active" });
  const done = useQuery(api.admin.orders, view === "done" ? { view: "done" } : "skip");
  const running = useQuery(api.adminSpecialOrders.list, { view: "active" });
  const finished = useQuery(api.adminSpecialOrders.list, view === "done" ? { view: "done" } : "skip");
  const cards = cardsFor(view, { orders: view === "done" ? done : active, running, finished });
  const waited = useWaited(cards === undefined);

  return (
    <FormScreen contentStyle={[styles.list, adminPage]}>
      <View style={styles.header}>
        <View style={styles.segments}>
          <Segment label={withNewCount("شغالة", active)} selected={view === "active"} onPress={() => setView("active")} />
          <Segment
            label={withNewCount(running?.length ? `خاصة ${running.length}` : "خاصة", running)}
            selected={view === "special"}
            onPress={() => setView("special")}
          />
          <Segment label="خلصت" selected={view === "done"} onPress={() => setView("done")} />
        </View>
        <View style={styles.links}>
          <AdminLink icon="bicycle" label="المندوبين" onPress={() => router.push("/admin/drivers")} />
          <AdminLink icon="location" label="إعدادات التوصيل" onPress={() => router.push("/admin/delivery")} />
          <AdminLink icon="time" label="مواعيد الطلبات الخاصة" onPress={() => router.push("/admin/special-hours")} />
          <AdminLink icon="card" label="طرق الدفع" onPress={() => router.push("/admin/payments")} />
          <AdminLink icon="storefront" label="المحلات" onPress={() => router.push("/admin/shops")} />
          <AdminLink icon="home" label="الصفحة الرئيسية" onPress={() => router.push("/admin/home")} />
        </View>
      </View>
      {cards === undefined ? (
        <Placeholder>
          <AdminGrid>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <SkeletonCard key={i} style={styles.card}>
                <SkeletonPair end={84} endHeight={24} />
                <SkeletonLine variant="caption" width="55%" />
                <SkeletonLine variant="caption" width="80%" />
                <SkeletonLine variant="subtitle" width={72} />
              </SkeletonCard>
            ))}
          </AdminGrid>
        </Placeholder>
      ) : (
        <FadeInView when={waited} style={styles.cards}>
          {cards.length === 0 ? (
            <AppText tone="muted">مفيش طلبات هنا</AppText>
          ) : (
            <AdminGrid>
              {cards.map((item) =>
                item.kind === "order" ? (
                  <OrderCard key={item.order._id} order={item.order} />
                ) : (
                  <SpecialCard key={item.order._id} order={item.order} />
                ),
              )}
            </AdminGrid>
          )}
        </FadeInView>
      )}
    </FormScreen>
  );
}

function OrderCard({ order }: { order: NormalOrder }) {
  return (
    <Pressable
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
  );
}

function SpecialCard({ order }: { order: SpecialOrderSummary }) {
  const now = useNow();
  const params = { id: order._id };
  const open = () => router.push({ pathname: "/admin/special/[id]", params });
  return (
    <Pressable accessibilityRole="link" onPress={open} style={styles.card}>
      <View style={styles.row}>
        <AppText variant="subtitle" numberOfLines={1} style={styles.flex}>
          {order.customerName}
        </AppText>
        <StaffStatusPill order={order} now={now} />
      </View>
      <AppText numberOfLines={2}>{order.snippet}</AppText>
      <AppText variant="caption" tone="muted" numberOfLines={1}>
        طلب خاص {orderCode(order._id)} · {order.address.street}
      </AppText>
      {order.driver ? (
        <AppText variant="caption" tone="muted">
          المندوب {order.driver.name}
        </AppText>
      ) : null}
      {order.price ? (
        <AppText variant="subtitle" tone="primary">
          {formatPrice(priceTotal(order.price))}
        </AppText>
      ) : null}
      {order.status === "created" ? (
        <View style={styles.actions}>
          <Button
            size="compact"
            label="اقبل واختار مندوب"
            onPress={() => router.push({ pathname: "/admin/special/[id]/accept", params })}
          />
          <Button kind="secondary" size="compact" label="اسأل العميل" onPress={open} />
        </View>
      ) : null}
      {order.status === "confirmed" ? (
        <View style={styles.actions}>
          <Button size="compact" label="حط السعر" onPress={() => router.push({ pathname: "/admin/special/[id]/price", params })} />
        </View>
      ) : null}
    </Pressable>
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
  cards: { width: "100%" },
  header: { gap: space.sm },
  links: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  segments: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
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
  flex: { flex: 1 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: "auto", paddingTop: space.xs },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.sm },
});
