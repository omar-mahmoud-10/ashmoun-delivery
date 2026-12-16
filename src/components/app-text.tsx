import { PixelRatio, Platform, StyleSheet, Text, type TextProps } from "react-native";
import { colors, fonts } from "@/theme";

// Strings with only digits or emoji would otherwise resolve to LTR on web (dir="auto").
const styles = StyleSheet.create({ base: { writingDirection: "rtl" } });

export const textVariants = StyleSheet.create({
  display: { fontFamily: fonts.black, fontSize: 28, lineHeight: 42 },
  title: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 32 },
  subtitle: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 26 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 24 },
  caption: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20 },
});

type Props = TextProps & {
  variant?: keyof typeof textVariants;
  tone?:
    | "ink"
    | "muted"
    | "primary"
    | "danger"
    | "success"
    | "warning"
    | "onPrimary"
    | "primaryInk"
    | "successInk"
    | "dangerInk"
    | "warningInk"
    | "mutedInk";
};

// Android 14 scales large sizes less than small ones, so a line height set for 1.0 grows slower than its text and cuts
// Cairo's dots. Without one, the line takes the font's own height.
const naturalLine = { lineHeight: undefined };

export function AppText({ variant = "body", tone = "ink", style, ...props }: Props) {
  const enlarged = Platform.OS === "android" && PixelRatio.getFontScale() > 1;
  return (
    <Text
      {...props}
      style={[styles.base, textVariants[variant], { color: colors[tone] }, style, enlarged && naturalLine]}
    />
  );
}
