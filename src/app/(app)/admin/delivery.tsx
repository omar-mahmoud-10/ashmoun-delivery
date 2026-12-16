import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { MAX_DELIVERY_FEE, MAX_DELIVERY_MINUTES } from "@/convex/lib/delivery";
import { settingsPage } from "@/components/admin-grid";
import { AppText } from "@/components/app-text";
import { FormScreen } from "@/components/form-screen";
import { NumberSetting } from "@/components/number-setting";
import { FadeInView, Placeholder, SkeletonCard, SkeletonPair, useWaited } from "@/components/skeleton";
import { ToggleRow } from "@/components/toggle-row";
import { DELIVERY_AREA } from "@/constants";
import { errorMessage } from "@/lib/errors";
import { showToast } from "@/lib/toast";
import { useLeaveQuestion } from "@/lib/unsaved";
import { card, colors, space } from "@/theme";

export default function DeliverySettings() {
  const delivery = useQuery(api.delivery.get);
  const waited = useWaited(delivery === undefined);
  return (
    <FormScreen contentStyle={settingsPage}>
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
    </FormScreen>
  );
}

type SettingsProps = { fee: number; extraShopFee: number; minutes: number; paused: boolean };

type Drafts = Partial<Record<"fee" | "extraShopFee" | "minutes", string>>;

function Settings({ fee, extraShopFee, minutes, paused }: SettingsProps) {
  const update = useMutation(api.delivery.update);
  const [drafts, setDrafts] = useState<Drafts>({});
  useLeaveQuestion(
    Object.values(drafts).some((draft) => draft !== undefined),
    () => setDrafts({}),
  );

  async function setPaused(next: boolean) {
    try {
      await update({ paused: next });
    } catch (e) {
      showToast({ message: errorMessage(e), tone: "error" });
    }
  }

  return (
    <View style={[styles.card, paused && styles.off]}>
      <ToggleRow
        label={paused ? "التوصيل واقف، محدش يقدر يطلب" : "التوصيل شغال"}
        value={!paused}
        onValueChange={(on) => void setPaused(!on)}
      />
      <NumberSetting
        label="رسوم التوصيل"
        unit="ج.م"
        value={fee}
        min={0}
        max={MAX_DELIVERY_FEE}
        draft={drafts.fee}
        onDraft={(draft) => setDrafts((all) => ({ ...all, fee: draft }))}
        onSave={(next) => update({ fee: next })}
      />
      <NumberSetting
        label="رسوم كل محل زيادة"
        unit="ج.م"
        value={extraShopFee}
        min={0}
        max={MAX_DELIVERY_FEE}
        draft={drafts.extraShopFee}
        onDraft={(draft) => setDrafts((all) => ({ ...all, extraShopFee: draft }))}
        onSave={(next) => update({ extraShopFee: next })}
      />
      <NumberSetting
        label="وقت التوصيل"
        unit="دقيقة"
        value={minutes}
        min={1}
        max={MAX_DELIVERY_MINUTES}
        whole
        draft={drafts.minutes}
        onDraft={(draft) => setDrafts((all) => ({ ...all, minutes: draft }))}
        onSave={(next) => update({ minutes: next })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  settings: { width: "100%" },
  card: { ...card, gap: space.md, padding: space.lg },
  off: { borderStyle: "dashed", backgroundColor: colors.background },
});
