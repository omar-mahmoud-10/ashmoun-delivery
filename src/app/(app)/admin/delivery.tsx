import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { adminPage } from "@/components/admin-grid";
import { AppText } from "@/components/app-text";
import { NumberSetting } from "@/components/number-setting";
import { FadeInView, Placeholder, SkeletonCard, SkeletonPair, useWaited } from "@/components/skeleton";
import { ToggleRow } from "@/components/toggle-row";
import { DELIVERY_AREA } from "@/constants";
import { errorMessage } from "@/lib/errors";
import { card, colors, space } from "@/theme";

export default function DeliverySettings() {
  const delivery = useQuery(api.delivery.get);
  const waited = useWaited(delivery === undefined);
  return (
    <ScrollView contentContainerStyle={[styles.content, adminPage]}>
      <AppText tone="muted">
        {DELIVERY_AREA}. الرسوم والوقت بيتحسبوا على الطلبات الجديدة بس. الطلب من أكتر من محل بيدفع رسوم التوصيل + رسوم كل محل
        زيادة. الوقت المتوقع للعميل = وقت تحضير أبطأ محل + وقت التوصيل، من لحظة تأكيد الطلب.
      </AppText>
      {delivery === undefined ? (
        <Placeholder>
          <SkeletonCard style={styles.card}>
            <SkeletonPair end={52} endHeight={44} />
            <SkeletonPair end={120} endHeight={44} />
            <SkeletonPair end={120} endHeight={44} />
            <SkeletonPair end={120} endHeight={44} />
          </SkeletonCard>
        </Placeholder>
      ) : (
        <FadeInView when={waited} style={styles.settings}>
          <Settings {...delivery} />
        </FadeInView>
      )}
    </ScrollView>
  );
}

type Change = { fee: number } | { extraShopFee: number } | { minutes: number } | { paused: boolean };

type SettingsProps = { fee: number; extraShopFee: number; minutes: number; paused: boolean };

function Settings({ fee, extraShopFee, minutes, paused }: SettingsProps) {
  const update = useMutation(api.delivery.update);
  const [error, setError] = useState<string | null>(null);

  async function save(change: Change) {
    setError(null);
    try {
      await update(change);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <View style={[styles.card, paused && styles.off]}>
      <ToggleRow
        label={paused ? "التوصيل واقف، محدش يقدر يطلب" : "التوصيل شغال"}
        value={!paused}
        onValueChange={(on) => void save({ paused: !on })}
      />
      <NumberSetting key={`fee-${fee}`} label="رسوم التوصيل" unit="ج.م" value={fee} onSave={(next) => save({ fee: next })} />
      <NumberSetting
        key={`extra-${extraShopFee}`}
        label="رسوم كل محل زيادة"
        unit="ج.م"
        value={extraShopFee}
        onSave={(next) => save({ extraShopFee: next })}
      />
      <NumberSetting
        key={`minutes-${minutes}`}
        label="وقت التوصيل"
        unit="دقيقة"
        value={minutes}
        onSave={(next) => save({ minutes: next })}
      />
      {error ? <AppText tone="danger">{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md },
  card: { ...card, gap: space.md, padding: space.lg, maxWidth: 520 },
  settings: { width: "100%" },
  off: { borderStyle: "dashed", backgroundColor: colors.background },
});
