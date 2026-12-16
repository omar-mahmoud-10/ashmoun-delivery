import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { methodNames, TRANSFER_METHODS, type PaymentSettings, type TransferMethod } from "@/convex/lib/payment";
import { adminPage } from "@/components/admin-grid";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { FormScreen } from "@/components/form-screen";
import { NumberSetting } from "@/components/number-setting";
import { FadeInView, Placeholder, Skeleton, SkeletonLine, SkeletonCard, SkeletonPair, useWaited } from "@/components/skeleton";
import { TextField } from "@/components/text-field";
import { ToggleRow } from "@/components/toggle-row";
import { errorMessage } from "@/lib/errors";
import { card, radius, space } from "@/theme";

export default function PaymentSettingsScreen() {
  const settings = useQuery(api.payments.get);
  const waited = useWaited(settings === undefined);
  if (settings === undefined) return <PaymentsSkeleton />;
  return (
    <FormScreen>
      <FadeInView when={waited} style={[styles.page, adminPage]}>
        <Limit key={settings.limit} limit={settings.limit} />
        {TRANSFER_METHODS.map((method) => (
          <Receiving key={`${method}-${settings[method].account}`} method={method} {...settings[method]} />
        ))}
        {TRANSFER_METHODS.some((method) => settings[method].on) ? null : (
          <AppText tone="mutedInk">
            التحويل مقفول، وكل الطلبات بتتدفع كاش للمندوب مهما كان المبلغ. اكتب الحساب اللي بيستقبل وشغله عشان الحد يشتغل.
          </AppText>
        )}
      </FadeInView>
    </FormScreen>
  );
}

function PaymentsSkeleton() {
  return (
    <FormScreen>
      <Placeholder style={[styles.page, adminPage]}>
        <SkeletonCard style={styles.card}>
          <SkeletonLine variant="subtitle" width="60%" />
          <SkeletonPair end={120} endHeight={44} />
          <SkeletonLine variant="caption" width="85%" />
        </SkeletonCard>
        {TRANSFER_METHODS.map((method) => (
          <SkeletonCard key={method} style={styles.card}>
            <SkeletonPair end={52} endHeight={44} />
            <SkeletonLine variant="caption" width="40%" />
            <Skeleton height={50} radius={radius.md} />
          </SkeletonCard>
        ))}
      </Placeholder>
    </FormScreen>
  );
}

function usePaymentUpdate() {
  const update = useMutation(api.payments.update);
  const [error, setError] = useState<string | null>(null);
  async function save(change: Partial<PaymentSettings>) {
    setError(null);
    try {
      await update(change);
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  return { save, error };
}

function Limit({ limit }: { limit: number }) {
  const { save, error } = usePaymentUpdate();
  return (
    <View style={styles.card}>
      <AppText variant="subtitle">الدفع مقدم للطلبات الكبيرة</AppText>
      <NumberSetting label="من أول" saveLabel="حفظ الحد" unit="ج.م" value={limit} onSave={(next) => save({ limit: next })} />
      <AppText variant="caption" tone="mutedInk">
        بيتحسب على الإجمالي بالتوصيل. أقل من كده بيدفع لما المندوب يوصل.
      </AppText>
      {error ? <AppText tone="danger">{error}</AppText> : null}
    </View>
  );
}

const fields: Record<TransferMethod, { label: string; placeholder: string; keyboard: "phone-pad" | "email-address" }> = {
  wallet: { label: "الرقم اللي بيستقبل", placeholder: "01xxxxxxxxx", keyboard: "phone-pad" },
  instapay: { label: "عنوان إنستاباي اللي بيستقبل", placeholder: "name@instapay", keyboard: "email-address" },
};

function Receiving({ method, on, account }: { method: TransferMethod; on: boolean; account: string }) {
  const { save, error } = usePaymentUpdate();
  const [draft, setDraft] = useState(account);
  const [saving, setSaving] = useState(false);
  const changed = draft.trim() !== account && draft.trim() !== "";
  const { label, placeholder, keyboard } = fields[method];

  async function saveAccount() {
    if (!changed || saving) return;
    setSaving(true);
    await save({ [method]: { on, account: draft } });
    setSaving(false);
  }

  return (
    <View style={styles.card}>
      <ToggleRow
        heading
        label={methodNames[method]}
        value={on}
        onValueChange={(next) => void save({ [method]: { on: next, account: next ? draft : account } })}
      />
      <TextField
        label={label}
        placeholder={placeholder}
        keyboardType={keyboard}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={60}
        value={draft}
        onChangeText={setDraft}
        returnKeyType="done"
        onSubmitEditing={() => void saveAccount()}
      />
      {changed ? <Button kind="secondary" label="حفظ" busy={saving && "بنحفظ"} onPress={() => void saveAccount()} /> : null}
      {error ? <AppText tone="danger">{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md },
  card: { ...card, gap: space.md, padding: space.lg, maxWidth: 520 },
});
