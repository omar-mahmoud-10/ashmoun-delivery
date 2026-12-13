import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useEffectEvent, useRef, useState, type ComponentRef, type PropsWithChildren, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText } from "@/components/app-text";
import { KeyboardFrame } from "@/components/keyboard-frame";
import { useToastClearance } from "@/lib/toast";
import { colors, fonts, radius, space } from "@/theme";

const NEAR_END = 80;

type Props = PropsWithChildren<{
  bar: ReactNode;
  footer: ReactNode;
  /** How many messages the reader has sent. A new one brings them to the end from wherever they had scrolled. */
  ownMessages?: number;
  /** How many messages the other side has sent. A new one shows a button down to it while the reader is further up. */
  otherMessages?: number;
}>;

/** A chat that follows its newest message while the reader is at the end, between a `bar` that never scrolls away and a `footer`. */
export function ChatScreen({ bar, footer, ownMessages = 0, otherMessages = 0, children }: Props) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  useToastClearance(footerHeight + space.sm);
  // Android reports the new size before it resizes the list, so scrolling right away stops at the old end.
  const toEnd = () => requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: false }));
  const [readBeforeLeavingEnd, setReadBeforeLeavingEnd] = useState<number | null>(null);
  const follow = () => {
    if (readBeforeLeavingEnd === null) toEnd();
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
        <View style={styles.grow}>
          <ScrollView
            ref={scroll}
            style={styles.grow}
            contentContainerStyle={[styles.column, styles.content]}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={100}
            onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
              const atEnd = contentSize.height - layoutMeasurement.height - contentOffset.y < NEAR_END;
              setReadBeforeLeavingEnd((read) => (atEnd ? null : (read ?? otherMessages)));
            }}
            onContentSizeChange={follow}
            onLayout={follow}>
            {children}
          </ScrollView>
          {readBeforeLeavingEnd !== null && otherMessages > readBeforeLeavingEnd ? (
            <Pressable accessibilityRole="button" onPress={toEnd} style={({ pressed }) => [styles.newMessage, pressed && styles.pressed]}>
              <Ionicons name="arrow-down" size={18} color={colors.onPrimary} />
              <AppText variant="caption" tone="onPrimary" style={styles.newMessageLabel}>
                رسالة جديدة
              </AppText>
            </Pressable>
          ) : null}
        </View>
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
  newMessage: {
    position: "absolute",
    bottom: space.md,
    alignSelf: "center",
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    boxShadow: "0 4px 14px rgba(60, 30, 10, 0.2)",
  },
  newMessageLabel: { fontFamily: fonts.bold },
  pressed: { opacity: 0.85 },
});
