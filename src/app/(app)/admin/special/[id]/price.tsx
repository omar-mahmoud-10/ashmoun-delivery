import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { MAX_PURCHASES, MIN_PURCHASES, priceTotal } from "@/convex/lib/specialOrders";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { Dots } from "@/components/dots";
import { Sheet } from "@/components/sheet";
import { FadeInView, Placeholder, SkeletonPair, useWaited } from "@/components/skeleton";
import { TextField } from "@/components/text-field";
import { errorMessage } from "@/lib/errors";
import { cleanNumber } from "@/lib/number-input";
import { sendRequestToDriver } from "@/lib/special-orders";
import { showToast } from "@/lib/toast";
import { usePhotoUpload } from "@/lib/upload";
import { colors, fonts, formatPrice, radius, space } from "@/theme";

export default function SpecialOrderPrice() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const order = useQuery(api.adminSpecialOrders.get, { orderId: id });
  const delivery = useQuery(api.delivery.get, order && !order.price ? {} : "skip");
  const setPrice = useMutation(api.adminSpecialOrders.setPrice);
  const pickReceipt = usePhotoUpload({ crop: false });
  const [typed, setTyped] = useState<{ purchases: string; replaces: number | undefined } | null>(null);
  const [receiptId, setReceiptId] = useState<Id<"_storage">>();
  const [busy, setBusy] = useState<"receipt" | "price" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const old = order?.price;
  const outdated = typed !== null && typed.replaces !== old?.purchases && busy !== "price";
  const purchases = typed !== null && !outdated ? typed.purchases : String(old?.purchases ?? "");
  const cost = Number(purchases);
  const valid = cost >= MIN_PURCHASES && cost <= MAX_PURCHASES;
  const sameCost = cost === old?.purchases;
  const unchanged = sameCost && receiptId === undefined;
  const hasReceipt = (receiptId ?? old?.receiptId) !== undefined;
  const deliveryFee = old?.deliveryFee ?? delivery?.fee;
  const waited = useWaited(deliveryFee === undefined);

  async function attachReceipt() {
    setError(null);
    setBusy("receipt");
    try {
      const photoId = await pickReceipt();
      if (photoId !== null) setReceiptId(photoId);
    } catch (e) {
      setError(errorMessage(e, "الصورة ماترفعتش، حاول تاني"));
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!order || !valid || unchanged || busy !== null) return;
    setError(null);
    setBusy("price");
    try {
      await setPrice({ orderId: order._id, purchases: cost, receiptId, replaces: old?.purchases });
      if (old) {
        const corrected = { ...order, price: { ...old, purchases: cost } };
        showToast({
          message: "السعر اتعدل",
          icon: "checkmark-circle",
          action: sameCost ? undefined : { label: "ابعت للمندوب", onPress: () => void sendRequestToDriver(corrected, order.driver?.phone) },
        });
      }
      setTyped(null);
      setReceiptId(undefined);
      if (navigation.isFocused()) router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet
      footer={
        <>
          {outdated ? (
            <AppText tone="danger">السعر اتغير وانت بتكتب. ده السعر دلوقتي، عدّله لو غلط.</AppText>
          ) : error ? (
            <AppText tone="danger">{error}</AppText>
          ) : purchases !== "" && !valid ? (
            <AppText tone="danger">
              اكتب رقم من {MIN_PURCHASES} لـ {MAX_PURCHASES}
            </AppText>
          ) : null}
          <Button
            label={old ? "احفظ السعر الجديد" : "خرج للتوصيل · ابعت السعر"}
            disabled={!order || deliveryFee === undefined || !valid || unchanged || busy === "receipt"}
            busy={busy === "price" && (old ? "بنحفظ السعر" : "بنبعت السعر")}
            onPress={() => void save()}
          />
        </>
      }>
      <AppText variant="title">
        {old ? "عدّل سعر" : "سعر"} {order ? `طلب ${order.customerName}` : "الطلب"}
      </AppText>
      <TextField
        label="المشتريات (ج.م)"
        keyboardType="decimal-pad"
        value={purchases}
        onChangeText={(text) => setTyped({ purchases: cleanNumber(text), replaces: old?.purchases })}
        placeholder="المبلغ اللي دفعه المندوب"
        returnKeyType="done"
        onSubmitEditing={() => void save()}
      />
      <Pressable
        accessibilityRole="button"
        disabled={busy !== null}
        onPress={() => void attachReceipt()}
        style={({ pressed }) => [styles.receipt, hasReceipt && styles.receiptOn, pressed && styles.pressed]}>
        {busy === "receipt" ? (
          <Dots color={colors.primary} />
        ) : (
          <Ionicons name={hasReceipt ? "checkmark-circle" : "camera"} size={20} color={hasReceipt ? colors.successInk : colors.mutedInk} />
        )}
        <AppText variant="caption" tone={hasReceipt ? "successInk" : "mutedInk"}>
          {hasReceipt ? "الفاتورة اترفعت · غيّرها" : "صورة الفاتورة (اختياري)"}
        </AppText>
      </Pressable>
      {deliveryFee === undefined ? (
        <Placeholder style={styles.sums}>
          <SkeletonPair />
          <SkeletonPair />
        </Placeholder>
      ) : (
        <FadeInView when={waited} style={styles.sums}>
          <View style={styles.row}>
            <AppText tone="mutedInk">{old ? "التوصيل" : "التوصيل (من إعدادات التوصيل)"}</AppText>
            <AppText>{formatPrice(deliveryFee)}</AppText>
          </View>
          <View style={styles.row}>
            <AppText variant="subtitle">الإجمالي على العميل</AppText>
            <AppText variant="subtitle" style={styles.total}>
              {valid ? formatPrice(priceTotal({ purchases: cost, deliveryFee })) : "—"}
            </AppText>
          </View>
          {old ? (
            <AppText variant="caption" tone="mutedInk">
              الإجمالي اللي عند العميل دلوقتي {formatPrice(priceTotal(old))}.
              {sameCost ? "" : " لما تحفظ، هيوصله إشعار بالجديد. بلّغ المندوب كمان."}
            </AppText>
          ) : null}
        </FadeInView>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  receipt: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.faint,
  },
  receiptOn: { borderStyle: "solid", borderColor: colors.success, backgroundColor: colors.successSoft },
  pressed: { opacity: 0.7 },
  sums: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  total: { fontFamily: fonts.black, color: colors.primaryInk },
});
