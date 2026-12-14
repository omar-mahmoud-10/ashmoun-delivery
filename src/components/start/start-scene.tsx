import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { css, FadeIn, useReducedMotion } from "react-native-reanimated";
import { AppText } from "@/components/app-text";
import { RIDE_SPEED, Rider } from "@/components/start/rider";
import { Clouds, Ground, Skyline, Street } from "@/components/start/town";
import { colors, fonts } from "@/theme";

const DESIGN_WIDTH = 390;
const MAX_WIDTH = 480;
const RIDER_SCALE = 1.36;

/** The rider going through town while the app starts. When `leaving`, the rider rides off and the town fades. */
export function StartScene({ leaving }: { leaving: boolean }) {
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const unit = Math.min(width, MAX_WIDTH) / DESIGN_WIDTH;
  const speed = RIDE_SPEED * RIDER_SCALE;

  return (
    <Animated.View
      accessible
      accessibilityLabel="توصيل بركة السبع، بيحمل"
      aria-busy={!leaving}
      aria-hidden={leaving}
      pointerEvents="none"
      entering={FadeIn.duration(200)}
      style={styles.scene}>
      <Animated.View style={[styles.town, motion.fade, leaving && styles.gone]}>
        <View style={styles.ground}>
          <View style={[styles.sun, { top: -336 * unit, width: 92 * unit, height: 92 * unit, borderRadius: 46 * unit, marginLeft: -46 * unit }]} />
          <Clouds unit={unit} speed={speed} />
          <Skyline unit={unit} speed={speed} />
          <Street unit={unit} speed={speed} />
          <Ground unit={unit} speed={speed} />
          <View style={[styles.title, { top: 66 * unit }]}>
            <AppText allowFontScaling={false} style={{ fontFamily: fonts.black, fontSize: 30 * unit, lineHeight: 50 * unit }}>
              توصيل بركة السبع
            </AppText>
            <AppText allowFontScaling={false} tone="muted" style={{ fontFamily: fonts.semibold, fontSize: 15 * unit, lineHeight: 26 * unit }}>
              من محلات البلد لحد باب البيت
            </AppText>
          </View>
        </View>
      </Animated.View>
      <Animated.View style={[styles.ground, reduceMotion ? motion.fade : motion.ride, leaving && (reduceMotion ? styles.gone : styles.away)]}>
        <View style={styles.rider}>
          <Rider unit={unit * RIDER_SCALE} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scene: { ...StyleSheet.absoluteFill, overflow: "hidden", ...Platform.select({ native: { direction: "ltr" } }) },
  town: { ...StyleSheet.absoluteFill, backgroundColor: colors.background },
  ground: { position: "absolute", top: "65%", left: 0, right: 0 },
  sun: { position: "absolute", left: "23.6%", backgroundColor: colors.primarySoft },
  title: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  rider: { position: "absolute", left: "52.8%" },
  gone: { opacity: 0 },
  away: { transform: [{ translateX: "-100%" }] },
});

const motion = css.create({
  fade: { opacity: 1, transitionProperty: "opacity", transitionDelay: "60ms", transitionDuration: "300ms", transitionTimingFunction: "ease-out" },
  ride: {
    transform: [{ translateX: "0%" }],
    transitionProperty: "transform",
    transitionDuration: "430ms",
    transitionTimingFunction: "ease-in",
  },
});
