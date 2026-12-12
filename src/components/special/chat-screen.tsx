import { useEffect, useEffectEvent, useRef, useState, type ComponentRef, type PropsWithChildren, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardFrame } from "@/components/keyboard-frame";
import { useToastClearance } from "@/lib/toast";
import { colors, space } from "@/theme";

const NEAR_END = 80;

type Props = PropsWithChildren<{
  bar: ReactNode;
  footer: ReactNode;
  /** How many messages the reader has sent. A new one brings them to the end from wherever they had scrolled. */
  ownMessages?: number;
}>;

/** A chat that follows its newest message while the reader is at the end, between a `bar` that never scrolls away and a `footer`. */
export function ChatScreen({ bar, footer, ownMessages = 0, children }: Props) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  useToastClearance(footerHeight + space.sm);
  // Android reports the new size before it resizes the list, so scrolling right away stops at the old end.
  const toEnd = () => requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: false }));
  const atEnd = useRef(true);
  const follow = () => {
    if (atEnd.current) toEnd();
  };
  const showOwn = useEffectEvent(toEnd);
  useEffect(() => {
    showOwn();
  }, [ownMessages]);

  return (
    <SafeAreaView style={styles.grow} edges={["bottom"]}>
      <KeyboardFrame>
        <View style={styles.bar}>
          <View style={[styles.column, styles.barContent]}>{bar}</View>
        </View>
        <ScrollView
          ref={scroll}
          style={styles.grow}
          contentContainerStyle={[styles.column, styles.content]}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={100}
          onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
            atEnd.current = contentSize.height - layoutMeasurement.height - contentOffset.y < NEAR_END;
          }}
          onContentSizeChange={follow}
          onLayout={follow}>
          {children}
        </ScrollView>
        <View style={styles.footer} onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}>
          <View style={styles.column}>{footer}</View>
        </View>
      </KeyboardFrame>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  column: { width: "100%", maxWidth: 760, alignSelf: "center" },
  bar: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: "0 4px 10px rgba(60, 30, 10, 0.05)",
    zIndex: 1,
  },
  barContent: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.md },
  footer: { borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  content: { gap: space.sm, padding: space.lg },
});
