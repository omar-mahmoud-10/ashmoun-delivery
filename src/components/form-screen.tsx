import { useState, type PropsWithChildren, type ReactNode } from "react";
import { ScrollView, StyleSheet, View, type ScrollViewProps, type StyleProp, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useToastClearance } from "@/lib/toast";
import { colors, space } from "@/theme";
import { KeyboardFrame } from "./keyboard-frame";

type Props = PropsWithChildren<{ footer?: ReactNode; contentStyle?: StyleProp<ViewStyle> }> & Pick<ScrollViewProps, "keyboardDismissMode">;

export function FormScreen({ children, footer, contentStyle, keyboardDismissMode }: Props) {
  const [footerHeight, setFooterHeight] = useState(0);
  useToastClearance(footer ? footerHeight + space.sm : 0);
  return (
    <SafeAreaView style={styles.safe} edges={["bottom"]}>
      <KeyboardFrame>
        <ScrollView
          style={styles.safe}
          contentContainerStyle={[styles.content, contentStyle]}
          contentInsetAdjustmentBehavior="automatic"
          keyboardDismissMode={keyboardDismissMode}
          keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        {footer ? (
          <View style={styles.footer} onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}>
            {footer}
          </View>
        ) : null}
      </KeyboardFrame>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: space.xl, gap: space.lg },
  footer: {
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    paddingBottom: space.lg,
    gap: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
});
