import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef, useState, type ComponentRef, type PropsWithChildren, type ReactNode } from "react";
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type KeyboardMetrics } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useToastClearance } from "@/lib/toast";
import { colors, radius, space } from "@/theme";

const web = Platform.OS === "web";
// iOS already pads a fitToContents sheet by the bottom inset, and lifts the sheet above the keyboard when it fits there.
const ios = Platform.OS === "ios";
const android = Platform.OS === "android";

function useKeyboard() {
  const [keyboard, setKeyboard] = useState<KeyboardMetrics | null>(null);
  useEffect(() => {
    if (web) return;
    const shown = Keyboard.addListener("keyboardDidShow", (e) => setKeyboard(e.endCoordinates));
    const hidden = Keyboard.addListener("keyboardDidHide", () => setKeyboard(null));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return keyboard;
}

/**
 * Stack.Screen options for a route that renders <Sheet>. Native platforms use a form sheet
 * sized to its content; Expo Router renders form sheets as full pages on web, so web gets a
 * transparent modal and <Sheet> draws the panel itself.
 */
export const sheetOptions = web
  ? ({ presentation: "transparentModal", headerShown: false, contentStyle: { backgroundColor: "transparent" } } as const)
  : ({
      presentation: "formSheet",
      sheetAllowedDetents: "fitToContents",
      // On Android a resize that starts during the last one's animation leaves the sheet shifted down, its button off screen.
      sheetResizeAnimationEnabled: false,
      sheetGrabberVisible: true,
      sheetCornerRadius: radius.xl,
      headerShown: false,
      contentStyle: { backgroundColor: colors.background },
    } as const);

type Props = PropsWithChildren<{ footer?: ReactNode }>;

export function Sheet({ children, footer }: Props) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboard();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const panelRef = useRef<ComponentRef<typeof View>>(null);
  const keyboardHeight = keyboard?.height ?? 0;
  const [panelHeight, setPanelHeight] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [opener] = useState(() => (web && document.activeElement instanceof HTMLElement ? document.activeElement : null));
  const androidKeyboard = android && panelHeight > 0 ? keyboard : null;
  // react-native-screens lifts an Android sheet by min(room above it, keyboard) minus the nav bar, and doesn't lift it
  // again after the sheet resizes.
  const keyboardInset = androidKeyboard ? height - androidKeyboard.screenY : 0;
  const lift = Math.max(0, Math.min(height - insets.top - panelHeight, keyboardInset) - insets.bottom);
  const footerInset = androidKeyboard ? keyboardInset - lift : insets.bottom;
  const [footerHeight, setFooterHeight] = useState(0);
  useToastClearance(footer ? lift + footerHeight - (ios ? 0 : insets.bottom) + space.sm : 0);

  useEffect(() => {
    if (keyboardHeight > 0) requestAnimationFrame(() => scroll.current?.scrollToEnd());
  }, [keyboardHeight]);

  useEffect(() => {
    if (!web) return;
    const dialog: unknown = panelRef.current;
    if (!(dialog instanceof HTMLElement)) return;
    if (!dialog.contains(document.activeElement)) dialog.focus();
    const onKey = (event: KeyboardEvent) => {
      if ([...document.querySelectorAll('[role="dialog"]')].at(-1) !== dialog) return;
      if (event.key === "Escape") return router.back();
      if (event.key === "Tab") keepFocusInside(dialog, event);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (opener?.isConnected) opener.focus();
    };
  }, [opener]);

  const panel = (
    <View
      ref={panelRef}
      style={[styles.panel, web && styles.webPanel, androidKeyboard && { height: panelHeight }]}
      onLayout={android && !keyboard ? (e) => setPanelHeight(e.nativeEvent.layout.height) : undefined}
      role={web ? "dialog" : undefined}
      aria-modal={web}
      tabIndex={web ? -1 : undefined}>
      {/* react-native-screens stretches a ScrollView it finds on a form sheet's first-subview chain, or
          directly in its safe-area container, to the whole sheet, which puts the footer over the body.
          This first child and the uncollapsed wrapper keep the ScrollView out of both lookups. */}
      <View collapsable={false} style={web && styles.webTop}>
        {web ? (
          <>
            <View style={styles.grabber} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="اقفل"
              onPress={() => router.back()}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <Ionicons name="close" size={22} color={colors.ink} />
            </Pressable>
          </>
        ) : null}
      </View>
      <Body>
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled={!scrolled}
          showsVerticalScrollIndicator={!android || scrolled}
          onScroll={android ? (e) => setScrolled(e.nativeEvent.contentOffset.y >= 2 * ANDROID_OVERFLOW) : undefined}
          onContentSizeChange={() => {
            if (keyboardHeight > 0) scroll.current?.scrollToEnd();
          }}
          style={{ flexGrow: 0, maxHeight: height * 0.7 - (ios ? keyboardHeight : 0) }}
          contentContainerStyle={[styles.content, android && styles.androidContent]}>
          {children}
        </ScrollView>
      </Body>
      <View
        onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
        style={[styles.footer, footer ? styles.footerLine : null, { paddingBottom: (ios ? 0 : footerInset) + space.md }]}>
        {footer}
      </View>
    </View>
  );

  if (!web) return panel;
  return (
    <View style={styles.webRoot}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="اقفل"
        onPress={() => router.back()}
        style={[StyleSheet.absoluteFill, styles.scrim]}
      />
      {panel}
    </View>
  );
}

// An Android ScrollView with nothing to scroll ignores drags, so a short sheet couldn't be pulled closed by its content.
const ANDROID_OVERFLOW = 1;

/**
 * Android's bottom sheet takes any drag that starts outside a nested-scrolling view, and a drag handed up by one moves the
 * sheet as soon as the content reaches its top. So this still outer view keeps the drags inside, and the sheet's own
 * ScrollView hands a drag up only when it starts at the top: scrolling back never closes the sheet, pulling down does.
 */
function Body({ children }: PropsWithChildren) {
  if (!android) {
    return (
      <View collapsable={false} style={styles.body}>
        {children}
      </View>
    );
  }
  return (
    <ScrollView nestedScrollEnabled scrollEnabled={false} style={styles.androidBody} contentContainerStyle={styles.body}>
      {children}
    </ScrollView>
  );
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]';

function keepFocusInside(dialog: HTMLElement, event: KeyboardEvent) {
  const targets = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)];
  const first = targets[0];
  const last = targets.at(-1);
  const current = document.activeElement;
  if (first === undefined || last === undefined) {
    event.preventDefault();
    return;
  }
  const outside = !dialog.contains(current);
  if (event.shiftKey && (current === first || current === dialog || outside)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (current === last || outside)) {
    event.preventDefault();
    first.focus();
  }
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.background },
  webRoot: { flex: 1, justifyContent: "flex-end" },
  scrim: { backgroundColor: colors.scrim },
  webPanel: { width: "100%", maxWidth: 640, alignSelf: "center", borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  webTop: { height: 44, alignItems: "center", justifyContent: "center" },
  grabber: { width: 38, height: 4, borderRadius: 2, backgroundColor: colors.border },
  close: { position: "absolute", start: space.sm, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.6 },
  body: { flexShrink: 1 },
  androidBody: { flexGrow: 0, flexShrink: 1 },
  content: { padding: space.xl, paddingTop: space.lg, gap: space.xl },
  androidContent: { marginBottom: -ANDROID_OVERFLOW },
  footer: { paddingHorizontal: space.xl, paddingTop: space.md, gap: space.sm },
  footerLine: { borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background },
});
