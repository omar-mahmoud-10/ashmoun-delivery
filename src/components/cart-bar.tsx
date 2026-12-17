import { router, usePathname } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef, type RefObject } from "react";
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewProps } from "react-native";
import Animated, { Easing, FadeIn, LayoutAnimationConfig, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cartCount, cartShops, cartSubtotal, pricedLines, useCart, useCartQuote } from "@/lib/cart";
import { useToastClearance } from "@/lib/toast";
import { colors, formatPrice, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { shopCount } from "./price-summary";

const DISH_BELOW_TAP = 128;

type ListAboveCartBarProps = Omit<ScrollViewProps, "onLayout"> & {
  ref?: RefObject<ComponentRef<typeof ScrollView> | null>;
  overSafeArea?: boolean;
};

export function ListAboveCartBar({ ref, overSafeArea = false, contentContainerStyle, onScroll, ...props }: ListAboveCartBarProps) {
  const insets = useSafeAreaInsets();
  const barShown = useCart((s) => s.lines.length > 0);
  const reducedMotion = useReducedMotion();
  const pathname = usePathname();
  const ownRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const list = ref ?? ownRef;
  const frame = useRef<ComponentRef<typeof View>>(null);
  const last = useRef({ top: 0, tapY: 0, tapPath: pathname, barShown });

  useEffect(() => {
    if (pathname !== last.current.tapPath && !pathname.startsWith("/product/")) last.current.tapY = 0;
  }, [pathname]);

  return (
    <View
      ref={frame}
      style={styles.list}
      onStartShouldSetResponderCapture={(event) => {
        if (frame.current) last.current.tapY = event.nativeEvent.pageY - frame.current.getBoundingClientRect().top;
        last.current.tapPath = pathname;
        return false;
      }}>
      <ScrollView
        scrollEventThrottle={16}
        {...props}
        ref={list}
        contentContainerStyle={[contentContainerStyle, { paddingBottom: space.lg + (overSafeArea && !barShown ? insets.bottom : 0) }]}
        onScroll={(event) => {
          last.current.top = event.nativeEvent.contentOffset.y;
          onScroll?.(event);
        }}
        onLayout={(event) => {
          const { top, tapY, barShown: barWasShown } = last.current;
          last.current.barShown = barShown;
          const hidden = tapY + DISH_BELOW_TAP - event.nativeEvent.layout.height;
          if (barShown && !barWasShown && hidden > 0) {
            requestAnimationFrame(() => list.current?.scrollTo({ y: top + hidden, animated: !reducedMotion }));
          }
        }}
      />
    </View>
  );
}

export function CartBar({ overSafeArea = false }: { overSafeArea?: boolean }) {
  const insets = useSafeAreaInsets();
  const bottomInset = overSafeArea ? insets.bottom : 0;
  const [height, setHeight] = useState(0);
  const lines = useCart((s) => s.lines);
  const priced = pricedLines(useCartQuote());
  const shops = cartShops(lines);
  useToastClearance(lines.length > 0 ? height - bottomInset + space.sm : 0);

  return (
    <LayoutAnimationConfig skipEntering>
      {lines.length > 0 ? (
        <Animated.View
          entering={FadeIn.duration(150).easing(Easing.bezier(0.23, 1, 0.32, 1))}
          onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
          style={[styles.dock, { paddingBottom: space.sm + bottomInset }]}>
          <Pressable
            style={({ pressed }) => [styles.bar, pressed && styles.pressed]}
            accessibilityRole="button"
            onPress={() => router.push("/cart")}>
            <View style={styles.count}>
              <AppText variant="subtitle" tone="primary">
                {cartCount(lines)}
              </AppText>
            </View>
            <View style={styles.body}>
              <AppText variant="subtitle" tone="onPrimary">
                عرض السلة
              </AppText>
              <AppText variant="caption" tone="onPrimary" numberOfLines={1}>
                {shops.length === 1
                  ? shops[0].shop.name
                  : `من ${shopCount(shops.length)}${priced?.extraShopsFee ? ` · +${formatPrice(priced.extraShopsFee)} رسوم زيادة` : ""}`}
              </AppText>
            </View>
            <AppText variant="subtitle" tone="onPrimary">
              {formatPrice(priced?.subtotal ?? cartSubtotal(lines))}
            </AppText>
          </Pressable>
        </Animated.View>
      ) : null}
    </LayoutAnimationConfig>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  dock: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { transform: [{ scale: 0.98 }] },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
  },
  count: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1 },
});
