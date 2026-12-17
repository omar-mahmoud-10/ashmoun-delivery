import { router } from "expo-router";
import { useRef, useState, type ComponentRef, type RefObject } from "react";
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewProps } from "react-native";
import Animated, { FadeInDown, LayoutAnimationConfig, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cartCount, cartShops, cartSubtotal, pricedLines, useCart, useCartQuote } from "@/lib/cart";
import { useToastClearance } from "@/lib/toast";
import { colors, formatPrice, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { shopCount } from "./price-summary";

type ListAboveCartBarProps = Omit<ScrollViewProps, "onLayout" | "onContentSizeChange"> & {
  ref?: RefObject<ComponentRef<typeof ScrollView> | null>;
  overSafeArea?: boolean;
};

export function ListAboveCartBar({ ref, overSafeArea = false, contentContainerStyle, onScroll, ...props }: ListAboveCartBarProps) {
  const insets = useSafeAreaInsets();
  const barShown = useCart((s) => s.lines.length > 0);
  const reducedMotion = useReducedMotion();
  const ownRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const list = ref ?? ownRef;
  const last = useRef({ top: 0, height: 0, contentHeight: 0, barShown });

  return (
    <ScrollView
      {...props}
      ref={list}
      contentContainerStyle={[contentContainerStyle, { paddingBottom: space.lg + (overSafeArea && !barShown ? insets.bottom : 0) }]}
      onScroll={(event) => {
        last.current.top = event.nativeEvent.contentOffset.y;
        onScroll?.(event);
      }}
      onContentSizeChange={(_, contentHeight) => {
        last.current.contentHeight = contentHeight;
      }}
      onLayout={(event) => {
        const { top, height, contentHeight, barShown: barWasShown } = last.current;
        last.current.height = event.nativeEvent.layout.height;
        last.current.barShown = barShown;
        const wasAtEnd = height > 0 && top + height >= contentHeight - space.lg;
        if (barShown && !barWasShown && wasAtEnd) list.current?.scrollToEnd({ animated: !reducedMotion });
      }}
    />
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
          entering={FadeInDown.duration(200)}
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
