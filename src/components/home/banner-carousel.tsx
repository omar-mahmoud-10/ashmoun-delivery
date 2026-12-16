import type { FunctionReturnType } from "convex/server";
import { router, useIsFocused } from "expo-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AccessibilityInfo, Platform, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, useWindowDimensions, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import type { api } from "@/convex/_generated/api";
import { PhotoBox } from "@/components/photo-box";
import { Skeleton } from "@/components/skeleton";
import { radius, space } from "@/theme";

type Banner = FunctionReturnType<typeof api.home.home>["banners"][number];

const WEB = Platform.OS === "web";
const MAX_WIDTH = 520;
const GAP = 6;
const CLONES = 2;
const ADVANCE_MS = 4000;
const SETTLE_MS = 100;

function open({ link }: Banner) {
  switch (link.kind) {
    case "shop":
      return router.push({ pathname: "/shop/[id]", params: { id: link.shopId } });
    case "section":
      return router.push({ pathname: "/home-section/[id]", params: { id: link.sectionId } });
    case "none":
      return;
    default: {
      const _exhaustive: never = link;
      return _exhaustive;
    }
  }
}

export function BannerCarousel({ banners }: { banners: Banner[] }) {
  const window = useWindowDimensions();
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const scroller = useRef<ScrollViewInstance>(null);
  const settling = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [measured, setMeasured] = useState<number | null>(null);
  const [shown, setShown] = useState(0);
  const [held, setHeld] = useState(false);

  if (held && !focused) setHeld(false);

  const count = banners.length;
  const loops = count > 1;
  const width = measured ?? window.width;
  const slideWidth = Math.min(MAX_WIDTH, width - space.lg * 2);
  const interval = slideWidth + GAP;
  const inset = (width - slideWidth) / 2;

  // Slots run left to right with the first banner rightmost, so every platform counts the offset from the left.
  const lastSlot = count - 1 + (loops ? CLONES : 0);
  const bannerAt = (slot: number) => (((lastSlot - slot) % count) + count) % count;
  const slots = Array.from({ length: loops ? count + CLONES * 2 : count }, (_, i) => i).reverse();
  const slot = lastSlot - (shown % Math.max(count, 1));
  const advancing = loops && focused && !held && !reduceMotion;

  useLayoutEffect(() => {
    scroller.current?.scrollTo({ x: slot * interval, animated: false });
  }, [slot, interval, count]);

  useEffect(() => {
    if (!advancing) return;
    const timer = setInterval(async () => {
      if (!WEB && (await AccessibilityInfo.isScreenReaderEnabled())) return;
      scroller.current?.scrollTo({ x: (slot - 1) * interval, animated: true });
    }, ADVANCE_MS);
    return () => clearInterval(timer);
  }, [advancing, slot, interval]);

  useEffect(() => () => clearTimeout(settling.current), []);

  if (count === 0) return null;

  const settle = (offset: number) => {
    const reached = Math.round(offset / interval);
    if (Math.abs(offset - reached * interval) < 2) setShown(bannerAt(reached));
  };

  return (
    <ScrollView
      key={count}
      ref={scroller}
      horizontal
      scrollEnabled={WEB || loops}
      showsHorizontalScrollIndicator={false}
      pagingEnabled={WEB}
      snapToOffsets={slots.map((_, s) => s * interval)}
      decelerationRate="fast"
      disableIntervalMomentum
      scrollEventThrottle={16}
      onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}
      onScroll={(e) => {
        const offset = e.nativeEvent.contentOffset.x;
        clearTimeout(settling.current);
        settling.current = setTimeout(() => settle(offset), SETTLE_MS);
      }}
      onTouchStart={() => setHeld(true)}
      onTouchEnd={() => setHeld(false)}
      onTouchCancel={() => setHeld(false)}
      onScrollBeginDrag={() => setHeld(true)}
      onScrollEndDrag={() => setHeld(false)}
      contentContainerStyle={[styles.slides, { paddingRight: width - interval }]}
      {...(WEB && { dir: "ltr" })}
      style={[styles.scroller, !WEB && styles.leftToRight]}>
      {slots.map((s) => {
        const index = bannerAt(s);
        const banner = banners[index];
        if (banner === undefined) return null;
        const clone = s < lastSlot - count + 1 || s > lastSlot;
        return (
          <View key={s} aria-hidden={clone} pointerEvents="box-none" style={{ width: interval }}>
            <Pressable
              accessibilityRole={banner.link.kind === "none" ? "image" : "link"}
              accessibilityLabel={`عرض ${index + 1} من ${count}`}
              disabled={banner.link.kind === "none"}
              tabIndex={clone ? -1 : undefined}
              onFocus={(e) => {
                setHeld(true);
                if (WEB && (e.target as unknown as Element).matches(":focus-visible")) {
                  requestAnimationFrame(() => scroller.current?.scrollTo({ x: s * interval, animated: false }));
                }
              }}
              onBlur={() => setHeld(false)}
              onHoverIn={() => setHeld(true)}
              onHoverOut={() => setHeld(false)}
              onPress={() => open(banner)}
              style={({ pressed }) => [styles.slide, { width: slideWidth, left: inset }, pressed && styles.pressed]}>
              <PhotoBox imageUrl={banner.imageUrl} style={styles.photo} />
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

export function BannerCarouselSkeleton() {
  return (
    <View style={styles.skeleton}>
      <Skeleton radius={0} style={[styles.sliceSkeleton, styles.previousSkeleton]} />
      <Skeleton radius={radius.lg} style={styles.slideSkeleton} />
      <Skeleton radius={0} style={[styles.sliceSkeleton, styles.nextSkeleton]} />
    </View>
  );
}

const styles = StyleSheet.create({
  scroller: { marginHorizontal: -space.lg },
  leftToRight: { direction: "ltr" },
  slides: { flexDirection: "row-reverse" },
  slide: { aspectRatio: 2, borderRadius: radius.lg, overflow: "hidden" },
  photo: { ...StyleSheet.absoluteFill, borderRadius: 0 },
  pressed: { opacity: 0.9 },
  skeleton: { flexDirection: "row", gap: GAP, marginHorizontal: -space.lg },
  sliceSkeleton: { width: space.lg - GAP, flexGrow: 1 },
  previousSkeleton: { borderTopEndRadius: radius.lg, borderBottomEndRadius: radius.lg },
  nextSkeleton: { borderTopStartRadius: radius.lg, borderBottomStartRadius: radius.lg },
  slideSkeleton: { width: MAX_WIDTH, flexShrink: 1, aspectRatio: 2 },
});
