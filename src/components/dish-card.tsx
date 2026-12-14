import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { LayoutAnimationConfig, ZoomIn } from "react-native-reanimated";
import type { Doc } from "@/convex/_generated/dataModel";
import { isShopOpen } from "@/convex/lib/hours";
import { MAX_QUANTITY } from "@/convex/lib/pricing";
import { addToCart, useCart, usePlainLine } from "@/lib/cart";
import { rememberDish, type DishShop } from "@/lib/opened-dish";
import { colors, formatPrice, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { Counter } from "./counter";
import { PhotoBox } from "./photo-box";
import { Pill } from "./pill";
import { Skeleton, SkeletonLine } from "./skeleton";

type Props = {
  product: Doc<"products">;
  shop: DishShop;
  now: number;
  /** Second line under the name; the dish description when left out. */
  subtitle?: string;
  showClosed?: boolean;
  /** Tapping the photo or name. Opens the dish sheet when left out. */
  onOpen?: () => void;
  highlighted?: boolean;
  /** Lines the name may wrap to; the name keeps that height so cards in a row line up. */
  nameLines?: number;
  style?: StyleProp<ViewStyle>;
};

const NAME_LINE_HEIGHT = 26;

function fromPrice({ price, optionGroups }: Doc<"products">) {
  return optionGroups.reduce((total, group) => {
    const deltas = group.options.map((o) => o.priceDelta).sort((a, b) => a - b);
    const picked = deltas.filter((delta, i) => i < group.min || (delta < 0 && i < group.max));
    return total + picked.reduce((a, b) => a + b, 0);
  }, price);
}

export function priceLabel(product: Doc<"products">) {
  return product.optionGroups.length > 0 ? `من ${formatPrice(fromPrice(product))}` : formatPrice(product.price);
}

/** Splits dishes into rows of two for the photo grid; a row's second cell is missing at an odd end. */
export function pairs<T>(items: T[]) {
  const rows: [T, ...T[]][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push([items[i], ...items.slice(i + 1, i + 2)]);
  return rows;
}

function openSheet(product: Doc<"products">, shop: DishShop) {
  rememberDish({ product, shop });
  router.push({ pathname: "/product/[id]", params: { id: product._id } });
}

type ActionProps = { product: Doc<"products">; shop: DishShop; now: number; showClosed?: boolean; onPhoto?: boolean };

/** The dish's add button, its counter once it is in the cart, or why it can't be added. */
export function DishAction({ product, shop, now, showClosed = false, onPhoto = false }: ActionProps) {
  const line = usePlainLine(product._id);
  const setQuantity = useCart((s) => s.setQuantity);
  const hasOptions = product.optionGroups.length > 0;
  const orderable = product.available && isShopOpen(shop, now);

  function add() {
    if (hasOptions) return openSheet(product, shop);
    addToCart({
      shop: { id: shop._id, name: shop.name },
      productId: product._id,
      name: product.name,
      optionsLabel: "",
      selections: [],
      unitPrice: product.price,
      quantity: 1,
    });
  }

  return (
    <LayoutAnimationConfig skipEntering>
      {!product.available ? (
        <View style={styles.soldOut}>
          <Pill label="خلص النهارده" tone="muted" onSurface={onPhoto} />
        </View>
      ) : showClosed && !orderable ? (
        <View style={styles.soldOut}>
          <Pill label="مقفول دلوقتي" tone="muted" onSurface={onPhoto} />
        </View>
      ) : line && !hasOptions && orderable ? (
        <Animated.View entering={ZoomIn.duration(160)}>
          <Counter
            value={line.quantity}
            max={MAX_QUANTITY}
            removable
            onPhoto={onPhoto}
            onChange={(next) => setQuantity(line.key, next)}
          />
        </Animated.View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`ضيف ${product.name}، ${priceLabel(product)}`}
          accessibilityState={{ disabled: !orderable }}
          disabled={!orderable}
          onPress={add}
          style={({ pressed }) => [styles.addTarget, pressed && styles.addPressed]}>
          <View style={[styles.add, !onPhoto && styles.addInline, !orderable && styles.addDisabled]}>
            <Ionicons name="add" size={22} color={orderable ? colors.primary : colors.faint} />
          </View>
        </Pressable>
      )}
    </LayoutAnimationConfig>
  );
}

export function DishCard({ product, shop, now, subtitle, showClosed = false, onOpen, highlighted = false, nameLines = 1, style }: Props) {
  return (
    <View style={[styles.card, highlighted && styles.highlighted, style]}>
      <View>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={product.name}
          disabled={onOpen === undefined && !product.available}
          onPress={onOpen ?? (() => openSheet(product, shop))}
          style={({ pressed }) => [styles.top, pressed && styles.pressed]}>
          <PhotoBox
            imageUrl={product.imageUrl}
            style={[styles.photo, !product.available && styles.dimmed]}
          />
          <AppText
            variant="subtitle"
            numberOfLines={nameLines}
            tone={product.available ? "ink" : "muted"}
            style={{ minHeight: NAME_LINE_HEIGHT * nameLines }}>
            {product.name}
          </AppText>
          {(subtitle ?? product.description) ? (
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {subtitle ?? product.description}
            </AppText>
          ) : null}
        </Pressable>
        <View style={styles.overPhoto}>
          <DishAction product={product} shop={shop} now={now} showClosed={showClosed} onPhoto />
        </View>
      </View>
      <AppText variant="subtitle" tone={product.available ? "primary" : "muted"}>
        {priceLabel(product)}
      </AppText>
    </View>
  );
}

export function DishCardSkeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.card, style]}>
      <View style={styles.top}>
        <Skeleton radius={radius.md} style={styles.photo} />
        <SkeletonLine variant="subtitle" width="80%" />
        <SkeletonLine variant="caption" width="55%" />
      </View>
      <SkeletonLine variant="subtitle" width={64} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.xs },
  highlighted: {
    padding: space.xs,
    margin: -space.xs - 2,
    borderRadius: radius.md + space.xs,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  top: { gap: 2 },
  pressed: { opacity: 0.85 },
  photo: { width: "100%", aspectRatio: 4 / 3, marginBottom: space.xs },
  dimmed: { opacity: 0.45 },
  overPhoto: {
    position: "absolute",
    top: 0,
    start: 0,
    end: 0,
    aspectRatio: 4 / 3,
    padding: space.xs,
    alignItems: "flex-end",
    justifyContent: "flex-end",
    pointerEvents: "box-none",
  },
  soldOut: { margin: space.xs, pointerEvents: "none" },
  addTarget: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  addPressed: { transform: [{ scale: 0.92 }] },
  add: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    boxShadow: "0 2px 8px rgba(40, 20, 5, 0.22)",
  },
  addInline: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.primarySoft, boxShadow: "none" },
  addDisabled: { boxShadow: "none", backgroundColor: colors.border },
});
