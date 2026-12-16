import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { canCustomerCancel } from "@/convex/lib/orderStatus";
import type { SpecialOrderThread } from "@/convex/lib/specialOrderThread";
import { MAX_PHOTOS, priceTotal, specialOrderArrival } from "@/convex/lib/specialOrders";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { NotificationAsk } from "@/components/notification-ask";
import { isActive, OrderSteps } from "@/components/order-status";
import { SignedOut } from "@/components/signed-out";
import { FadeInView, useWaited } from "@/components/skeleton";
import { AddressLine } from "@/components/special/address-line";
import { ChatScreen } from "@/components/special/chat-screen";
import { ChatSkeleton } from "@/components/special/chat-skeleton";
import { ReplyComposer } from "@/components/special/reply-composer";
import { specialLook, specialSteps } from "@/components/special/special-status";
import { Thread } from "@/components/special/thread";
import { StarRating } from "@/components/star-rating";
import { Unavailable } from "@/components/unavailable";
import { confirm } from "@/lib/confirm";
import { errorMessage } from "@/lib/errors";
import { arrivalLabel } from "@/lib/eta";
import { callPhone } from "@/lib/links";
import { orderCode } from "@/lib/order-code";
import { showToast } from "@/lib/toast";
import { useNow } from "@/lib/use-now";
import { colors, fonts, formatPrice, radius, space } from "@/theme";

export default function SpecialOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const order = useQuery(api.specialOrders.get, isAuthenticated ? { orderId: id } : "skip");
  const send = useMutation(api.specialOrders.send);
  const waited = useWaited(order === undefined);

  if (!isLoading && !isAuthenticated) {
    return <SignedOut icon="chatbubbles" title="سجل الدخول عشان تشوف طلبك" message="الطلب محفوظ في حسابك، سجل بنفس الرقم." />;
  }
  if (order === undefined) return <ChatSkeleton orderId={id} viewer="customer" />;
  if (order === null) return <Unavailable message="الطلب ده مش موجود" />;

  const sentPhotos = order.messages.reduce(
    (count, { from, content }) => count + (from === "customer" && content.kind === "photos" ? content.urls.length : 0),
    0,
  );

  return (
    <FadeInView when={waited}>
      <ChatScreen
        ownMessages={order.messages.filter((message) => message.from === "customer").length}
        otherMessages={order.messages.filter((message) => message.from === "staff").length}
        bar={<StatusBar order={order} />}
        footer={
          isActive(order.status) ? (
            <ReplyComposer
              orderId={order._id}
              send={(messages) => send({ orderId: order._id, messages })}
              photoLimit={MAX_PHOTOS - sentPhotos}
              withVoice
            />
          ) : (
            <Ended order={order} />
          )
        }>
        <Stack.Screen options={{ title: `طلب خاص ${orderCode(order._id)}` }} />
        <AddressLine
          address={order.address}
          onChange={
            order.status === "created" ? () => router.push({ pathname: "/addresses", params: { special: order._id } }) : undefined
          }
        />
        <Thread order={order} viewer="customer" />
        {isActive(order.status) ? <NotificationAsk /> : null}
      </ChatScreen>
    </FadeInView>
  );
}

function dueLabel({ status, price }: SpecialOrderThread) {
  if (status === "cancelled") return "مفيش أي مبلغ عليك";
  if (status === "returned") return null;
  if (price === undefined) return "الحساب: بعد الشراء";
  return status === "delivered" ? `دفعت ${formatPrice(priceTotal(price))} كاش` : `${formatPrice(priceTotal(price))} كاش`;
}

function StatusBar({ order }: { order: SpecialOrderThread }) {
  const now = useNow();
  const { status, driver, price } = order;
  const look = specialLook[status];
  const arrival = specialOrderArrival(order);
  const due = dueLabel(order);

  return (
    <>
      {isActive(status) || status === "delivered" ? <OrderSteps status={status} steps={specialSteps} /> : null}
      <View style={styles.row}>
        <View style={styles.grow}>
          <AppText variant={due === null ? "subtitle" : "caption"} style={{ color: look.color }}>
            {arrival === null ? look.title : arrivalLabel(arrival, now)}
          </AppText>
          {due === null ? null : (
            <AppText variant="subtitle" style={price && styles.due}>
              {due}
            </AppText>
          )}
        </View>
        {canCustomerCancel(status) ? <CancelButton orderId={order._id} /> : null}
        {driver && isActive(status) ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`اتصل بالمندوب ${driver.name}`}
            onPress={() => callPhone(driver.phone, "المندوب")}
            style={({ pressed }) => [styles.call, pressed && styles.pressed]}>
            <Ionicons name="call" size={18} color={colors.onPrimary} />
            <AppText variant="caption" tone="onPrimary" numberOfLines={1} style={styles.callLabel}>
              {driver.name}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </>
  );
}

function CancelButton({ orderId }: { orderId: SpecialOrderThread["_id"] }) {
  const cancel = useMutation(api.specialOrders.cancel);
  const [cancelling, setCancelling] = useState(false);

  async function onCancel() {
    const sure = await confirm({ title: "تلغي الطلب؟", message: "مش هنبعت مندوب يشتريه.", confirmLabel: "إلغاء الطلب" });
    if (!sure) return;
    setCancelling(true);
    try {
      await cancel({ orderId });
    } catch (e) {
      showToast({ message: errorMessage(e), tone: "error" });
    } finally {
      setCancelling(false);
    }
  }

  return <Button kind="danger" size="compact" label="إلغاء" busy={cancelling && "بنلغي"} onPress={() => void onCancel()} />;
}

function Ended({ order }: { order: SpecialOrderThread }) {
  const rate = useMutation(api.specialOrders.rate);
  return (
    <View style={styles.ended}>
      {order.status === "delivered" ? (
        <View style={styles.rate}>
          <AppText variant="subtitle">{order.rating === undefined ? "إيه رأيك في الطلب؟" : "تقييمك للطلب"}</AppText>
          <StarRating rating={order.rating} onRate={(stars) => rate({ orderId: order._id, stars })} />
        </View>
      ) : null}
      <Button kind="secondary" label="اطلب حاجة تانية" onPress={() => router.replace("/special/new")} />
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  due: { fontFamily: fonts.black, fontSize: 20, lineHeight: 32, color: colors.primaryInk },
  call: {
    minHeight: 44,
    maxWidth: "45%",
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.success,
  },
  callLabel: { flexShrink: 1, fontFamily: fonts.bold },
  pressed: { opacity: 0.7 },
  ended: { gap: space.md, padding: space.lg },
  rate: { alignItems: "center", gap: space.xs },
});
