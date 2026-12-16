import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { SpecialOrderThread } from "@/convex/lib/specialOrderThread";
import { MAX_PHOTOS, priceTotal, specialOrderArrival } from "@/convex/lib/specialOrders";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { isActive } from "@/components/order-status";
import { FadeInView, useWaited } from "@/components/skeleton";
import { ChatScreen } from "@/components/special/chat-screen";
import { ChatSkeleton } from "@/components/special/chat-skeleton";
import { ReplyComposer } from "@/components/special/reply-composer";
import { StaffStatusPill } from "@/components/special/special-status";
import { Thread } from "@/components/special/thread";
import { StarRating } from "@/components/star-rating";
import { Unavailable } from "@/components/unavailable";
import { confirm } from "@/lib/confirm";
import { errorMessage } from "@/lib/errors";
import { arrivalLabel } from "@/lib/eta";
import { callPhone, mapLink } from "@/lib/links";
import { orderCode } from "@/lib/order-code";
import { sendRequestToDriver } from "@/lib/special-orders";
import { showToast } from "@/lib/toast";
import { useNow } from "@/lib/use-now";
import { card, colors, fonts, formatPrice, space, type IconName } from "@/theme";

export default function AdminSpecialOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const order = useQuery(api.adminSpecialOrders.get, { orderId: id });
  const reply = useMutation(api.adminSpecialOrders.reply);

  const waited = useWaited(order === undefined);

  if (order === undefined) return <ChatSkeleton orderId={id} viewer="staff" />;
  if (order === null) return <Unavailable message="الطلب ده مش موجود" />;

  return (
    <FadeInView when={waited}>
      <ChatScreen
        ownMessages={order.messages.filter((message) => message.from === "staff").length}
        otherMessages={order.messages.filter((message) => message.from === "customer").length}
        bar={<StaffBar order={order} />}
        footer={
          isActive(order.status) ? (
            <ReplyComposer orderId={order._id} send={(messages) => reply({ orderId: order._id, messages })} photoLimit={MAX_PHOTOS} />
          ) : (
            <Rating rating={order.rating} status={order.status} />
          )
        }>
        <Stack.Screen options={{ title: `طلب خاص ${orderCode(order._id)}` }} />
        <Details order={order} />
        <Thread order={order} viewer="staff" />
      </ChatScreen>
    </FadeInView>
  );
}

function StaffBar({ order }: { order: SpecialOrderThread }) {
  const now = useNow();
  const arrival = specialOrderArrival(order);
  return (
    <>
      <View style={styles.row}>
        <AppText variant="subtitle" numberOfLines={1} style={styles.grow}>
          {order.customerName}
        </AppText>
        <StaffStatusPill order={order} now={now} />
      </View>
      {order.price ? (
        <View style={styles.row}>
          <AppText variant="caption" style={styles.grow}>
            {isActive(order.status) ? "المطلوب كاش" : "الإجمالي"} {formatPrice(priceTotal(order.price))}
            {arrival === null ? "" : ` · ${arrivalLabel(arrival, now)}`}
          </AppText>
          {order.status === "with_driver" ? (
            <DetailLink
              icon="pencil"
              label="عدّل السعر"
              onPress={() => router.push({ pathname: "/admin/special/[id]/price", params: { id: order._id } })}
            />
          ) : null}
        </View>
      ) : null}
      <Actions order={order} />
    </>
  );
}

type Ending = "delivered" | "returned" | "cancelled";

const endings = {
  delivered: { title: "الطلب اتسلم؟", message: "المندوب سلم الطلب.", confirmLabel: "تم التسليم", kind: "primary" },
  returned: { title: "الطلب رجع؟", message: "العميل ماستلمش الطلب.", confirmLabel: "مرتجع" },
  cancelled: { title: "تلغي الطلب؟", message: "العميل هيوصله إشعار بالإلغاء.", confirmLabel: "إلغاء الطلب" },
} as const;

function Actions({ order }: { order: SpecialOrderThread }) {
  const finish = useMutation(api.adminSpecialOrders.finish);
  const [busy, setBusy] = useState<Ending | null>(null);
  const params = { id: order._id };
  const total = order.price && priceTotal(order.price);

  async function end(status: Ending) {
    const question = endings[status];
    const message = status === "delivered" && total !== undefined ? `المندوب سلم الطلب وقبض ${formatPrice(total)} كاش.` : question.message;
    if (!(await confirm({ ...question, message }))) return;
    setBusy(status);
    try {
      await finish({ orderId: order._id, status, total });
    } catch (e) {
      showToast({ message: errorMessage(e), tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  const ending = (status: Ending, label: string) => (
    <Button
      kind={status === "delivered" ? "primary" : "danger"}
      size="compact"
      label={label}
      busy={busy === status && "بنحدّث الطلب"}
      disabled={busy !== null}
      onPress={() => void end(status)}
    />
  );

  const sendAgain = order.driver ? (
    <Button
      kind="secondary"
      size="compact"
      label="ابعت للمندوب"
      onPress={() => void sendRequestToDriver(order, order.driver?.phone)}
    />
  ) : null;

  switch (order.status) {
    case "created":
      return (
        <View style={styles.actions}>
          <Button
            size="compact"
            label="اقبل واختار مندوب"
            onPress={() => router.push({ pathname: "/admin/special/[id]/accept", params })}
          />
          {ending("cancelled", "إلغاء")}
        </View>
      );
    case "confirmed":
      return (
        <View style={styles.actions}>
          <Button size="compact" label="حط السعر" onPress={() => router.push({ pathname: "/admin/special/[id]/price", params })} />
          {sendAgain}
          {ending("cancelled", "إلغاء")}
        </View>
      );
    case "with_driver":
      return (
        <View style={styles.actions}>
          {ending("delivered", "تم التسليم")}
          {ending("returned", "مرتجع")}
          {sendAgain}
        </View>
      );
    case "delivered":
    case "returned":
    case "cancelled":
      return null;
    default: {
      const _exhaustive: never = order.status;
      return _exhaustive;
    }
  }
}

function Details({ order: { customerPhone, address, driver } }: { order: SpecialOrderThread }) {
  const { street, location } = address;
  return (
    <View style={styles.details}>
      <View style={styles.address}>
        <Ionicons name="location" size={18} color={colors.primary} />
        <AppText style={styles.grow}>{street}</AppText>
      </View>
      <View style={styles.links}>
        <DetailLink icon="call" label={`العميل ${customerPhone}`} onPress={() => callPhone(customerPhone, "العميل")} />
        {location ? (
          <DetailLink
            icon="map"
            label="افتح الموقع على الخريطة"
            onPress={() =>
              void Linking.openURL(mapLink(location)).catch(() => showToast({ message: "مقدرناش نفتح الخريطة", tone: "error" }))
            }
          />
        ) : null}
        {driver ? (
          <DetailLink icon="bicycle" label={`المندوب ${driver.name}`} onPress={() => callPhone(driver.phone, "المندوب")} />
        ) : null}
      </View>
    </View>
  );
}

function DetailLink({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <Ionicons name={icon} size={16} color={colors.primaryInk} />
      <AppText variant="caption" tone="primaryInk" style={styles.linkLabel}>
        {label}
      </AppText>
    </Pressable>
  );
}

function Rating({ rating, status }: Pick<SpecialOrderThread, "rating" | "status">) {
  if (status !== "delivered") return null;
  return (
    <View style={styles.rating}>
      <AppText variant="subtitle">{rating === undefined ? "العميل لسه ماقيمش الطلب" : "تقييم العميل"}</AppText>
      {rating === undefined ? null : <StarRating rating={rating} size={20} />}
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  details: { ...card, gap: space.xs, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.xs },
  address: { flexDirection: "row", gap: space.xs },
  links: { flexDirection: "row", flexWrap: "wrap", columnGap: space.lg },
  link: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.xs },
  linkLabel: { fontFamily: fonts.bold },
  pressed: { opacity: 0.6 },
  rating: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    padding: space.lg,
  },
});
