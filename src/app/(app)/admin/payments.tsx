import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { MAX_PREPAY_LIMIT, methodNames, TRANSFER_METHODS, type PaymentSettings, type TransferMethod } from "@/convex/lib/payment";
import { settingsPage } from "@/components/admin-grid";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { FormScreen } from "@/components/form-screen";
import { NumberSetting } from "@/components/number-setting";
import { TextField } from "@/components/text-field";
import { ToggleRow } from "@/components/toggle-row";
import { errorMessage } from "@/lib/errors";
import { showToast } from "@/lib/toast";
import { useLeaveQuestion } from "@/lib/unsaved";
import { card, colors, space } from "@/theme";

type Drafts = Partial<Record<"limit" | TransferMethod, string>>;

export default function PaymentSettingsScreen() {
  const settings = useQuery(api.payments.get);
  if (settings === undefined) return <ActivityIndicator style={styles.loading} color={colors.primary} />;
  return (
    <FormScreen contentStyle={settingsPage}>
      <Settings {...settings} />
    </FormScreen>
  );
}

function Settings(settings: PaymentSettings) {
  const update = useMutation(api.payments.update);
  const [drafts, setDrafts] = useState<Drafts>({});
  useLeaveQuestion(
    Object.values(drafts).some((draft) => draft !== undefined),
    () => setDrafts({}),
  );
  return (
    <>
      <View style={styles.card}>
        <AppText variant="subtitle">الدفع مقدم للطلبات الكبيرة</AppText>
        <NumberSetting
          label="من أول"
          saveLabel="حفظ الحد"
          unit="ج.م"
          value={settings.limit}
          min={1}
          max={MAX_PREPAY_LIMIT}
          whole
          draft={drafts.limit}
          onDraft={(draft) => setDrafts((all) => ({ ...all, limit: draft }))}
          onSave={(limit) => update({ limit })}
        />
        <AppText variant="caption" tone="mutedInk">
          بيتحسب على الإجمالي بالتوصيل. أقل من كده بيدفع لما المندوب يوصل.
        </AppText>
      </View>
      {TRANSFER_METHODS.map((method) => (
        <Receiving
          key={method}
          method={method}
          {...settings[method]}
          draft={drafts[method]}
          onDraft={(draft) => setDrafts((all) => ({ ...all, [method]: draft }))}
        />
      ))}
      {TRANSFER_METHODS.some((method) => settings[method].on) ? null : (
        <AppText tone="mutedInk">
          التحويل مقفول، وكل الطلبات بتتدفع كاش للمندوب مهما كان المبلغ. اكتب الحساب اللي بيستقبل وشغله عشان الحد يشتغل.
        </AppText>
      )}
    </>
  );
}

const fields: Record<TransferMethod, { label: string; placeholder: string; keyboard: "phone-pad" | "email-address" }> = {
  wallet: { label: "الرقم اللي بيستقبل", placeholder: "01xxxxxxxxx", keyboard: "phone-pad" },
  instapay: { label: "عنوان إنستاباي اللي بيستقبل", placeholder: "name@instapay", keyboard: "email-address" },
};

type ReceivingProps = {
  method: TransferMethod;
  on: boolean;
  account: string;
  draft: string | undefined;
  onDraft: (draft: string | undefined) => void;
};

function Receiving({ method, on, account, draft, onDraft }: ReceivingProps) {
  const update = useMutation(api.payments.update);
  const [saving, setSaving] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const { label, placeholder, keyboard } = fields[method];
  const typed = draft?.trim();
  const empty = typed === "";
  const problem = !empty ? refusal : on ? "اكتب الحساب أو اقفل الطريقة" : "الحساب مش بيتمسح، ممكن يكون فيه عميل لسه بيحوّل عليه";

  async function save(next: { on: boolean; account: string }) {
    if (saving) return;
    setRefusal(null);
    setSaving(true);
    try {
      await update({ [method]: next });
      if (empty || next.account !== account) onDraft(undefined);
      showToast({ message: "التعديل اتحفظ", icon: "checkmark-circle" });
    } catch (e) {
      setRefusal(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  function saveAccount() {
    if (draft !== undefined && !empty) void save({ on, account: draft });
  }

  return (
    <View style={styles.card}>
      <ToggleRow
        heading
        label={methodNames[method]}
        value={on}
        onValueChange={(next) => void save({ on: next, account: next ? typed || account : account })}
      />
      <TextField
        label={label}
        placeholder={placeholder}
        keyboardType={keyboard}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={60}
        editable={!saving}
        value={draft ?? account}
        error={problem}
        onChangeText={(text) => {
          setRefusal(null);
          onDraft(text.trim() === account ? undefined : text);
        }}
        returnKeyType="done"
        onSubmitEditing={saveAccount}
      />
      {draft === undefined ? null : <Button kind="secondary" label="حفظ" disabled={empty} loading={saving} onPress={saveAccount} />}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space.xxl },
  card: { ...card, gap: space.md, padding: space.lg },
});
