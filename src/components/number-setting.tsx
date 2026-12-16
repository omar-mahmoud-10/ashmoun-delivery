import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { errorMessage } from "@/lib/errors";
import { cleanNumber } from "@/lib/number-input";
import { showToast } from "@/lib/toast";
import { colors, fonts, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { Button } from "./button";
import { webNoOutline } from "./text-field";

type Props = {
  label: string;
  saveLabel?: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  /** Refuses fractions. */
  whole?: boolean;
  /** What is typed and not saved yet; undefined shows `value`. */
  draft: string | undefined;
  onDraft: (draft: string | undefined) => void;
  onSave: (next: number) => Promise<unknown>;
};

export function NumberSetting({ label, saveLabel = `حفظ ${label}`, unit, value, min, max, whole = false, draft, onDraft, onSave }: Props) {
  const [saving, setSaving] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const parsed = Number(draft);
  const valid = draft !== "" && parsed >= min && parsed <= max && (!whole || Number.isInteger(parsed));
  const problem = draft === undefined ? null : valid ? refusal : `اكتب رقم${whole ? " من غير كسور" : ""} من ${min} لـ ${max}`;

  async function save() {
    if (draft === undefined || !valid || saving) return;
    setRefusal(null);
    setSaving(true);
    try {
      await onSave(parsed);
      onDraft(undefined);
      showToast({ message: "التعديل اتحفظ", icon: "checkmark-circle" });
    } catch (e) {
      setRefusal(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.setting}>
      <View style={styles.row}>
        <AppText variant="subtitle" style={styles.flex}>
          {label}
        </AppText>
        <TextInput
          accessibilityLabel={label}
          keyboardType="number-pad"
          editable={!saving}
          value={draft ?? String(value)}
          onChangeText={(text) => {
            const typed = cleanNumber(text);
            setRefusal(null);
            onDraft(typed === String(value) ? undefined : typed);
          }}
          returnKeyType="done"
          onSubmitEditing={() => void save()}
          style={[styles.input, problem !== null && [styles.invalid, webNoOutline]]}
        />
        <AppText tone="muted" style={styles.unit}>
          {unit}
        </AppText>
      </View>
      {problem ? (
        <AppText variant="caption" tone="dangerInk" accessibilityLiveRegion="polite">
          {problem}
        </AppText>
      ) : null}
      {draft === undefined ? null : <Button kind="secondary" label={saveLabel} disabled={!valid} busy={saving && "بنحفظ"} onPress={() => void save()} />}
    </View>
  );
}

const styles = StyleSheet.create({
  setting: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  flex: { flex: 1 },
  unit: { minWidth: 40 },
  input: {
    width: 80,
    minHeight: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.md,
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.ink,
    textAlign: "center",
  },
  invalid: { borderColor: colors.danger },
});
