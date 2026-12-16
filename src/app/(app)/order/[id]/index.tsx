import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { Stack, useIsFocused, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useRef, useState, type ComponentRef } from "react";
import { Keyboard, Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/convex/_generated/api";
import { extraShopsCharge } from "@/convex/lib/delivery";
import { itemsByShop, shopNames, type Order } from "@/convex/lib/orders";
import { canCustomerCancel, expectedArrival } from "@/convex/lib/orderStatus";
import {
  arrivals,
  arrivedTotal,
  leftToTransfer,
  methodNames,
  refundDue,
  refundTargets,
  roundMoney,
  type ArrivedMoney,
  type Prepaid,
} from "@/convex/lib/payment";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { DishNote } from "@/components/dish-note";
import { isActive, orderLook, OrderSteps, orderSteps } from "@/components/order-status";
import { KeyboardFrame } from "@/components/keyboard-frame";
import { NotificationAsk } from "@/components/notification-ask";
import { ReceivingAccount } from "@/components/receiving-account";
import { SignedOut } from "@/components/signed-out";
import { FadeInView, Placeholder, Skeleton, SkeletonLine, SkeletonCard, SkeletonRow, useWaited } from "@/components/skeleton";
import { StarRating } from "@/components/star-rating";
import { TransferCard } from "@/components/transfer-card";
import { Unavailable } from "@/components/unavailable";
import { SUPPORT_WHATSAPP } from "@/constants";
import { confirm } from "@/lib/confirm";
import { errorMessage } from "@/lib/errors";
import { arrivalLabel, isLate } from "@/lib/eta";
import { callPhone } from "@/lib/links";
import { useOrderAgain } from "@/lib/order-again";
import { orderCode } from "@/lib/order-code";
import { methodIcons } from "@/lib/payment";
import { showToast } from "@/lib/toast";
import { useNow } from "@/lib/use-now";
import { card, colors, fonts, formatPrice, radius, space } from "@/theme";
import { cairoFormat } from "@/lib/cairo-time";

const timeFormat = cairoFormat({
  hour: "numeric",
  minute: "2-digit",
});

function endedNote(order: Order) {
  const { payment } = order;
  if (payment.timing === "door") return null;
  const { transfer, refunded } = payment;
  if (transfer.state === "sent") return "بنراجع تحويلك";
  if (arrivals(payment).length === 0) return null;
  const due = refundDue(order);
  return due > 0 ? `هنرجعلك ${formatPrice(due)}` : `رجعنالك ${formatPrice(refunded)}`;
}

const SLOW_CONFIRM_MS = 10 * 60_000;

function confirmIsSlow(order: Order, now: number) {
  return order.status === "created" && order.payment.timing === "door" && now - order._creationTime >= SLOW_CONFIRM_MS;
}

function arrivalIsLate(order: Order, now: number) {
  const arrival = expectedArrival(order);
  return arrival !== null && isLate(arrival, now);
}

function heroNote(order: Order, now: number) {
  const names = shopNames(order.shops);
  switch (order.status) {
    case "created":
      return order.payment.timing === "prepaid"
        ? `${formatPrice(leftToTransfer(order.payment, order.total))} · ${methodNames[order.payment.method]}`
        : confirmIsSlow(order, now)
          ? "التأكيد اتأخر عن العادي، وطلبك لسه معانا"
          : "في العادة بياخد دقيقتين";
    case "delivered": {
      const at = order.history.findLast((h) => h.status === "delivered")?.at;
      return at === undefined ? names : `${timeFormat(at)} · ${names}`;
    }
    case "cancelled":
      return endedNote(order) ?? "مفيش أي مبلغ عليك";
    case "confirmed":
    case "with_driver": {
      const arrival = expectedArrival(order);
      if (arrival === null) return names;
      const callDriver = order.status === "with_driver" && order.driver && isLate(arrival, now) ? "، كلم المندوب" : "";
      return `${arrivalLabel(arrival, now)}${callDriver} · ${names}`;
    }
    case "returned":
      return endedNote(order) ?? names;
    default: {
      const _exhaustive: never = order.status;
      return _exhaustive;
    }
  }
}

function helpTitle(order: Order, now: number) {
  const { status, payment } = order;
  if (payment.timing === "prepaid") {
    const { state } = payment.transfer;
    const short = state === "awaiting" && arrivals(payment).length > 0;
    if (state === "sent" || state === "not_found" || short || refundDue(order) > 0) return "مشكلة في التحويل؟";
  }
  if (confirmIsSlow(order, now)) return "التأكيد اتأخر؟";
  return status === "confirmed" || status === "with_driver" ? "محتاج تغير حاجة في الطلب؟" : null;
}

function supportLink(order: Order) {
  return `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(`طلب ${orderCode(order._id)} من ${shopNames(order.shops)}`)}`;
}

function backTo(accounts: ArrivedMoney[]) {
  if (accounts.length === 1) return `على ${accounts[0].sender}`;
  return accounts.map(({ sender, amount }) => `${formatPrice(amount)} على ${sender}`).join("\n");
}

function prepaidLine(order: Order, payment: Prepaid) {
  const { method, refunded } = payment;
  const arrived = arrivals(payment);
  if (arrived.length === 0) return null;
  const icon = methodIcons[method];
  const due = refundDue(order);
  if (due > 0) return { icon, title: `هنرجعلك ${formatPrice(due)}`, note: backTo(refundTargets({ ...order, payment })) };
  const kept = roundMoney(arrivedTotal(payment) - refunded);
  if (kept === 0) return { icon, title: `رجعنالك ${formatPrice(refunded)}`, note: backTo(payment.refunds ?? arrived) };
  return {
    icon,
    title: `دفعت ${formatPrice(kept)}`,
    note: refunded > 0 ? `${methodNames[method]} · رجعنالك ${formatPrice(refunded)}` : methodNames[method],
  };
}

function paymentLine(order: Order) {
  const { payment } = order;
  if (payment.timing === "prepaid") return prepaidLine(order, payment);
  const transfer = payment.method === "cash" ? null : methodNames[payment.method];
  const icon = methodIcons[payment.method];
  switch (order.status) {
    case "created":
    case "confirmed":
      return {
        icon,
        title: `${transfer ?? "كاش"} عند الاستلام`,
        note: transfer ? "بتحوّل لما المندوب يوصل" : "بتدفع للمندوب لما الطلب يوصلك",
      };
    case "with_driver":
      return transfer ? null : { icon, title: `جهّز ${formatPrice(order.total)} كاش`, note: "بتدفع للمندوب لما الطلب يوصلك" };
    case "delivered": {
      const paidBy = payment.paidBy ?? payment.method;
      return { icon: methodIcons[paidBy], title: `دفعت ${formatPrice(order.total)}`, note: methodNames[paidBy] };
    }
    case "cancelled":
    case "returned":
      return null;
    default: {
      const _exhaustive: never = order.status;
      return _exhaustive;
    }
  }
}

function cancelWarning({ payment }: Order) {
  if (payment.timing === "door") return null;
  const arrived = arrivedTotal(payment);
  const money = arrived > 0 ? "الباقي" : "الفلوس";
  const rest =
    payment.transfer.state === "sent"
      ? "لو تحويلك وصل هنرجعهولك."
      : `لو حوّلت ${money} خلاص، دوس «حوّلت ${money}» الأول عشان نعرف نرجعهالك.`;
  return arrived > 0 ? `هنرجعلك ${formatPrice(arrived)} اللي وصلت. ${rest}` : rest;
}

export default function OrderTracking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const order = useQuery(api.orders.get, isAuthenticated ? { orderId: id } : "skip");
  const cancel = useMutation(api.orders.cancel);
  const rate = useMutation(api.ratings.rate);
  const { orderAgain, pendingId } = useOrderAgain();
  const [cancelling, setCancelling] = useState(false);
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const now = useNow();
  const waited = useWaited(order === undefined);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const transferForm = useRef<ComponentRef<typeof View>>(null);
  const viewportHeight = useRef(0);

  // The system scrolls only the focused field into view, which leaves the form's button behind the keyboard.
  function showWholeForm() {
    const content = scroll.current?.getInnerViewRef();
    if (!content || !Keyboard.isVisible()) return;
    transferForm.current?.measureLayout(content, (_x, y, _width, height) => {
      scroll.current?.scrollTo({ y: y + height + space.md - viewportHeight.current });
    });
  }

  if (!isLoading && !isAuthenticated) {
    return <SignedOut icon="receipt" title="سجل الدخول عشان تشوف طلبك" message="الطلب محفوظ في حسابك، سجل بنفس الرقم." />;
  }
  if (order === undefined) return <OrderSkeleton orderId={id} />;
  if (order === null) {
    return (
      <>
        <Stack.Screen options={{ headerStyle: { backgroundColor: colors.background } }} />
        <Unavailable message="الطلب ده مش موجود" />
      </>
    );
  }

  const look = orderLook(order);
  const driver = order.status === "with_driver" ? order.driver : undefined;
  const reordering = pendingId === order._id;
  const payment = paymentLine(order);
  const help = helpTitle(order, now);
  const doorTransfer =
    order.status === "with_driver" && order.payment.timing === "door" && order.payment.method !== "cash"
      ? order.payment.method
      : null;
  const rated = order.shops.every((s) => s.rating !== undefined);

  async function onCancel() {
    if (!order) return;
    const sure = await confirm({
      title: "تلغي الطلب؟",
      message: [`هنلغي طلبك من ${shopNames(order.shops)}.`, cancelWarning(order)].filter(Boolean).join(" "),
      confirmLabel: "إلغاء الطلب",
    });
    if (!sure) return;
    setCancelling(true);
    try {
      await cancel({ orderId: order._id });
      showToast({ message: "اتلغى طلبك", icon: "close-circle" });
    } catch (e) {
      showToast({ message: errorMessage(e), tone: "error" });
    } finally {
      setCancelling(false);
    }
  }

  return (
    <KeyboardFrame>
      <ScrollView
        ref={scroll}
        onLayout={({ nativeEvent: { layout } }) => {
          viewportHeight.current = layout.height;
          showWholeForm();
        }}
        onContentSizeChange={showWholeForm}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.xl }}
        keyboardShouldPersistTaps="handled">
        <Stack.Screen
          options={{
            title: `طلب ${orderCode(order._id)}`,
            headerStyle: { backgroundColor: look.color },
            headerTintColor: colors.onPrimary,
            headerTitleStyle: { ...headerTitle, color: "rgba(255, 255, 255, 0.85)" },
          }}
        />
        {focused ? <StatusBar style="light" /> : null}
        <View style={[styles.hero, { backgroundColor: look.color }]}>
          <FadeInView when={waited} style={styles.heroContent}>
            <View style={styles.heroBadge}>
              <Ionicons name={look.icon} size={44} color={look.color} />
            </View>
            <AppText variant="title" tone="onPrimary" accessibilityRole="header">
              {look.title}
            </AppText>
            <AppText tone="onPrimary" style={[styles.heroNote, arrivalIsLate(order, now) && styles.heroNoteLate]}>
              {heroNote(order, now)}
            </AppText>
          </FadeInView>
        </View>

        <FadeInView when={waited} style={styles.body}>
          {isActive(order.status) ? <OrderSteps status={order.status} steps={orderSteps} /> : null}

          {order.payment.timing === "prepaid" ? (
            <TransferCard order={order} payment={order.payment} switchTo={order.switchableMethods} formRef={transferForm} />
          ) : null}

          {isActive(order.status) ? <NotificationAsk /> : null}

          {order.status === "delivered" ? (
            <>
              <View style={[styles.card, styles.center]}>
                <AppText variant="subtitle">{rated ? "تقييمك للطلب" : "إيه رأيك في الطلب؟"}</AppText>
                {order.shops.map((shop) => (
                  <View key={shop.shopId} style={styles.center}>
                    {order.shops.length > 1 ? (
                      <AppText variant="caption" tone="muted">
                        {shop.name}
                      </AppText>
                    ) : null}
                    <StarRating
                      label={`تقييم ${shop.name}`}
                      rating={shop.rating}
                      onRate={(stars) => rate({ orderId: order._id, shopId: shop.shopId, stars })}
                    />
                  </View>
                ))}
              </View>
              <Button label="اطلب نفس الطلب تاني" busy={reordering && "بنجهز السلة"} onPress={() => void orderAgain(order._id)} />
            </>
          ) : null}

          {order.status === "cancelled" || order.status === "returned" ? (
            <Button
              kind="secondary"
              label={order.shops.length === 1 ? `اطلب من ${order.shops[0].name} تاني` : "اطلب نفس الطلب تاني"}
              busy={reordering && "بنجهز السلة"}
              onPress={() => void orderAgain(order._id)}
            />
          ) : null}

          {driver ? (
            <View style={[styles.card, styles.row]}>
              <View style={styles.avatar}>
                <Ionicons name="person" size={22} color={colors.primary} />
              </View>
              <View style={styles.grow}>
                <AppText variant="subtitle">{driver.name}</AppText>
                <AppText variant="caption" tone="muted">
                  مندوب التوصيل
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`اتصل بالمندوب ${driver.name}`}
                onPress={() => callPhone(driver.phone, "المندوب")}
                style={({ pressed }) => [styles.callButton, pressed && styles.pressed]}>
                <Ionicons name="call" size={20} color={colors.onPrimary} />
              </Pressable>
            </View>
          ) : null}

          {doorTransfer ? (
            <View style={styles.card}>
              <ReceivingAccount
                title={`حوّل ${formatPrice(order.total)} لما المندوب يوصل`}
                method={doorTransfer}
                amount={order.total}
              />
            </View>
          ) : null}

          <View style={styles.card}>
            {order.shops.length > 1 ? (
              <View style={styles.row}>
                <AppText variant="subtitle" style={styles.grow}>
                  طلبك
                </AppText>
                <AppText variant="subtitle" tone="primary">
                  {formatPrice(order.total)}
                </AppText>
              </View>
            ) : null}
            {itemsByShop(order).map(({ shop, items }) => (
              <View key={shop.shopId} style={styles.shopItems}>
                <View style={styles.row}>
                  <AppText variant="subtitle" tone={order.shops.length > 1 ? "muted" : undefined} style={styles.grow}>
                    {shop.name}
                  </AppText>
                  {order.shops.length === 1 ? (
                    <AppText variant="subtitle" tone="primary">
                      {formatPrice(order.total)}
                    </AppText>
                  ) : null}
                </View>
                {items.map((item, index) => (
                  <View key={`${item.productId}-${index}`} style={styles.itemRow}>
                    <View style={styles.qty}>
                      <AppText variant="caption" style={styles.qtyLabel}>
                        {item.quantity}×
                      </AppText>
                    </View>
                    <View style={styles.grow}>
                      <AppText>
                        {item.name}
                        {item.optionsLabel ? (
                          <AppText variant="caption" tone="muted">
                            {` · ${item.optionsLabel}`}
                          </AppText>
                        ) : null}
                      </AppText>
                      <DishNote note={item.note} />
                    </View>
                    <AppText variant="caption" tone="muted">
                      {formatPrice(item.unitPrice * item.quantity)}
                    </AppText>
                  </View>
                ))}
              </View>
            ))}
            {order.removedShops.map((shop) => (
              <View key={shop.shopId} style={styles.row}>
                <Ionicons name="remove-circle" size={18} color={colors.muted} />
                <AppText variant="caption" tone="muted" style={styles.grow}>
                  <AppText variant="caption" tone="muted" style={styles.struck}>
                    {shop.name}
                  </AppText>
                  {" · المحل مقدرش يجهز طلبك، شلناه من الطلب والحساب"}
                </AppText>
              </View>
            ))}
            {order.note ? (
              <AppText variant="caption" tone="muted">
                ملاحظات: {order.note}
              </AppText>
            ) : null}
            <AppText variant="caption" tone="muted">
              {[
                `الأصناف ${formatPrice(order.subtotal)}`,
                `التوصيل ${formatPrice(order.deliveryFee)}`,
                ...(order.shops.length > 1
                  ? [`المحلات الزيادة ${formatPrice(extraShopsCharge(order.extraShopFee, order.shops.length))}`]
                  : []),
              ].join(" · ")}
            </AppText>
          </View>

          <View style={styles.card}>
            {payment ? (
              <View style={styles.row}>
                <Ionicons name={payment.icon} size={20} color={colors.primary} />
                <View style={styles.grow}>
                  <AppText variant="subtitle">{payment.title}</AppText>
                  <AppText variant="caption" tone="muted">
                    {payment.note}
                  </AppText>
                </View>
              </View>
            ) : null}
            <View style={styles.row}>
              <Ionicons name="location" size={20} color={colors.primary} />
              <View style={styles.grow}>
                <AppText variant="subtitle">{order.address.street}</AppText>
              </View>
            </View>
          </View>

          {SUPPORT_WHATSAPP && help ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => void Linking.openURL(supportLink(order))}
              style={({ pressed }) => [styles.card, styles.row, pressed && styles.pressed]}>
              <Ionicons name="logo-whatsapp" size={20} color={colors.primary} />
              <View style={styles.grow}>
                <AppText variant="subtitle">{help}</AppText>
                <AppText variant="caption" tone="muted">
                  كلمنا واتساب وهنساعدك
                </AppText>
              </View>
              <Ionicons name="chevron-back" size={18} color={colors.faint} />
            </Pressable>
          ) : null}

          {canCustomerCancel(order.status) ? (
            <View style={styles.cancel}>
              <Button kind="danger" label="إلغاء الطلب" busy={cancelling && "بنلغي الطلب"} onPress={onCancel} />
              <AppText variant="caption" tone="muted" style={styles.centerText}>
                تقدر تلغي لحد ما الطلب يتأكد
              </AppText>
            </View>
          ) : null}
        </FadeInView>
      </ScrollView>
    </KeyboardFrame>
  );
}

const headerTitle = { fontFamily: fonts.medium, fontSize: 15 };

function OrderSkeleton({ orderId }: { orderId: string }) {
  return (
    <Placeholder>
      <Stack.Screen
        options={{
          title: `طلب ${orderCode(orderId)}`,
          headerStyle: { backgroundColor: colors.border },
          headerTitleStyle: { ...headerTitle, color: colors.mutedInk },
        }}
      />
      <View style={[styles.hero, styles.heroContent, styles.heroSkeleton]}>
        <Skeleton width={84} height={84} radius={42} style={styles.heroShape} />
        <SkeletonLine variant="title" width={200} style={styles.heroShape} />
        <SkeletonLine variant="body" width={150} style={styles.heroShape} />
      </View>
      <View style={styles.body}>
        <OrderSteps steps={orderSteps} />
        <SkeletonCard>
          <SkeletonLine variant="subtitle" width="50%" />
          <SkeletonLine width="80%" />
          <SkeletonLine variant="caption" width="60%" />
        </SkeletonCard>
        <SkeletonCard>
          <SkeletonRow mark={24} />
          <SkeletonRow mark={24} />
        </SkeletonCard>
      </View>
    </Placeholder>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
    paddingBottom: space.xl,
    borderBottomLeftRadius: radius.xl + 2,
    borderBottomRightRadius: radius.xl + 2,
  },
  heroContent: { alignItems: "center", gap: space.xs },
  heroBadge: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.85)",
  },
  heroSkeleton: { backgroundColor: colors.border },
  heroShape: { backgroundColor: "#E4D8CB" },
  heroNote: { opacity: 0.9, textAlign: "center" },
  heroNoteLate: { opacity: 1, fontFamily: fonts.bold },
  body: { padding: space.lg, gap: space.md },
  card: { gap: space.sm, padding: space.lg, ...card },
  center: { alignItems: "center" },
  centerText: { textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  grow: { flex: 1 },
  shopItems: { gap: space.sm },
  struck: { textDecorationLine: "line-through" },
  itemRow: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  qty: {
    minWidth: 32,
    paddingHorizontal: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
  },
  qtyLabel: { fontFamily: fonts.bold, color: colors.primaryInk },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  callButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.85 },
  cancel: { gap: space.xs, marginTop: space.sm },
});
