import { usePathname } from "expo-router";
import { useEffect, type PropsWithChildren } from "react";
import { Keyboard, Modal, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";
import { dismissQuestion, useQuestionStore } from "@/lib/confirm";
import { colors, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { Button } from "./button";
import { webNoOutline } from "./text-field";

const DOUBLE_TAP_MS = 500;

/** Shows the question `confirm` asks, above every screen, sheet and full-screen map. */
export function QuestionHost() {
  const question = useQuestionStore((s) => s.question);
  const insets = useSafeAreaInsets();
  const pathname = usePathname();

  useEffect(() => dismissQuestion, [pathname]);

  useEffect(() => {
    if (question) Keyboard.dismiss();
  }, [question]);

  if (!question) return null;
  const { title, message, confirmLabel, cancelLabel, kind, askedAt, answer } = question;

  return (
    <Layer label={`${title} ${message}`}>
      <View style={styles.scrim} onStartShouldSetResponder={() => true} onResponderRelease={() => answer(false)} />
      <View style={[styles.panel, { paddingBottom: insets.bottom + space.md }]}>
        <ScrollView style={[styles.text, webNoOutline]} contentContainerStyle={styles.textContent}>
          {/* react-native-web's Modal focuses the first focusable view, which would be the confirm button. */}
          <View tabIndex={-1} style={webNoOutline}>
            <AppText variant="title" accessibilityRole="header">
              {title}
            </AppText>
          </View>
          <AppText tone="mutedInk">{message}</AppText>
        </ScrollView>
        <View style={styles.buttons}>
          <Button kind={kind} label={confirmLabel} onPress={() => Date.now() - askedAt > DOUBLE_TAP_MS && answer(true)} />
          <Button kind="neutral" label={cancelLabel} onPress={() => answer(false)} />
        </View>
      </View>
    </Layer>
  );
}

// iOS can't present a Modal from the root while a native sheet is open, so the question draws in a window overlay there.
function Layer({ label, children }: PropsWithChildren<{ label: string }>) {
  const content = <View style={styles.layer}>{children}</View>;
  if (Platform.OS === "ios") return <FullWindowOverlay>{content}</FullWindowOverlay>;
  return (
    <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent aria-label={label} onRequestClose={dismissQuestion}>
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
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
});
