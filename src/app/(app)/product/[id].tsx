import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "convex/react";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { isShopOpen } from "@/convex/lib/hours";
import { MAX_DISH_NOTE, MAX_QUANTITY, priceLine } from "@/convex/lib/pricing";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { PhotoBox } from "@/components/photo-box";
import { Pill } from "@/components/pill";
import { Sheet } from "@/components/sheet";
import { FadeInView, Placeholder, Skeleton, SkeletonLine, useWaited } from "@/components/skeleton";
import { Counter } from "@/components/counter";
import { todayHoursLabel } from "@/components/shop-status";
import { TextField } from "@/components/text-field";
import { Unavailable } from "@/components/unavailable";
import { addToCart } from "@/lib/cart";
import { forgetDish, rememberedDish } from "@/lib/opened-dish";
import { useNow } from "@/lib/use-now";
import { colors, formatPrice, radius, space } from "@/theme";

type Selected = Record<string, string[]>;

export default function Product() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  return <ProductSheet key={id} id={id} from={from} />;
}

function ProductSheet({ id, from }: { id: string; from?: string }) {
  const [opened] = useState(() => rememberedDish(id));
  const live = useQuery(api.catalog.product, { productId: id });
  const data = live === undefined ? opened : live;
  const waited = useWaited(data === undefined);
  const [selected, setSelected] = useState<Selected>({});
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const now = useNow();
  const narrow = useWindowDimensions().width < 360;

  useEffect(forgetDish, []);

  if (data === undefined) {
    return (
      <Sheet
        footer={
          <Placeholder style={[styles.footer, narrow && styles.footerNarrow]}>
            <Skeleton width={112} height={44} radius={radius.pill} />
            <Skeleton height={50} radius={radius.md} style={styles.addButton} />
          </Placeholder>
        }>
        <Placeholder style={styles.content}>
          <View style={styles.header}>
            <Skeleton height={180} radius={radius.lg} />
            <View style={styles.titleRow}>
              <View style={styles.name}>
                <SkeletonLine variant="title" width="80%" />
              </View>
              <SkeletonLine variant="title" width={64} />
            </View>
            <SkeletonLine variant="body" width="85%" />
          </View>
          <View style={styles.group}>
            <SkeletonLine variant="subtitle" width="40%" />
            {[0, 1].map((i) => (
              <Skeleton key={i} height={50} radius={radius.md} />
            ))}
          </View>
          <View style={styles.group}>
            <SkeletonLine variant="caption" width="45%" />
            <Skeleton height={50} radius={radius.md} />
          </View>
        </Placeholder>
      </Sheet>
    );
  }
  if (data === null || !data.product.available) {
    return (
      <Sheet>
        <Unavailable message="المنتج ده مش متاح دلوقتي" />
      </Sheet>
    );
  }

  const { product, shop } = data;
  // Keep only keys that still exist, so an option removed while the sheet is open can't block pricing.
  const selections = product.optionGroups.map((group) => ({
    groupKey: group.key,
    optionKeys: (selected[group.key] ?? []).filter((key) => group.options.some((o) => o.key === key)),
  }));
  const priced = priceLine(product, selections);
  const shopOpen = isShopOpen(shop, now);

  function toggle(group: (typeof product.optionGroups)[number], optionKey: string) {
    setSelected((current) => {
      const keys = current[group.key] ?? [];
      if (group.max === 1) {
        const clearing = group.min === 0 && keys.includes(optionKey);
        return { ...current, [group.key]: clearing ? [] : [optionKey] };
      }
      if (keys.includes(optionKey)) return { ...current, [group.key]: keys.filter((k) => k !== optionKey) };
      if (keys.length >= group.max) return current;
      return { ...current, [group.key]: [...keys, optionKey] };
    });
  }

  function add() {
    if (priced.kind !== "ok") return;
    const added = addToCart({
      shop: { id: shop._id, name: shop.name },
      productId: product._id,
      name: product.name,
      optionsLabel: priced.optionsLabel,
      selections: selections.filter((s) => s.optionKeys.length > 0),
      note: note.trim() || undefined,
      unitPrice: priced.unitPrice,
      quantity,
    });
    if (!added) return;
    if (from === "reorder") router.dismissTo("/cart");
    else if (router.canGoBack()) router.back();
    else router.replace({ pathname: "/shop/[id]", params: { id: shop._id } });
  }

  return (
    <Sheet
      footer={
        shopOpen ? (
          <FadeInView when={waited} style={[styles.footer, narrow && styles.footerNarrow]}>
            <Counter value={quantity} max={MAX_QUANTITY} onChange={setQuantity} />
            <Button
              style={styles.addButton}
              disabled={priced.kind !== "ok"}
              label={
                priced.kind === "ok"
                  ? `${narrow ? "أضف" : "أضف للسلة"} · ${formatPrice(priced.unitPrice * quantity)}`
                  : "اختار المطلوب"
              }
              onPress={add}
            />
          </FadeInView>
        ) : (
          <FadeInView when={waited} style={styles.closedNotice}>
            <AppText variant="subtitle" tone="warningInk">
              {shop.paused
                ? "المحل واقف استقبال طلبات مؤقتاً"
                : `المحل مقفول دلوقتي · مواعيد النهارده ${todayHoursLabel(shop, now)}`}
            </AppText>
          </FadeInView>
        )
      }>
      <FadeInView when={waited} style={styles.content}>
        <View style={styles.header}>
          <PhotoBox imageUrl={product.imageUrl} style={styles.photo} />
          <View style={styles.titleRow}>
            <AppText variant="title" style={styles.name}>
              {product.name}
            </AppText>
            <AppText variant="title" tone="primary">
              {formatPrice(product.price)}
            </AppText>
          </View>
          {product.description ? <AppText tone="muted">{product.description}</AppText> : null}
        </View>

        {product.optionGroups.map((group, index) => {
          const picked = selections[index].optionKeys.length;
          const single = group.max === 1;
          return (
            <View key={group.key} style={styles.group} role={single ? "radiogroup" : "group"} aria-label={group.name}>
              <View style={styles.groupHeader}>
                <AppText variant="subtitle">{group.name}</AppText>
                {group.min === 0 ? (
                  <AppText variant="caption" tone="muted">
                    {groupHint(group)}
                  </AppText>
                ) : picked >= group.min ? (
                  <Pill label="✓ تم" tone="success" />
                ) : (
                  <Pill label={groupHint(group)} tone="primary" />
                )}
              </View>
              {group.options.map((option) => {
                const isOn = (selected[group.key] ?? []).includes(option.key);
                const full = !single && !isOn && picked >= group.max;
                return (
                  <Pressable
                    key={option.key}
                    accessibilityRole={single ? "radio" : "checkbox"}
                    aria-checked={isOn}
                    disabled={full}
                    onPress={() => toggle(group, option.key)}
                    style={({ pressed }) => [styles.option, isOn && styles.optionOn, full && styles.optionOff, pressed && styles.pressed]}>
                    <View style={[styles.mark, single && styles.markRound, isOn && styles.markOn]}>
                      {isOn ? (
                        single ? (
                          <View style={styles.dot} />
                        ) : (
                          <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
                        )
                      ) : null}
                    </View>
                    <AppText style={styles.optionName}>{option.name}</AppText>
                    {option.priceDelta !== 0 ? (
                      <AppText variant="caption" tone="muted">
                        {option.priceDelta > 0 ? "+" : ""}
                        {formatPrice(option.priceDelta)}
                      </AppText>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          );
        })}

        {shopOpen ? (
          <TextField
            label="ملاحظة للصنف (اختياري)"
            placeholder="مثلاً: من غير بصل"
            value={note}
            onChangeText={setNote}
            maxLength={MAX_DISH_NOTE}
          />
        ) : null}
      </FadeInView>
    </Sheet>
  );
}

function groupHint({ min, max }: { min: number; max: number }) {
  if (min === 0) return `اختياري · لحد ${max}`;
  if (min === max) return min === 1 ? "مطلوب" : `مطلوب · اختار ${min}`;
  return `مطلوب · من ${min} لحد ${max}`;
}

const styles = StyleSheet.create({
  content: { gap: space.xl },
  footer: { flexDirection: "row", alignItems: "center", gap: space.md },
  addButton: { flex: 1 },
  footerNarrow: { gap: space.sm },
  closedNotice: {
    flex: 1,
    minHeight: 52,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft,
  },
  header: { gap: space.sm },
  photo: { width: "100%", height: 180, borderRadius: radius.lg },
  titleRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  name: { flex: 1 },
  pressed: { opacity: 0.85 },
  group: { gap: space.sm },
  groupHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optionOff: { opacity: 0.45 },
  optionName: { flex: 1 },
  mark: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.faint,
    alignItems: "center",
    justifyContent: "center",
  },
  markRound: { borderRadius: 11 },
  markOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.onPrimary },
});
