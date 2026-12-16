import { useEffect, useState, type PropsWithChildren } from "react";
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import Animated, { css, useReducedMotion } from "react-native-reanimated";
import { card, colors, radius as radii, space } from "@/theme";
import { textVariants } from "./app-text";

export function Shimmer() {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return null;
  return <Animated.View style={[StyleSheet.absoluteFill, motion.light]} />;
}

const FADE = 250;

type Props = { width?: DimensionValue; height?: DimensionValue; radius?: number; style?: StyleProp<ViewStyle> };

export function Skeleton({ width = "100%", height, radius = radii.sm, style }: Props) {
  return (
    <View aria-hidden style={[styles.block, { width, height, borderRadius: radius }, style]}>
      <Shimmer />
    </View>
  );
}

export function SkeletonLine({ variant = "body", width, style }: { variant?: keyof typeof textVariants; width: DimensionValue; style?: StyleProp<ViewStyle> }) {
  const { fontSize, lineHeight } = textVariants[variant];
  return <Skeleton width={width} height={fontSize} style={[{ marginVertical: (lineHeight - fontSize) / 2 }, style]} />;
}

export function SkeletonRow({ mark = 44, markRadius = radii.md }: { mark?: number; markRadius?: number }) {
  return (
    <View style={styles.row}>
      <Skeleton width={mark} height={mark} radius={markRadius} />
      <View style={styles.lines}>
        <SkeletonLine variant="subtitle" width="60%" />
        <SkeletonLine variant="caption" width="40%" />
      </View>
    </View>
  );
}

export function SkeletonPair({ end = 64, endHeight = 20 }: { end?: number; endHeight?: number }) {
  return (
    <View style={styles.pair}>
      <SkeletonLine variant="subtitle" width="45%" />
      <Skeleton width={end} height={endHeight} />
    </View>
  );
}

export function SkeletonCard({ style, children }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Placeholder({ style, children }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return (
    <Animated.View accessible accessibilityLabel="بيحمل" aria-busy style={[motion.appear, style]}>
      {children}
    </Animated.View>
  );
}

export function useWaited(loading: boolean) {
  const [waited, setWaited] = useState(loading);
  if (loading && !waited) setWaited(true);
  return waited;
}

export function FadeInView({ when, style, children }: PropsWithChildren<{ when: boolean; style?: StyleProp<ViewStyle> }>) {
  const [fading, setFading] = useState(when);

  useEffect(() => {
    if (!fading) return;
    const timer = setTimeout(() => setFading(false), FADE * 2);
    return () => clearTimeout(timer);
  }, [fading]);

  return (
    <Animated.View style={[fading && motion.fadeIn, style ?? styles.fill]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  block: { overflow: "hidden", backgroundColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  pair: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  card: { ...card, gap: space.md, padding: space.lg },
  fill: { flex: 1 },
  lines: { flex: 1 },
});

const motion = css.create({
  light: {
    backgroundImage: "linear-gradient(90deg, rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.45), rgba(255, 255, 255, 0))",
    animationName: { from: { transform: [{ translateX: "100%" }] }, to: { transform: [{ translateX: "-100%" }] } },
    animationDuration: "1.5s",
    animationIterationCount: "infinite",
    animationTimingFunction: "ease-in-out",
  },
  fadeIn: {
    animationName: { from: { opacity: 0 }, to: { opacity: 1 } },
    animationDuration: FADE,
    animationTimingFunction: "ease-out",
  },
  appear: {
    animationName: { from: { opacity: 0 }, to: { opacity: 1 } },
    animationDelay: "200ms",
    animationDuration: "200ms",
    animationFillMode: "backwards",
    animationTimingFunction: "ease-out",
  },
});
