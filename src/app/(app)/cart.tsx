import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "convex/react";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/convex/_generated/api";
import { MAX_QUANTITY } from "@/convex/lib/pricing";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { Counter } from "@/components/counter";
import { DishCard } from "@/components/dish-card";
import { DishNote } from "@/components/dish-note";
import { PhotoBox } from "@/components/photo-box";
import { PriceSummary } from "@/components/price-summary";
import { cartProblem, cartShops, pricedLines, shopUnavailable, useCart, useCartQuote, type CartShop } from "@/lib/cart";
import { isPending, NOT_ARRIVED, STILL_CHECKING, useOrderAttempts } from "@/lib/order-attempt";
import { useToastClearance } from "@/lib/toast";
import { useNow } from "@/lib/use-now";
import { colors, fonts, formatPrice, space } from "@/theme";

const UPSELL_COUNT = 6;

export default function Cart() {
  const lines = useCart((s) => s.lines);
  const quote = useCartQuote();
  const attempt = useOrderAttempts((s) => s.cart);
  const pending = isPending(attempt);
  const now = useNow();
  const [footerHeight, setFooterHeight] = useState(0);
  const [inCartOnOpen] = useState(() => new Set(lines.map((l) => l.productId)));
  const lastShop = lines.at(-1)?.shop;
  useToastClearance(lastShop ? footerHeight : 0);

  if (!lastShop) {
    return (
      <View style={styles.empty}>
        <Stack.Screen options={{ title: "السلة" }} />
        <View style={styles.emptyCircle}>
          <Ionicons name="cart" size={56} color={colors.primary} />
        </View>
        <AppText variant="title">السلة فاضية</AppText>
        <AppText tone="muted">اختار محل وضيف اللي نفسك فيه.</AppText>
        <Button kind="secondary" label="تصفح المحلات" style={styles.emptyButton} onPress={() => router.dismissTo("/")} />
      </View>
    );
  }

  const priced = pricedLines(quote);
  const badLines = new Map(quote?.kind === "invalid" ? quote.badLines?.map((l) => [l.index, l.label]) : []);
  const problem = badLines.size > 1 ? "شيل الأصناف المعلّمة وكمل" : cartProblem(quote, now);
  const danger = problem ?? (attempt?.state === "missing" ? NOT_ARRIVED : null);

  return (
    <SafeAreaView style={styles.screen} edges={["bottom"]}>
      <Stack.Screen options={{ title: "السلة" }} />
      <ScrollView contentContainerStyle={styles.content}>
        {cartShops(lines).map((group) => (
          <ShopLines key={group.shop.id} {...group} priced={priced} badLines={badLines} now={now} />
        ))}
        <Upsell shop={lastShop} now={now} inCartOnOpen={inCartOnOpen} />
        <PriceSummary
          subtotal={priced?.subtotal}
          deliveryFee={priced?.deliveryFee}
          extraShops={priced ? { count: priced.shops.length - 1, fee: priced.extraShopsFee } : undefined}
        />
      </ScrollView>
      <View style={styles.footer} onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}>
        {pending ? (
          <AppText tone="mutedInk">{STILL_CHECKING}</AppText>
        ) : danger ? (
          <AppText tone="danger">{danger}</AppText>
        ) : null}
        <Button
          label={priced ? `إتمام الطلب · ${formatPrice(priced.total)}` : "إتمام الطلب"}
          disabled={!priced || problem !== null || pending}
          onPress={() => router.push("/checkout")}
        />
      </View>
    </SafeAreaView>
  );
}

type ShopGroup = ReturnType<typeof cartShops>[number];

type ShopLinesProps = ShopGroup & {
  priced: ReturnType<typeof pricedLines>;
  badLines: Map<number, string>;
  now: number;
};

function ShopLines({ shop, lines, priced, badLines, now }: ShopLinesProps) {
  const setQuantity = useCart((s) => s.setQuantity);
  const openShop = () => router.dismissTo({ pathname: "/shop/[id]", params: { id: shop.id } });
  const quoted = priced?.shops.find((s) => s.id === shop.id);
  const unavailable = quoted ? shopUnavailable(quoted, now) : null;

  return (
    <View style={styles.group}>
      <View style={styles.shopRow}>
        <View style={styles.shopName}>
          <AppText variant="subtitle" numberOfLines={1}>
            {shop.name}
          </AppText>
          {unavailable ? (
            <AppText variant="caption" tone="danger">
              {unavailable}
            </AppText>
          ) : null}
        </View>
        {unavailable ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => lines.forEach(({ line }) => setQuantity(line.key, 0))}
            hitSlop={8}
            style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
            <AppText variant="caption" tone="danger" style={styles.bold}>
              شيل المحل
            </AppText>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="link" onPress={openShop} hitSlop={8} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
            <AppText variant="caption" tone="primaryInk" style={styles.bold}>
              + ضيف أصناف
            </AppText>
          </Pressable>
        )}
      </View>
      {lines.map(({ line, quoteIndex }, index) => {
        const bad = badLines.get(quoteIndex);
        return (
          <View key={line.key} style={[styles.line, index > 0 && styles.lineDivider]}>
            <PhotoBox imageUrl={priced?.imageUrls[quoteIndex] ?? undefined} size={64} style={bad && styles.dimmed} />
            <View style={styles.lineBody}>
              <AppText variant="subtitle" tone={bad ? "muted" : "ink"} numberOfLines={2}>
                {line.name}
              </AppText>
              {line.optionsLabel ? (
                <AppText variant="caption" tone="muted">
                  {line.optionsLabel}
                </AppText>
              ) : null}
              <DishNote note={line.note} />
              <AppText variant="caption" tone={bad ? "danger" : "primaryInk"} style={styles.bold}>
                {bad ?? formatPrice((priced?.unitPrices[quoteIndex] ?? line.unitPrice) * line.quantity)}
              </AppText>
            </View>
            {bad ? (
              <Button kind="danger" size="compact" label="شيله" accessibilityLabel={`شيل ${line.name}`} onPress={() => setQuantity(line.key, 0)} />
            ) : (
              <Counter value={line.quantity} max={MAX_QUANTITY} removable onChange={(next) => setQuantity(line.key, next)} />
            )}
          </View>
        );
      })}
    </View>
  );
}

function Upsell({ shop, now, inCartOnOpen }: { shop: CartShop; now: number; inCartOnOpen: Set<string> }) {
  const menu = useQuery(api.catalog.shop, { shopId: shop.id });
  const upsell = (menu?.sections.flatMap((s) => s.products) ?? [])
    .filter((p) => p.available && !inCartOnOpen.has(p._id))
    .sort((a, b) => Number(a.optionGroups.length > 0) - Number(b.optionGroups.length > 0))
    .slice(0, UPSELL_COUNT);
  if (!menu || upsell.length === 0) return null;

  return (
    <View style={styles.upsell}>
      <AppText variant="title" numberOfLines={1}>
        ضيف من {shop.name}
      </AppText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.upsellRow}>
        {upsell.map((product) => (
          <DishCard key={product._id} product={product} shop={menu.shop} now={now} subtitle="" style={styles.upsellCard} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: space.lg, gap: space.lg },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.sm, padding: space.xl },
  emptyCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.sm,
    backgroundColor: colors.primarySoft,
  },
  emptyButton: { alignSelf: "stretch", marginTop: space.md },
  group: { paddingBottom: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  shopRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  shopName: { flex: 1 },
  link: { minHeight: 44, justifyContent: "center" },
  pressed: { opacity: 0.6 },
  bold: { fontFamily: fonts.bold },
  line: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
  lineDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  lineBody: { flex: 1, gap: 2 },
  dimmed: { opacity: 0.45 },
  upsell: { gap: space.md },
  bleed: { marginHorizontal: -space.lg },
  upsellRow: { gap: space.md, paddingHorizontal: space.lg },
  upsellCard: { width: 150 },
  footer: { padding: space.lg, gap: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
});
