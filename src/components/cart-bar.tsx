import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeInDown, LayoutAnimationConfig } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cartCount, cartShops, cartSubtotal, pricedLines, useCart, useCartQuote } from "@/lib/cart";
import { useToastClearance } from "@/lib/toast";
import { colors, formatPrice, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { shopCount } from "./price-summary";

export const CART_BAR_SPACE = 96;

export function useCartBarSpace() {
  return useCart((s) => (s.lines.length > 0 ? CART_BAR_SPACE : space.lg));
}

export function CartBar({ overSafeArea = false }: { overSafeArea?: boolean }) {
  const insets = useSafeAreaInsets();
  const lines = useCart((s) => s.lines);
  const priced = pricedLines(useCartQuote());
  const shops = cartShops(lines);
  useToastClearance(lines.length > 0 ? CART_BAR_SPACE : 0);

  return (
    <LayoutAnimationConfig skipEntering>
      {lines.length > 0 ? (
        <Animated.View
          entering={FadeInDown.duration(200)}
          style={[styles.place, overSafeArea && { bottom: space.lg + insets.bottom }]}>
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
  place: { position: "absolute", left: space.lg, right: space.lg, bottom: space.lg },
  pressed: { transform: [{ scale: 0.98 }] },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    shadowColor: colors.ink,
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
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
