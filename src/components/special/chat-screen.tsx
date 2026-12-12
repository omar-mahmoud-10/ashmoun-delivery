import { useRef, useState, type ComponentRef, type PropsWithChildren, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { KeyboardFrame } from "@/components/keyboard-frame";
import { useToastClearance } from "@/lib/toast";
import { colors, space } from "@/theme";

/** A chat held at its newest message, between a `bar` that never scrolls away and a `footer`. */
export function ChatScreen({ bar, footer, children }: PropsWithChildren<{ bar: ReactNode; footer: ReactNode }>) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  useToastClearance(footerHeight + space.sm);
  const toEnd = () => scroll.current?.scrollToEnd({ animated: false });

  return (
    <KeyboardFrame>
      <View style={styles.bar}>{bar}</View>
      <ScrollView
        ref={scroll}
        style={styles.grow}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={toEnd}
        onLayout={toEnd}>
        {children}
      </ScrollView>
      <View onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}>{footer}</View>
    </KeyboardFrame>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  bar: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: "0 4px 10px rgba(60, 30, 10, 0.05)",
    zIndex: 1,
  },
  content: { flexGrow: 1, justifyContent: "flex-end", gap: space.sm, padding: space.lg },
});
