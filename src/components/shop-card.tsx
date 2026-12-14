import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import type { Doc } from "@/convex/_generated/dataModel";
import { useEtaMinutes } from "@/lib/eta";
import { card, colors, formatPrice, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { DishCard, DishCardSkeleton } from "./dish-card";
import { PhotoBox } from "./photo-box";
import { ShopStatusPill, shopState } from "./shop-status";
import { Skeleton } from "./skeleton";

const MAX_DISHES = 6;

type Props = {
  shop: Doc<"shops">;
  now: number;
  /** Dishes to show in a row under the shop, in order; the first six are shown. */
  dishes?: Doc<"products">[];
};

export function ShopCard({ shop, now, dishes = [] }: Props) {
  const open = shopState(shop, now) === "open";
  const etaMinutes = useEtaMinutes(shop.prepMinutes);
  const shown = dishes.slice(0, MAX_DISHES);
  const details = [shop.minOrder ? `أقل طلب ${formatPrice(shop.minOrder)}` : "", shop.description].filter(Boolean).join(" · ");
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push({ pathname: "/shop/[id]", params: { id: shop._id } })}
        style={({ pressed }) => pressed && styles.pressed}>
        <View>
          <PhotoBox
            imageUrl={shop.imageUrl}
            style={[styles.cover, shown.length > 0 && styles.shortCover, !open && styles.dimmed]}
          />
          {open && etaMinutes !== undefined ? (
            <View style={styles.overlay}>
              <View style={styles.time}>
                <Ionicons name="time-outline" size={14} color={colors.ink} />
                <AppText variant="caption" style={styles.timeText}>
                  {etaMinutes} د
                </AppText>
              </View>
            </View>
          ) : null}
        </View>
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <AppText variant="subtitle" numberOfLines={1} style={styles.name}>
              {shop.name}
            </AppText>
            {open ? (
              <>
                <Ionicons name="star" size={14} color={colors.warning} />
                <AppText variant="caption" style={styles.rating}>
                  {shop.rating.toFixed(1)}
                </AppText>
              </>
            ) : (
              <ShopStatusPill shop={shop} now={now} />
            )}
          </View>
          {details ? (
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {details}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      {shown.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dishes}>
          {shown.map((product) => (
            <DishCard key={product._id} product={product} shop={shop} now={now} subtitle="" nameLines={2} style={styles.dish} />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

/** The shape of a `ShopCard` while it loads, with its row of dishes when `dishes` is set. */
export function ShopCardSkeleton({ dishes = false, style }: { dishes?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.card, styles.clipped, style]}>
      <Skeleton height={dishes ? 100 : 150} radius={0} />
      <View style={[styles.body, styles.bodySkeleton]}>
        <Skeleton width="50%" height={18} />
        <Skeleton width="75%" height={14} />
      </View>
      {dishes ? (
        <View style={styles.dishes}>
          {[0, 1, 2].map((i) => (
            <DishCardSkeleton key={i} style={styles.dish} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: card,
  clipped: { overflow: "hidden" },
  pressed: { opacity: 0.9 },
  cover: {
    height: 150,
    borderRadius: 0,
    borderTopLeftRadius: radius.lg - 1,
    borderTopRightRadius: radius.lg - 1,
  },
  shortCover: { height: 100 },
  dimmed: { opacity: 0.45 },
  // react-native-web turns start/end into physical left/right; a full-width row follows RTL on every platform.
  overlay: {
    position: "absolute",
    bottom: space.sm,
    left: space.sm,
    right: space.sm,
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  time: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  timeText: { fontVariant: ["tabular-nums"] },
  body: { paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: space.md, gap: 2 },
  bodySkeleton: { gap: space.sm },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  name: { flex: 1 },
  rating: { fontVariant: ["tabular-nums"] },
  dishes: { flexDirection: "row", gap: space.sm, paddingHorizontal: space.md, paddingBottom: space.md },
  dish: { width: 128 },
});
