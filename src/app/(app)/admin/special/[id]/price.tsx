import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { MAX_PURCHASES, priceTotal } from "@/convex/lib/specialOrders";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { Dots } from "@/components/dots";
import { Sheet } from "@/components/sheet";
import { FadeInView, Placeholder, SkeletonPair, useWaited } from "@/components/skeleton";
import { TextField } from "@/components/text-field";
import { errorMessage } from "@/lib/errors";
import { cleanNumber } from "@/lib/number-input";
import { usePhotoUpload } from "@/lib/upload";
import { colors, fonts, formatPrice, radius, space } from "@/theme";

export default function SpecialOrderPrice() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const order = useQuery(api.adminSpecialOrders.get, { orderId: id });
  const delivery = useQuery(api.delivery.get);
  const waited = useWaited(delivery === undefined);
  const setPrice = useMutation(api.adminSpecialOrders.setPrice);
  const pickReceipt = usePhotoUpload({ crop: false });
  const [purchases, setPurchases] = useState("");
  const [receiptId, setReceiptId] = useState<Id<"_storage">>();
  const [busy, setBusy] = useState<"receipt" | "price" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cost = Number(purchases);
  const valid = cost > 0 && cost <= MAX_PURCHASES;

  async function attachReceipt() {
    setError(null);
    setBusy("receipt");
    try {
      const photoId = await pickReceipt();
      if (photoId !== null) setReceiptId(photoId);
    } catch {
      setError("الصورة ماترفعتش، حاول تاني");
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!order || !valid || busy !== null) return;
    setError(null);
    setBusy("price");
    try {
      await setPrice({ orderId: order._id, purchases: cost, receiptId });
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
          {error ? <AppText tone="danger">{error}</AppText> : null}
          <Button
            label="خرج للتوصيل · ابعت السعر"
            disabled={!order || !delivery || !valid || busy === "receipt"}
            busy={busy === "price" && "بنبعت السعر"}
            onPress={() => void save()}
          />
        </>
      }>
      <AppText variant="title">{order ? `سعر طلب ${order.customerName}` : "سعر الطلب"}</AppText>
      <TextField
        label="المشتريات (ج.م)"
        keyboardType="decimal-pad"
        value={purchases}
        onChangeText={(text) => setPurchases(cleanNumber(text))}
        placeholder="المبلغ اللي دفعه المندوب"
        returnKeyType="done"
        onSubmitEditing={() => void save()}
      />
      <Pressable
        accessibilityRole="button"
        disabled={busy !== null}
        onPress={() => void attachReceipt()}
        style={({ pressed }) => [styles.receipt, receiptId && styles.receiptOn, pressed && styles.pressed]}>
        {busy === "receipt" ? (
          <Dots color={colors.primary} />
        ) : (
          <Ionicons name={receiptId ? "checkmark-circle" : "camera"} size={20} color={receiptId ? colors.successInk : colors.mutedInk} />
        )}
        <AppText variant="caption" tone={receiptId ? "successInk" : "mutedInk"}>
          {receiptId ? "الفاتورة اترفعت · غيّرها" : "صورة الفاتورة (اختياري)"}
        </AppText>
      </Pressable>
      {delivery === undefined ? (
        <Placeholder style={styles.sums}>
          <SkeletonPair />
          <SkeletonPair />
        </Placeholder>
      ) : (
        <FadeInView when={waited} style={styles.sums}>
          <View style={styles.row}>
            <AppText tone="mutedInk">التوصيل (من إعدادات التوصيل)</AppText>
            <AppText>{formatPrice(delivery.fee)}</AppText>
          </View>
          <View style={styles.row}>
            <AppText variant="subtitle">الإجمالي على العميل</AppText>
            <AppText variant="subtitle" style={styles.total}>
              {valid ? formatPrice(priceTotal({ purchases: cost, deliveryFee: delivery.fee })) : "—"}
            </AppText>
          </View>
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
