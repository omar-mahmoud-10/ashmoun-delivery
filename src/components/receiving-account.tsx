import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "convex/react";
import { setStringAsync } from "expo-clipboard";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { roundMoney, type TransferMethod } from "@/convex/lib/payment";
import { haptics } from "@/lib/haptics";
import { accountLabels, methodIcons } from "@/lib/payment";
import { showToast } from "@/lib/toast";
import { colors, fonts, formatPrice, radius, space } from "@/theme";
import { AppText } from "./app-text";

async function copy(label: string, value: string) {
  try {
    await setStringAsync(value);
  } catch {
    showToast({ message: `${label} متنسخش، انسخه بإيدك`, tone: "error" });
    return;
  }
  haptics.tap();
  showToast({ message: `${label} اتنسخ`, icon: "copy" });
}

export function ReceivingAccount({ title, method, amount }: { title: string; method: TransferMethod; amount: number }) {
  const account = useQuery(api.payments.get)?.[method].account;
  return (
    <>
      <View style={styles.row}>
        <Ionicons name={methodIcons[method]} size={22} color={colors.primary} />
        <AppText variant="subtitle" style={styles.flex}>
          {title}
        </AppText>
      </View>
      <CopyRow label="المبلغ" value={formatPrice(amount)} copied={String(roundMoney(amount))} />
      <CopyRow label={accountLabels[method]} value={account ?? "..."} copied={account} />
    </>
  );
}

export function CopyRow({ label, value, copied }: { label: string; value: string; copied: string | undefined }) {
  return (
    <View style={styles.copyRow}>
      <View style={styles.flex}>
        <AppText variant="caption" tone="mutedInk">
          {label}
        </AppText>
        <AppText variant="subtitle" selectable style={styles.value}>
          {value}
        </AppText>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`انسخ ${label}`}
        disabled={copied === undefined}
        onPress={() => {
          if (copied !== undefined) void copy(label, copied);
        }}
        style={({ pressed }) => [styles.copy, pressed && styles.pressed]}>
        <Ionicons name="copy-outline" size={18} color={colors.primaryInk} />
        <AppText variant="caption" tone="primaryInk" style={styles.copyLabel}>
          نسخ
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  flex: { flex: 1 },
  copyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.background,
  },
  value: { fontSize: 18, fontFamily: fonts.bold },
  copy: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 44, paddingHorizontal: space.sm },
  copyLabel: { fontFamily: fonts.bold },
  pressed: { opacity: 0.6 },
});
