import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { cleanNumber } from "@/lib/number-input";
import { colors, fonts, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { Button } from "./button";

type Props = {
  label: string;
  saveLabel?: string;
  unit: string;
  value: number;
  onSave: (next: number) => Promise<void>;
};

export function NumberSetting({ label, saveLabel = `حفظ ${label}`, unit, value, onSave }: Props) {
  const [draft, setDraft] = useState(String(value));
  const [saving, setSaving] = useState(false);
  const parsed = Number(draft);
  const changed = draft !== "" && Number.isFinite(parsed) && parsed !== value;

  async function save() {
    if (!changed || saving) return;
    setSaving(true);
    await onSave(parsed);
    setSaving(false);
  }

  return (
    <>
      <View style={styles.row}>
        <AppText variant="subtitle" style={styles.flex}>
          {label}
        </AppText>
        <TextInput
          accessibilityLabel={label}
          keyboardType="number-pad"
          value={draft}
          onChangeText={(text) => setDraft(cleanNumber(text))}
          returnKeyType="done"
          onSubmitEditing={() => void save()}
          style={styles.input}
        />
        <AppText tone="muted" style={styles.unit}>
          {unit}
        </AppText>
      </View>
      {changed ? <Button kind="secondary" label={saveLabel} busy={saving && "بنحفظ"} onPress={() => void save()} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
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
});
