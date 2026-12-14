import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "convex/react";
import { StatusBar } from "expo-status-bar";
import { router, Stack, useIsFocused, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { CART_BAR_SPACE, CartBar } from "@/components/cart-bar";
import { Chip } from "@/components/chip";
import { PhotoBox } from "@/components/photo-box";
import { SearchBox } from "@/components/search-box";
import { ShopCard, ShopCardSkeleton } from "@/components/shop-card";
import { shopState } from "@/components/shop-status";
import { FadeInView, Placeholder, useWaited } from "@/components/skeleton";
import { Unavailable } from "@/components/unavailable";
import { shopMatches } from "@/lib/search";
import { useNow } from "@/lib/use-now";
import { colors, radius, space } from "@/theme";

const HERO_HEIGHT = 190;
const BAR_HEIGHT = 56;
const SEARCH_OVERLAP = 24;
const PINS_AT = HERO_HEIGHT - BAR_HEIGHT - SEARCH_OVERLAP;

const SORT_KEYS = ["fastest", "rating", "minOrder"] as const;

type Sort = (typeof SORT_KEYS)[number];

const sorts = {
  fastest: { label: "الأسرع", compare: (a, b) => a.prepMinutes - b.prepMinutes },
  rating: { label: "الأعلى تقييم", compare: (a, b) => b.rating - a.rating },
  minOrder: { label: "أقل طلب", compare: (a, b) => (a.minOrder ?? 0) - (b.minOrder ?? 0) },
} satisfies Record<Sort, { label: string; compare: (a: Doc<"shops">, b: Doc<"shops">) => number }>;

function previewDishes(products: Doc<"products">[]) {
  return [...products].sort((a, b) => Number(b.available) - Number(a.available) || Number(b.imageUrl !== undefined) - Number(a.imageUrl !== undefined));
}

function summary(total: number, open: number) {
  const shops = total === 1 ? "محل واحد" : total === 2 ? "محلين" : total <= 10 ? `${total} محلات` : `${total} محل`;
  const status = open === 0 ? (total === 1 ? "مقفول دلوقتي" : "كلهم مقفولين دلوقتي") : open === 1 ? "واحد مفتوح دلوقتي" : `${open} مفتوحين دلوقتي`;
  return `${shops} · ${status}`;
}

export default function CategoryShops() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const now = useNow();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const screenFocused = useIsFocused();
  const listed = useQuery(api.catalog.categories)?.find((c) => c._id === id);
  const live = useQuery(api.catalog.category, { categoryId: id });
  const category = live === undefined ? listed : live;
  const shops = useQuery(api.catalog.shops, { categoryId: id });
  const dishes = useQuery(api.catalog.dishes);
  const waited = useWaited(shops === undefined);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("fastest");
  const [openOnly, setOpenOnly] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const [pastHero, setPastHero] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  if (category === null) return <Unavailable message="القسم ده مش موجود" />;

  const searching = query.trim() !== "";
  const openCount = shops?.filter((s) => shopState(s, now) === "open").length ?? 0;
  const menus = new Map<string, Doc<"products">[]>();
  for (const p of dishes ?? []) {
    const menu = menus.get(p.shopId);
    if (menu) menu.push(p);
    else menus.set(p.shopId, [p]);
  }
  const results = (shops ?? [])
    .flatMap((shop) => {
      const menu = menus.get(shop._id) ?? [];
      const hits = searching ? menu.filter((p) => shopMatches(p, query)) : [];
      if (searching && hits.length === 0 && !shopMatches(shop, query)) return [];
      return [{ shop, open: shopState(shop, now) === "open", dishes: previewDishes(hits.length > 0 ? hits : menu) }];
    })
    .sort((a, b) => sorts[sort].compare(a.shop, b.shop));
  const openResults = results.filter((r) => r.open);
  const closedResults = openOnly ? [] : results.filter((r) => !r.open);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      {screenFocused ? <StatusBar style={pastHero ? "dark" : "light"} animated /> : null}
      <ScrollView
        ref={scroll}
        stickyHeaderIndices={[1]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        scrollEventThrottle={32}
        onScroll={(e) => setPastHero(e.nativeEvent.contentOffset.y >= PINS_AT)}
        contentContainerStyle={{ minHeight: height + PINS_AT, paddingBottom: CART_BAR_SPACE + insets.bottom }}>
        <View style={styles.heroSlot}>
          <View style={[styles.hero, { height: HERO_HEIGHT + insets.top }]}>
            {category?.imageUrl ? <PhotoBox imageUrl={category.imageUrl} style={styles.heroPhoto} /> : null}
            <View style={styles.heroScrim} />
            <AppText variant="title" tone="onPrimary" numberOfLines={1} style={styles.heroTitle}>
              {category?.name ?? ""}
            </AppText>
            <AppText variant="caption" tone="onPrimary">
              {shops === undefined ? " " : summary(shops.length, openCount)}
            </AppText>
          </View>
        </View>

        <View style={styles.sticky}>
          <View style={[styles.bar, { height: insets.top + BAR_HEIGHT, paddingTop: insets.top }, pastHero && styles.solid]}>
            {pastHero ? (
              <AppText variant="subtitle" numberOfLines={1} style={styles.barTitle}>
                {category?.name ?? ""}
              </AppText>
            ) : null}
          </View>
          <View style={[styles.searchRow, pastHero && styles.solid]}>
            <SearchBox
              value={query}
              onChangeText={(text) => {
                setQuery(text);
                if (pastHero) scroll.current?.scrollTo({ y: PINS_AT, animated: false });
              }}
              placeholder={`دور في ${category?.name ?? "القسم"}`}
            />
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={[styles.solid, pastHero && styles.chipsDivider]}
            contentContainerStyle={styles.chips}>
            <Chip label="مفتوح دلوقتي" selected={openOnly} onPress={() => setOpenOnly(!openOnly)} />
            <View style={styles.chipsGap} />
            {SORT_KEYS.map((key) => (
              <Chip key={key} label={sorts[key].label} selected={sort === key} onPress={() => setSort(key)} />
            ))}
          </ScrollView>
        </View>

        <View style={styles.list}>
          {shops === undefined ? (
            <Placeholder style={styles.cards}>
              <ShopCardSkeleton dishes />
              <ShopCardSkeleton dishes />
            </Placeholder>
          ) : (
            <FadeInView when={waited} style={styles.cards}>
              {shops.length === 0 ? (
                <AppText tone="muted" style={styles.note}>
                  مفيش محلات في القسم ده لسه
                </AppText>
              ) : results.length === 0 ? (
                <View style={styles.empty}>
                  <Ionicons name="search" size={40} color={colors.muted} />
                  <AppText tone="muted">{`مفيش نتايج لـ "${query.trim()}"`}</AppText>
                  <Button kind="secondary" label="امسح البحث" onPress={() => setQuery("")} />
                </View>
              ) : (
                <>
                  {openResults.map((r) => (
                    <ShopCard key={r.shop._id} shop={r.shop} now={now} dishes={r.dishes} />
                  ))}
                  {openOnly && openResults.length === 0 ? (
                    <View style={styles.empty}>
                      <AppText tone="muted">مفيش محلات مفتوحة دلوقتي</AppText>
                      <Button kind="secondary" label="اعرض كل المحلات" onPress={() => setOpenOnly(false)} />
                    </View>
                  ) : null}
                  {openResults.length === 0 && closedResults.length > 0 ? (
                    <AppText tone="muted" style={styles.note}>
                      كل المحلات مقفولة دلوقتي
                    </AppText>
                  ) : null}
                  {openResults.length > 0 && closedResults.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: showClosed || searching, disabled: searching }}
                      disabled={searching}
                      onPress={() => setShowClosed(!showClosed)}
                      style={({ pressed }) => [styles.fold, pressed && styles.pressed]}>
                      <AppText variant="subtitle" tone="mutedInk" style={styles.foldLabel}>
                        {`مقفولين دلوقتي (${closedResults.length})`}
                      </AppText>
                      <Ionicons name={showClosed || searching ? "chevron-up" : "chevron-down"} size={20} color={colors.mutedInk} />
                    </Pressable>
                  ) : null}
                  {showClosed || searching || openResults.length === 0
                    ? closedResults.map((r) => <ShopCard key={r.shop._id} shop={r.shop} now={now} dishes={searching ? r.dishes : []} />)
                    : null}
                </>
              )}
            </FadeInView>
          )}
        </View>
      </ScrollView>
      <View style={[styles.topBar, { top: insets.top + (BAR_HEIGHT - 44) / 2 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="رجوع"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
          <Ionicons name="chevron-forward" size={22} color={colors.ink} />
        </Pressable>
      </View>
      <CartBar overSafeArea />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  pressed: { opacity: 0.8 },
  // ScrollView wraps a sticky child in its own view, so a negative margin would lift the pinned bar off screen; the hero overflows down under the bar instead.
  heroSlot: { height: PINS_AT, overflow: "visible" },
  hero: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    justifyContent: "flex-end",
    paddingHorizontal: space.lg,
    paddingBottom: SEARCH_OVERLAP + space.md,
    backgroundColor: colors.primary,
    overflow: "hidden",
  },
  heroPhoto: { ...StyleSheet.absoluteFill, borderRadius: 0 },
  heroScrim: {
    ...StyleSheet.absoluteFill,
    backgroundImage: "linear-gradient(rgba(0, 0, 0, 0.3), rgba(0, 0, 0, 0.05) 40%, rgba(0, 0, 0, 0.6))",
  },
  heroTitle: { fontSize: 26, lineHeight: 40 },
  sticky: { pointerEvents: "box-none" },
  bar: { justifyContent: "center", paddingHorizontal: space.lg + 44 + space.md, pointerEvents: "none" },
  barTitle: { textAlign: "center" },
  solid: { backgroundColor: colors.background },
  searchRow: { paddingHorizontal: space.lg },
  chips: { paddingHorizontal: space.lg, paddingVertical: space.sm, gap: space.sm, alignItems: "center" },
  chipsGap: { width: 1, height: 24, marginHorizontal: space.xs, backgroundColor: colors.border },
  chipsDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  list: { padding: space.lg, paddingTop: space.xs },
  cards: { gap: space.md },
  note: { textAlign: "center", paddingVertical: space.xl },
  empty: { alignItems: "center", gap: space.md, paddingVertical: space.xl },
  fold: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.faint,
    backgroundColor: colors.surface,
  },
  foldLabel: { flex: 1 },
  // react-native-web turns start/end into physical left/right; a full-width row follows RTL on every platform.
  topBar: { position: "absolute", left: space.lg, right: space.lg, flexDirection: "row", pointerEvents: "box-none" },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    boxShadow: "0 2px 8px rgba(40, 20, 5, 0.18)",
  },
});
