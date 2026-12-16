import { usePathname } from "expo-router";
import { useEffect, type PropsWithChildren } from "react";
import { Modal, Platform, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";
import { dismissQuestion, useQuestionStore } from "@/lib/confirm";
import { colors, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { Button } from "./button";

/** Shows the question `confirm` asks, above every screen, sheet and full-screen map. */
export function QuestionHost() {
  const question = useQuestionStore((s) => s.question);
  const insets = useSafeAreaInsets();
  const pathname = usePathname();

  useEffect(() => dismissQuestion, [pathname]);

  if (!question) return null;
  const { title, message, confirmLabel, cancelLabel, kind, answer } = question;

  return (
    <Layer label={`${title} ${message}`}>
      <Animated.View entering={FadeIn.duration(180)} style={styles.scrim}>
        {/* Not a Pressable: the cancel button already says "no" to the keyboard and to screen readers. */}
        <View style={styles.flex} onStartShouldSetResponder={() => true} onResponderRelease={() => answer(false)} />
      </Animated.View>
      <Animated.View entering={FadeInDown.duration(220)} style={[styles.panel, { paddingBottom: insets.bottom + space.xl }]}>
        <ScrollView style={styles.text} contentContainerStyle={styles.textContent}>
          {/* Takes the first focus on web, so Enter can't confirm before the question is read. */}
          <View tabIndex={-1}>
            <AppText variant="title" accessibilityRole="header">
              {title}
            </AppText>
          </View>
          <AppText tone="mutedInk">{message}</AppText>
        </ScrollView>
        <View style={styles.buttons}>
          <Button kind={kind} label={confirmLabel} onPress={() => answer(true)} />
          <Button kind="secondary" label={cancelLabel} style={styles.cancel} onPress={() => answer(false)} />
        </View>
      </Animated.View>
    </Layer>
  );
}

// iOS can't present a Modal from the root while a native sheet is open, so the question draws in a window overlay there.
function Layer({ label, children }: PropsWithChildren<{ label: string }>) {
  const content = <View style={styles.layer}>{children}</View>;
  if (Platform.OS === "ios") return <FullWindowOverlay>{content}</FullWindowOverlay>;
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent aria-label={label} onRequestClose={dismissQuestion}>
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  layer: { flex: 1, justifyContent: "flex-end" },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  panel: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "80%",
    alignSelf: "center",
    paddingTop: space.xl,
    paddingHorizontal: space.xl,
    gap: space.xl,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.background,
  },
  text: { flexGrow: 0, flexShrink: 1 },
  textContent: { gap: space.xs },
  buttons: { gap: space.sm },
  cancel: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
});
