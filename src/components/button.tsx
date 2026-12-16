import { Pressable, StyleSheet, type PressableProps } from "react-native";
import { colors, fonts, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { Dots } from "./dots";

type Props = Omit<PressableProps, "children"> & {
  label: string;
  kind?: "primary" | "secondary" | "danger" | "neutral";
  /** Compact fits list rows and cards; regular is for a screen's main action. */
  size?: "regular" | "compact";
  /** What the button is doing, shown in place of its label while the work runs. */
  busy?: string | false;
};

const labelTone = {
  primary: "onPrimary",
  secondary: "primaryInk",
  danger: "dangerInk",
  neutral: "ink",
} as const satisfies Record<NonNullable<Props["kind"]>, keyof typeof colors>;

export function Button({ label, kind = "primary", size = "regular", busy = false, disabled, style, ...props }: Props) {
  const working = busy !== false;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: working || disabled === true, busy: working }}
      disabled={working || disabled}
      style={(state) => [
        styles.base,
        styles[kind],
        size === "compact" && styles.compact,
        disabled && !working && styles.inactive,
        state.pressed && styles.pressed,
        typeof style === "function" ? style(state) : style,
      ]}
      {...props}>
      <AppText
        variant={size === "compact" ? "caption" : "subtitle"}
        style={size === "compact" && styles.compactLabel}
        tone={labelTone[kind]}>
        {working ? busy : label}
      </AppText>
      {working ? <Dots color={colors[labelTone[kind]]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 50,
    flexDirection: "row",
    gap: space.sm,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.xl,
  },
  primary: { backgroundColor: colors.primary, boxShadow: "0 6px 14px rgba(217, 72, 15, 0.22)" },
  secondary: { backgroundColor: colors.primarySoft },
  danger: { backgroundColor: colors.dangerSoft },
  neutral: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  compact: { minHeight: 44, borderRadius: radius.sm, paddingHorizontal: space.lg, boxShadow: "none" },
  compactLabel: { fontFamily: fonts.bold },
  inactive: { opacity: 0.5, boxShadow: "none" },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
});
