import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText } from "@/components/app-text";
import { colors, fonts, radius, space } from "@/theme";

/** Where the request goes, with a way to change it while `onChange` is given. */
export function AddressLine({ street, onChange }: { street: string; onChange?: () => void }) {
  return (
    <View style={styles.line}>
      <Ionicons name="location" size={18} color={colors.primary} />
      <AppText variant="caption" numberOfLines={2} style={styles.street}>
        التوصيل إلى {street}
      </AppText>
      {onChange ? (
        <Pressable accessibilityRole="button" accessibilityLabel="غيّر العنوان" onPress={onChange} style={({ pressed }) => [styles.change, pressed && styles.pressed]}>
          <AppText variant="caption" tone="primaryInk" style={styles.changeLabel}>
            غيّر
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    alignSelf: "center",
    maxWidth: "100%",
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.border,
  },
  street: { flexShrink: 1 },
  change: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.sm },
  changeLabel: { fontFamily: fonts.bold },
  pressed: { opacity: 0.6 },
});
