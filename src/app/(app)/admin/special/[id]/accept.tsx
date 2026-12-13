import { useMutation, useQuery } from "convex/react";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useState } from "react";
import { ActivityIndicator } from "react-native";
import { api } from "@/convex/_generated/api";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { DriverPicker, useDriverChoice } from "@/components/driver-picker";
import { Sheet } from "@/components/sheet";
import { errorMessage } from "@/lib/errors";
import { sendRequestToDriver } from "@/lib/special-orders";
import { colors } from "@/theme";

export default function AcceptSpecialOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const order = useQuery(api.adminSpecialOrders.get, { orderId: id });
  const accept = useMutation(api.adminSpecialOrders.accept);
  const choice = useDriverChoice();
  const busyPhones = useQuery(api.admin.busyDriverPhones);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { selected } = choice;

  async function onAccept() {
    if (!order || !selected) return;
    setError(null);
    setSaving(true);
    try {
      await accept({ orderId: order._id, driverId: selected._id });
    } catch (e) {
      setError(errorMessage(e));
      return;
    } finally {
      setSaving(false);
    }
    if (navigation.isFocused()) router.back();
    await sendRequestToDriver(order, selected.phone);
  }

  return (
    <Sheet
      footer={
        <>
          {error ? <AppText tone="danger">{error}</AppText> : null}
          {choice.loading || choice.drivers.length > 0 ? (
            <Button
              label={selected ? `اقبل وابعته لـ${selected.name}` : "اختار مندوب الأول"}
              disabled={!order || !selected}
              loading={saving}
              onPress={() => void onAccept()}
            />
          ) : null}
        </>
      }>
      <AppText variant="title">مين هيشتري الطلب؟</AppText>
      <AppText variant="caption" tone="mutedInk">
        بيتبعت له الطلب والصور والعنوان على واتساب.
      </AppText>
      {choice.loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <DriverPicker choice={choice} busyPhones={busyPhones} onManage={() => router.replace("/admin/drivers")} />
      )}
    </Sheet>
  );
}
