import { useMutation, useQuery } from "convex/react";
import { Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { extraShopsCharge } from "@/convex/lib/delivery";
import { itemsByShop, shopNames, type Order } from "@/convex/lib/orders";
import { methodNames, PAYMENT_METHODS, refundDue, type PaymentMethod } from "@/convex/lib/payment";
import { expectedArrival, nextStatuses, statusLabels, type OrderStatus } from "@/convex/lib/orderStatus";
import { ADMIN_MAX_WIDTH, adminPage } from "@/components/admin-grid";
import { AdminPayment } from "@/components/admin-payment";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { DriverPicker, useDriverChoice } from "@/components/driver-picker";
import { DishNote } from "@/components/dish-note";
import { KeyboardFrame } from "@/components/keyboard-frame";
import { OptionRow } from "@/components/option-row";
import { OrderTimeline, StatusPill } from "@/components/order-status";
import { PriceSummary } from "@/components/price-summary";
import { FadeInView, Placeholder, Skeleton, SkeletonLine, SkeletonCard, SkeletonPair, SkeletonRow, useWaited } from "@/components/skeleton";
import { Unavailable } from "@/components/unavailable";
import { confirm } from "@/lib/confirm";
import { errorMessage } from "@/lib/errors";
import { cairoFormat } from "@/lib/cairo-time";
import { arrivalLabel } from "@/lib/eta";
import { mapLink, sendToDriver } from "@/lib/links";
import { useNow } from "@/lib/use-now";
import { orderCode } from "@/lib/order-code";
import { methodIcons } from "@/lib/payment";
import { card, colors, formatPrice, radius, space } from "@/theme";

const timeFormat = cairoFormat({ hour: "numeric", minute: "2-digit" });

const actionLabels: Record<OrderStatus, string> = {
  created: "",
  confirmed: "تأكيد الطلب",
  with_driver: "تسليم للمندوب",
  delivered: "تم التسليم",
  returned: "مرتجع",
  cancelled: "إلغاء الطلب",
};

function moneyForDriver({ payment, total }: Order) {
  if (payment.timing === "prepaid") return "مدفوع، متاخدش فلوس من العميل";
  return payment.method === "cash"
    ? `المطلوب كاش: ${formatPrice(total)}`
    : `العميل هيحوّل ${formatPrice(total)} على ${methodNames[payment.method]} لما توصل. اتأكد إنها وصلت قبل ما تسلم`;
}

function addressMessage(order: Order) {
  const { street, location } = order.address;
  return [
    `طلب ${orderCode(order._id)} من ${shopNames(order.shops)}`,
    `${order.customerName} · ${order.customerPhone}`,
    `📍 ${street}`,
    location ? mapLink(location) : "",
    moneyForDriver(order),
  ]
    .filter(Boolean)
    .join("\n");
}

export default function AdminOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const order = useQuery(api.admin.order, { orderId: id });
  const driverChoice = useDriverChoice();
  const paysAtDoorNow = order?.status === "with_driver" && order.payment.timing === "door";
  const payments = useQuery(api.payments.get, paysAtDoorNow ? {} : "skip");
  const setStatus = useMutation(api.admin.setStatus);
  const removeShop = useMutation(api.admin.removeShop);
  const [removingId, setRemovingId] = useState<Id<"shops"> | null>(null);
  const [paidBy, setPaidBy] = useState<PaymentMethod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<OrderStatus | null>(null);
  const wide = useWindowDimensions().width >= 900;
  const now = useNow();
  const waited = useWaited(order === undefined);

  if (order === undefined) return <OrderSkeleton orderId={id} wide={wide} />;
  if (order === null) return <Unavailable message="الطلب ده مش موجود" />;

  const next = nextStatuses[order.status];
  const arrival = expectedArrival(order);
  const { location } = order.address;
  const prepaid = order.payment.timing === "prepaid";
  const awaitingMoney = order.payment.timing === "prepaid" && order.payment.transfer.state !== "received";
  const forward = next.filter((s) => s !== "cancelled" && s !== "returned" && !(prepaid && s === "confirmed"));
  const destructive = next.filter((s) => s === "cancelled" || s === "returned");

  const chosenMethod = prepaid ? null : order.payment.method;
  const doorMethods = PAYMENT_METHODS.filter(
    (method) => method === "cash" || method === chosenMethod || payments?.[method].on,
  );
  const asksHowPaid = paysAtDoorNow && chosenMethod !== null && doorMethods.length > 1;
  const selectedPaidBy = paidBy ?? chosenMethod;

  async function move(status: OrderStatus) {
    if (!order) return;
    if (status === "cancelled" || status === "returned") {
      const due = refundDue({ ...order, status });
      const sure = await confirm({
        title: `${statusLabels[status]}؟`,
        message: [
          `الطلب ${orderCode(order._id)} من ${shopNames(order.shops)}.`,
          due > 0
            ? `العميل دافع، وهتلاقي هنا ${formatPrice(due)} لازم ترجعهم.`
            : "",
        ]
          .filter(Boolean)
          .join(" "),
        confirmLabel: actionLabels[status],
      });
      if (!sure) return;
    }
    setError(null);
    setBusy(status);
    try {
      await setStatus({
        orderId: order._id,
        status,
        driverId: status === "with_driver" ? driverChoice.selected?._id : undefined,
        paidBy: status === "delivered" ? (selectedPaidBy ?? undefined) : undefined,
      });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function onRemoveShop(shop: Order["shops"][number]) {
    if (!order) return;
    const sure = await confirm({
      title: `تشيل ${shop.name} من الطلب؟`,
      message: "أصنافه هتتشال، والإجمالي ورسوم المحلات هيتحسبوا من جديد، والعميل هيوصله إشعار.",
      confirmLabel: "شيل المحل",
    });
    if (!sure) return;
    setError(null);
    setRemovingId(shop.shopId);
    try {
      await removeShop({ orderId: order._id, shopId: shop.shopId });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setRemovingId(null);
    }
  }

  const canRemoveShop = (order.status === "created" || order.status === "confirmed") && order.shops.length > 1;

  const driverPicker = next.includes("with_driver") ? (
    <View style={styles.card}>
      <AppText variant="subtitle">اختار المندوب</AppText>
      <DriverPicker choice={driverChoice} />
    </View>
  ) : null;

  const paidByPicker = asksHowPaid ? (
    <View style={styles.card} accessibilityRole="radiogroup">
      <AppText variant="subtitle">اتدفع إزاي؟</AppText>
      {doorMethods.map((method) => (
        <OptionRow
          key={method}
          title={method === "cash" ? methodNames.cash : `وصل على ${methodNames[method]}`}
          note={method === chosenMethod ? "اختيار العميل" : undefined}
          icon={methodIcons[method]}
          selected={method === selectedPaidBy}
          onPress={() => setPaidBy(method)}
        />
      ))}
    </View>
  ) : null;

  const openUrl = (url: string, failure: string) => Linking.openURL(url).catch(() => setError(failure));

  return (
    <FadeInView when={waited}>
      <SafeAreaView style={styles.screen} edges={["bottom"]}>
        <Stack.Screen options={{ title: orderCode(order._id) }} />
        <KeyboardFrame>
          <ScrollView contentContainerStyle={[styles.content, adminPage]} keyboardShouldPersistTaps="handled">
            <View style={wide ? styles.columns : styles.stack}>
              <View style={wide ? styles.column : styles.stack}>
                {wide ? null : driverPicker}
                {wide ? null : paidByPicker}
                {wide ? null : <AdminPayment order={order} />}
                <View style={styles.card}>
                  <View style={styles.row}>
                    <AppText variant="title" style={styles.flex}>
                      {shopNames(order.shops)}
                    </AppText>
                    <StatusPill status={order.status} />
                  </View>
                  {arrival === null ? null : (
                    <AppText variant="caption" tone="muted">
                      وعدنا العميل: {arrivalLabel(arrival, now)}
                    </AppText>
                  )}
                  <View style={styles.row}>
                    <AppText variant="subtitle" style={styles.flex}>
                      {order.customerName}
                    </AppText>
                    <Button
                      kind="secondary"
                      label="اتصل"
                      onPress={() =>
                        void openUrl(`tel:${order.customerPhone}`, `الجهاز ده مش بيدعم الاتصال، رقم العميل ${order.customerPhone}`)
                      }
                    />
                  </View>
                  <AppText variant="subtitle">{order.address.street}</AppText>
                  {awaitingMoney ? null : (
                    <Button
                      kind="secondary"
                      label={order.driver ? `ابعت العنوان لـ${order.driver.name}` : "ابعت العنوان للمندوب"}
                      onPress={() =>
                        void sendToDriver(order.driver?.phone, addressMessage(order)).catch(() => setError("مقدرناش نفتح واتساب"))
                      }
                    />
                  )}
                  {location ? (
                    <Button
                      kind="secondary"
                      label="افتح الموقع على الخريطة"
                      onPress={() => void openUrl(mapLink(location), "مقدرناش نفتح الخريطة")}
                    />
                  ) : null}
                  {order.driver ? (
                    <Pressable
                      accessibilityRole="link"
                      onPress={() => void openUrl(`tel:${order.driver?.phone}`, `رقم المندوب ${order.driver?.phone}`)}
                      style={styles.link}>
                      <AppText variant="caption" tone="primaryInk">
                        {order.driver.name} · {order.driver.phone}
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>

                {order.note ? (
                  <View style={styles.note}>
                    <AppText variant="subtitle" tone="warningInk">
                      ملاحظة العميل
                    </AppText>
                    <AppText tone="warningInk">{order.note}</AppText>
                  </View>
                ) : null}

                {itemsByShop(order).map(({ shop, items }) => (
                  <View key={shop.shopId} style={styles.card}>
                    <View style={styles.row}>
                      <AppText variant="subtitle" style={styles.flex}>
                        {shop.name}
                      </AppText>
                      {canRemoveShop ? (
                        <Button
                          kind="danger"
                          size="compact"
                          label="شيل المحل ده"
                          busy={removingId === shop.shopId && "بنشيله"}
                          disabled={removingId !== null || busy !== null}
                          onPress={() => void onRemoveShop(shop)}
                        />
                      ) : null}
                    </View>
                    {items.map((item, index) => (
                      <View key={`${item.productId}-${index}`} style={styles.row}>
                        <View style={styles.flex}>
                          <AppText>
                            {item.quantity}× {item.name}
                          </AppText>
                          {item.optionsLabel ? (
                            <AppText variant="caption" tone="muted">
                              {item.optionsLabel}
                            </AppText>
                          ) : null}
                          <DishNote note={item.note} />
                        </View>
                        <AppText>{formatPrice(item.unitPrice * item.quantity)}</AppText>
                      </View>
                    ))}
                  </View>
                ))}
                {order.removedShops.map((shop) => (
                  <AppText key={shop.shopId} variant="caption" tone="muted">
                    <AppText variant="caption" tone="muted" style={styles.struck}>
                      {shop.name}
                    </AppText>
                    {` · اتشال ${timeFormat(shop.at)}`}
                  </AppText>
                ))}
                <PriceSummary
                  subtotal={order.subtotal}
                  deliveryFee={order.deliveryFee}
                  extraShops={{ count: order.shops.length - 1, fee: extraShopsCharge(order.extraShopFee, order.shops.length) }}
                />
              </View>
              <View style={wide ? styles.column : styles.stack}>
                {wide ? driverPicker : null}
                {wide ? paidByPicker : null}
                {wide ? <AdminPayment order={order} /> : null}

                <View style={styles.card}>
                  <OrderTimeline order={order} />
                </View>

                {destructive.map((status) => (
                  <Button
                    key={status}
                    kind="danger"
                    label={actionLabels[status]}
                    busy={busy === status && "بنحدّث الطلب"}
                    disabled={busy !== null}
                    onPress={() => void move(status)}
                  />
                ))}
              </View>
            </View>
          </ScrollView>
          {forward.length > 0 || error ? (
            <View style={styles.footer}>
              <View style={[styles.footerInner, adminPage, { maxWidth: ADMIN_MAX_WIDTH - space.lg * 2 }]}>
                {error ? <AppText tone="danger">{error}</AppText> : null}
                {forward.includes("with_driver") && driverChoice.selected === undefined ? (
                  <AppText variant="caption" tone="mutedInk" style={wide ? styles.footerHint : undefined}>
                    اختار مندوب الأول
                  </AppText>
                ) : null}
                {forward.map((status) => (
                  <Button
                    key={status}
                    style={wide ? styles.footerButton : undefined}
                    label={status === "delivered" && asksHowPaid ? "استلمت الفلوس وسلّمت الطلب" : actionLabels[status]}
                    busy={busy === status && "بنحدّث الطلب"}
                    disabled={busy !== null || (status === "with_driver" && driverChoice.selected === undefined)}
                    onPress={() => void move(status)}
                  />
                ))}
              </View>
            </View>
          ) : null}
        </KeyboardFrame>
      </SafeAreaView>
    </FadeInView>
  );
}

function OrderSkeleton({ orderId, wide }: { orderId: string; wide: boolean }) {
  const payment = (
    <SkeletonCard>
      <SkeletonRow mark={22} />
    </SkeletonCard>
  );
  return (
    <Placeholder style={[styles.content, adminPage]}>
      <Stack.Screen options={{ title: orderCode(orderId) }} />
      <View style={wide ? styles.columns : styles.stack}>
        <View style={wide ? styles.column : styles.stack}>
          {wide ? null : payment}
          <SkeletonCard>
            <SkeletonPair end={84} endHeight={24} />
            <SkeletonPair end={80} endHeight={50} />
            <SkeletonLine variant="subtitle" width="75%" />
            <Skeleton height={50} radius={radius.md} />
          </SkeletonCard>
          <SkeletonCard>
            <SkeletonLine variant="subtitle" width="40%" />
            <SkeletonPair />
            <SkeletonPair />
          </SkeletonCard>
          <SkeletonCard>
            <SkeletonPair />
            <SkeletonPair />
            <SkeletonPair />
          </SkeletonCard>
        </View>
        <View style={wide ? styles.column : styles.stack}>
          {wide ? payment : null}
          <SkeletonCard>
            {[0, 1, 2, 3].map((i) => (
              <SkeletonRow key={i} mark={16} markRadius={8} />
            ))}
          </SkeletonCard>
        </View>
      </View>
    </Placeholder>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: space.lg, paddingBottom: space.xxl },
  stack: { gap: space.md },
  columns: { flexDirection: "row", gap: space.lg, alignItems: "flex-start" },
  column: { flex: 1, gap: space.md },
  card: {
    gap: space.sm,
    padding: space.lg,
    ...card,
  },
  note: { gap: space.xs, padding: space.lg, borderRadius: radius.md, backgroundColor: colors.warningSoft },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space.sm },
  flex: { flex: 1 },
  struck: { textDecorationLine: "line-through" },
  link: { minHeight: 44, justifyContent: "center" },
  footerInner: { gap: space.sm },
  footerButton: { alignSelf: "flex-end", width: 360 },
  footerHint: { alignSelf: "flex-end", width: 360 },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
});
