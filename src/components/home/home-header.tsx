import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import { router, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { css } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { api } from "@/convex/_generated/api";
import { AppText } from "@/components/app-text";
import { DELIVERY_CITY, SUPPORT_PHONE } from "@/constants";
import { colors, fonts, radius, space } from "@/theme";

export function HomeStatusBar() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  return (
    <View style={[styles.statusBar, { height: insets.top }]}>
      {focused ? <StatusBar style="light" /> : null}
    </View>
  );
}

export function HomeHeader() {
  const focused = useIsFocused();
  const { isAuthenticated } = useConvexAuth();
  const categories = useQuery(api.catalog.categories);
  const addresses = useQuery(api.addresses.mine, isAuthenticated ? {} : "skip");
  const address = addresses?.[0];

  const [label, place] = address ? ["التوصيل إلى", address.street] : ["بنوصل داخل", DELIVERY_CITY];

  return (
    <View>
      <View style={styles.overscroll} />
      <View style={styles.header}>
        <View style={styles.topRow}>
          <Pressable
            accessibilityRole={isAuthenticated ? "button" : "text"}
            accessibilityHint={isAuthenticated ? "يفتح عناوينك" : undefined}
            disabled={!isAuthenticated}
            onPress={() => router.push("/addresses")}
            style={({ pressed }) => [styles.address, pressed && styles.pressed]}>
            <AppText variant="caption" tone="onPrimary" style={styles.label}>
              {label}
            </AppText>
            <View style={styles.placeRow}>
              <AppText tone="onPrimary" numberOfLines={1} style={styles.place}>
                {place}
              </AppText>
              {isAuthenticated ? <Ionicons name="chevron-down" size={16} color={colors.onPrimary} /> : null}
            </View>
          </Pressable>
          {SUPPORT_PHONE ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="محتاج مساعدة؟"
              onPress={() => router.push("/help")}
              style={({ pressed }) => [styles.help, pressed && styles.pressed]}>
              <HeadsetIcon />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="دور على أكلة أو محل"
          onPress={() => router.navigate({ pathname: "/search", params: { focus: String(Date.now()) } })}
          style={({ pressed }) => [styles.search, pressed && styles.pressed]}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <SearchHint running={focused} words={categories?.map(({ name }) => name) ?? []} />
        </Pressable>
      </View>
      <Wave />
    </View>
  );
}

function useReduceMotion() {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => subscription.remove();
  }, []);
  return reduceMotion;
}

function SearchHint({ running, words }: { running: boolean; words: string[] }) {
  const reduceMotion = useReduceMotion();
  const { fontScale } = useWindowDimensions();
  const [typed, setTyped] = useState({ word: 0, length: 0, deleting: false });
  const word = words[typed.word % words.length] ?? "";
  const holding = !typed.deleting && typed.length >= word.length;
  const still = reduceMotion || word === "";

  useEffect(() => {
    if (!running || still) return;
    const empty = typed.deleting && typed.length === 0;
    const next = holding
      ? { ...typed, deleting: true }
      : empty
        ? { word: (typed.word + 1) % words.length, length: 0, deleting: false }
        : { ...typed, length: typed.length + (typed.deleting ? -1 : 1) };
    const delay = holding ? 1400 : empty ? 250 : typed.deleting ? 55 : 110;
    const timer = setTimeout(() => setTyped(next), delay);
    return () => clearTimeout(timer);
  }, [running, still, typed, holding, words.length]);

  if (still) return <AppText tone="muted">دور على أكلة أو محل</AppText>;
  return (
    <View style={styles.hint} aria-hidden>
      <AppText tone="muted">
        دور على <AppText style={styles.word}>{word.slice(0, typed.length)}</AppText>
      </AppText>
      <Animated.View
        style={[caret.bar, { height: 18 * fontScale }, holding && caret.blink, { animationPlayState: running ? "running" : "paused" }]}
      />
    </View>
  );
}

function HeadsetIcon() {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Path
        d="M12 1c-4.97 0-9 4.03-9 9v7c0 1.66 1.34 3 3 3h3v-8H5v-2c0-3.87 3.13-7 7-7s7 3.13 7 7v2h-4v8h4v1h-7v2h6c1.66 0 3-1.34 3-3V10c0-4.97-4.03-9-9-9z"
        fill={colors.onPrimary}
      />
    </Svg>
  );
}

function Wave() {
  return (
    <Svg width="100%" height={5} viewBox="0 0 100 5" preserveAspectRatio="none" style={styles.wave}>
      <Path
        d="M0 0 H100 C96 0 95 2.6 92 2.6 C88 2.6 82 0 78 0 C73 0 70 3.5 65 3.5 C59 3.5 55 0.9 50 0.9 C44 0.9 42 4.4 36 4.4 C29 4.4 23 0.5 18 0.5 C14 0.5 13 3.1 10 3.1 C6 3.1 3 0 0 0 Z"
        fill={colors.primary}
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  statusBar: { backgroundColor: colors.primary },
  overscroll: { position: "absolute", left: 0, right: 0, bottom: "100%", height: 1000, backgroundColor: colors.primary },
  header: { backgroundColor: colors.primary, paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md, gap: space.sm },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  address: { minHeight: 44, justifyContent: "center", flexShrink: 1 },
  help: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primaryInk,
  },
  label: { fontSize: 12, lineHeight: 16, opacity: 0.82 },
  placeRow: { flexDirection: "row", alignItems: "center", gap: space.xs },
  place: { flexShrink: 1, fontFamily: fonts.bold },
  pressed: { opacity: 0.85 },
  search: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  hint: { flexDirection: "row", alignItems: "center", gap: 1 },
  word: { fontFamily: fonts.semibold },
  wave: { marginTop: -1 },
});

const caret = css.create({
  bar: { width: 2, borderRadius: 1, backgroundColor: colors.primary },
  blink: {
    animationName: { "0%": { opacity: 1 }, "50%": { opacity: 1 }, "51%": { opacity: 0 }, "100%": { opacity: 0 } },
    animationDuration: "1s",
    animationIterationCount: "infinite",
    animationTimingFunction: "linear",
  },
});
