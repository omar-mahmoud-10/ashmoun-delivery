import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, View } from "react-native";
import { colors, radius, space, type IconName } from "@/theme";
import { AppText } from "./app-text";

type Props = {
  title: string;
  note?: string;
  icon?: IconName;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
};

export function OptionRow({ title, note, icon, selected, disabled = false, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      aria-checked={selected}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.option, selected && styles.optionOn, disabled && styles.off, pressed && styles.pressed]}>
      <View style={[styles.radio, selected && styles.radioOn]} />
      <View style={styles.text}>
        <AppText variant="subtitle" tone={disabled ? "mutedInk" : "ink"}>
          {title}
        </AppText>
        {note ? (
          <AppText variant="caption" tone="mutedInk">
            {note}
          </AppText>
        ) : null}
      </View>
      {icon ? <Ionicons name={icon} size={22} color={disabled ? colors.faint : colors.primary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: 56,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  off: { backgroundColor: colors.background },
  pressed: { opacity: 0.85 },
  text: { flex: 1 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.faint },
  radioOn: { borderColor: colors.primary, backgroundColor: colors.primary },
});
