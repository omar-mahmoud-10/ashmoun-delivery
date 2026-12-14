import type { PropsWithChildren } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useReducedMotion, type CSSAnimationProperties } from "react-native-reanimated";
import Svg from "react-native-svg";

type ArtProps = PropsWithChildren<{ unit: number; box: readonly [x: number, y: number, width: number, height: number]; offset?: number }>;

/** Still artwork, drawn at its real size and placed by its own coordinates. */
export function Art({ unit, box: [x, y, width, height], offset = 0, children }: ArtProps) {
  return (
    <View style={[styles.at, { left: (x + offset) * unit, top: y * unit }]}>
      <Svg width={width * unit} height={height * unit} viewBox={`${x} ${y} ${width} ${height}`}>
        {children}
      </Svg>
    </View>
  );
}

type MovingProps = PropsWithChildren<{ motion: CSSAnimationProperties; style?: StyleProp<ViewStyle> }>;

/** Repeats a movement, or stays in its resting style when the phone asks for less motion. */
export function Moving({ motion, style, children }: MovingProps) {
  const reduceMotion = useReducedMotion();
  return <Animated.View style={[styles.at, style, !reduceMotion && motion]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({ at: { position: "absolute", left: 0, top: 0 } });
