import { StyleSheet, View } from "react-native";
import Animated, { css, useReducedMotion } from "react-native-reanimated";

const DOTS = [0, 1, 2];

/** Three moving dots for work in progress where there is no room for a skeleton. */
export function Dots({ color, size = 5 }: { color: string; size?: number }) {
  const reduceMotion = useReducedMotion();
  return (
    <View aria-hidden style={styles.row}>
      {DOTS.map((i) => (
        <Animated.View
          key={i}
          style={[
            { width: size, height: size, borderRadius: size / 2, backgroundColor: color },
            !reduceMotion && motion.dot,
            !reduceMotion && { animationDelay: `${i * 150}ms` },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
});

const motion = css.create({
  dot: {
    animationName: {
      "0%": { opacity: 0.35, transform: [{ translateY: 0 }] },
      "30%": { opacity: 1, transform: [{ translateY: -3 }] },
      "60%": { opacity: 0.35, transform: [{ translateY: 0 }] },
      "100%": { opacity: 0.35, transform: [{ translateY: 0 }] },
    },
    animationDuration: "1.1s",
    animationIterationCount: "infinite",
    animationTimingFunction: "ease-in-out",
    animationFillMode: "backwards",
  },
});
