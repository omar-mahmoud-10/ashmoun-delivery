import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { StatusBar } from "expo-status-bar";
import { router, Stack, useIsFocused, useLocalSearchParams } from "expo-router";
import { useEffect, useEffectEvent, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/convex/_generated/api";
import { AppText } from "@/components/app-text";
import { CartBar, useCartBarSpace } from "@/components/cart-bar";
import { DishCard, DishCardSkeleton, pairs } from "@/components/dish-card";
import { matchesAllTerms, searchTerms, searchText } from "@/convex/lib/search";
import { PhotoBox } from "@/components/photo-box";
import { ShopStatusPill, shopState } from "@/components/shop-status";
import { FadeInView, Placeholder, Skeleton, SkeletonLine, SkeletonCard, useWaited } from "@/components/skeleton";
import { Unavailable } from "@/components/unavailable";
import { posthog } from "@/lib/analytics";
import { useEtaMinutes } from "@/lib/eta";
import { useNow } from "@/lib/use-now";
import { card, colors, radius, space, type IconName } from "@/theme";

type Menu = NonNullable<FunctionReturnType<typeof api.catalog.shop>>;

const COVER_HEIGHT = 200;
const INFO_OVERLAP = 48;
const BUTTON_SIZE = 44;

export default function Shop() {
  const { id, dish, q } = useLocalSearchParams<{ id: string; dish?: string; q?: string }>();
  const data = useQuery(api.catalog.shop, { shopId: id });
  const waited = useWaited(data === undefined);
  const shopId = data?.shop._id;
  const shopName = data?.shop.name;
  useEffect(() => {
    if (shopId && shopName) posthog?.capture("shop viewed", { shop_id: shopId, shop_name: shopName });
  }, [shopId, shopName]);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      {data === undefined ? (
        <MenuSkeleton />
      ) : data === null ? (
        <Unavailable message="المحل ده مش متاح دلوقتي" />
      ) : (
        <FadeInView when={waited}>
          <ShopMenu menu={data} focusDish={dish} query={q} />
        </FadeInView>
      )}
      {data === null ? null : <CartBar overSafeArea />}
    </View>
  );
}

function ShopMenu({ menu: { shop, sections }, focusDish, query = "" }: { menu: Menu; focusDish?: string; query?: string }) {
  const terms = searchTerms(query);
  const now = useNow();
  const etaMinutes = useEtaMinutes(shop.prepMinutes);
  const insets = useSafeAreaInsets();
  const cartBarSpace = useCartBarSpace();
  const screenFocused = useIsFocused();
  const [pastCover, setPastCover] = useState(false);
  const [barPinned, setBarPinned] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const sectionTops = useRef(new Map<string, number>());
  const dishRowTops = useRef(new Map<string, number>());
  const tabsHeight = useRef(0);
  const headerHeight = useRef(Infinity);
  const tapped = useRef<{ top: number; left: number } | null>(null);
  const [activeSection, setActiveSection] = useState(sections[0]?._id);
  const [highlightedDish, setHighlightedDish] = useState(focusDish);
  const state = shopState(shop, now);
  const statusBarOverlay = pastCover ? "backdrop" : shop.imageUrl ? "scrim" : null;
  const openSearch = () => router.push({ pathname: "/shop/[id]/search", params: { id: shop._id } });

  function openSection(section: Menu["sections"][number]) {
    setActiveSection(section._id);
    const sectionTop = sectionTops.current.get(section._id);
    if (sectionTop === undefined) return;
    const top = sectionTop - tabsHeight.current;
    tapped.current = { top, left: Infinity };
    scroll.current?.scrollTo({ y: top, animated: true });
  }

  function followScroll(y: number, atEnd: boolean) {
    if (tapped.current) {
      const left = Math.abs(tapped.current.top - y);
      if (left <= tapped.current.left) {
        tapped.current.left = left;
        return;
      }
      tapped.current = null;
    }
    const reached = sections.filter((s) => (sectionTops.current.get(s._id) ?? Infinity) <= y + tabsHeight.current + space.lg);
    setActiveSection((atEnd ? sections : reached).at(-1)?._id ?? sections[0]?._id);
  }

  function scrollToFocusedDish() {
    if (focusDish === undefined) return;
    const section = sections.find((s) => s.products.some((p) => p._id === focusDish));
    const sectionTop = section && sectionTops.current.get(section._id);
    const rowTop = dishRowTops.current.get(focusDish);
    if (!section || sectionTop === undefined || rowTop === undefined || tabsHeight.current === 0) return;
    const inFirstRow = section.products.findIndex((p) => p._id === focusDish) < 2;
    const y = inFirstRow ? sectionTop : sectionTop + rowTop - space.md;
    scroll.current?.scrollTo({ y: y - tabsHeight.current, animated: false });
    setHighlightedDish(focusDish);
    router.setParams({ dish: undefined });
  }

  const onFocusDish = useEffectEvent(scrollToFocusedDish);
  useEffect(() => onFocusDish(), [focusDish]);

  return (
    <View style={styles.screen}>
      {screenFocused ? <StatusBar style={statusBarOverlay === "scrim" ? "light" : "dark"} animated /> : null}
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ paddingBottom: cartBarSpace + insets.bottom }}
        stickyHeaderIndices={[1]}
        scrollEventThrottle={32}
        onScroll={(event) => {
          const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent;
          setPastCover(contentOffset.y > COVER_HEIGHT - INFO_OVERLAP);
          setBarPinned(contentOffset.y >= headerHeight.current - insets.top);
          followScroll(contentOffset.y, contentOffset.y + layoutMeasurement.height >= contentSize.height - space.sm);
        }}>
        <View onLayout={(e) => (headerHeight.current = e.nativeEvent.layout.height)}>
          <PhotoBox
            imageUrl={shop.imageUrl}
            style={[styles.cover, { height: COVER_HEIGHT + insets.top }]}
          />
          <View style={[styles.topBar, { top: insets.top + space.md }]}>
            <BackButton style={styles.round} />
            <SearchButton onPress={openSearch} style={styles.round} />
          </View>
          <View style={styles.info}>
            <View style={styles.titleRow}>
              <AppText variant="title" style={styles.name}>
                {shop.name}
              </AppText>
              <ShopStatusPill shop={shop} now={now} />
            </View>
            {shop.description ? (
              <AppText variant="caption" tone="muted">
                {shop.description}
              </AppText>
            ) : null}
            <View style={styles.stats}>
              <Stat icon="star" value={shop.rating.toFixed(1)} label="التقييم" />
              <View style={styles.divider} />
              <Stat value={etaMinutes === undefined ? "..." : `${etaMinutes} د`} label="التوصيل" />
            </View>
            {state === "open" ? null : (
              <View style={styles.notice}>
                <AppText variant="caption" tone="warningInk">
                  {state === "paused"
                    ? "المحل واقف استقبال طلبات شوية، جرب كمان شوية."
                    : "اتفرج على المنيو واطلب لما المحل يفتح."}
                </AppText>
              </View>
            )}
          </View>
        </View>

        <View
          style={[styles.tabsSticky, { marginTop: -insets.top, paddingTop: insets.top }]}
          onLayout={(e) => {
            tabsHeight.current = e.nativeEvent.layout.height;
            scrollToFocusedDish();
          }}>
          <View style={styles.tabsBar}>
            {barPinned ? <BackButton /> : null}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.tabsScroller}
              contentContainerStyle={styles.tabs}>
              {sections.map((section) => {
                const active = section._id === activeSection;
                return (
                  <Pressable
                    key={section._id}
                    accessibilityRole="tab"
                    aria-selected={active}
                    onPress={() => openSection(section)}
                    style={[styles.tab, active && styles.tabActive]}>
                    <AppText variant="subtitle" tone={active ? "primary" : "muted"}>
                      {section.name}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
            {barPinned ? <SearchButton onPress={openSearch} /> : null}
          </View>
        </View>

        {sections.map((section, sectionIndex) => (
          <View
            key={section._id}
            style={styles.section}
            onLayout={(e) => {
              sectionTops.current.set(section._id, e.nativeEvent.layout.y);
              scrollToFocusedDish();
            }}>
            {sectionIndex > 0 ? <AppText variant="title">{section.name}</AppText> : null}
            {pairs(section.products).map((pair) => (
              <View
                key={pair[0]._id}
                style={styles.row}
                onLayout={(e) => {
                  for (const product of pair) dishRowTops.current.set(product._id, e.nativeEvent.layout.y);
                  scrollToFocusedDish();
                }}>
                {pair.map((product) => (
                  <DishCard
                    key={product._id}
                    product={product}
                    shop={shop}
                    now={now}
                    highlighted={product._id === highlightedDish || (terms.length > 0 && matchesAllTerms(searchText(product), terms))}
                    style={styles.cell}
                  />
                ))}
                {pair.length === 1 ? <View style={styles.cell} /> : null}
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
      {insets.top > 0 && statusBarOverlay ? (
        <View
          style={[
            styles[statusBarOverlay],
            { height: statusBarOverlay === "backdrop" ? insets.top : insets.top + space.xl },
          ]}
        />
      ) : null}
    </View>
  );
}

function BackButton({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="رجوع"
      onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      style={({ pressed }) => [styles.barButton, style, pressed && styles.pressed]}>
      <Ionicons name="chevron-forward" size={22} color={colors.ink} />
    </Pressable>
  );
}

function SearchButton({ onPress, style }: { onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="دور في المنيو"
      onPress={onPress}
      style={({ pressed }) => [styles.barButton, style, pressed && styles.pressed]}>
      <Ionicons name="search" size={20} color={colors.ink} />
    </Pressable>
  );
}

function Stat({ icon, value, label }: { icon?: IconName; value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <View style={styles.statValue}>
        {icon ? <Ionicons name={icon} size={16} color={colors.warning} /> : null}
        <AppText variant="subtitle" numberOfLines={1}>
          {value}
        </AppText>
      </View>
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
    </View>
  );
}

function MenuSkeleton() {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.skeleton}>
      <Placeholder>
        <Skeleton height={COVER_HEIGHT + insets.top} radius={0} />
        <SkeletonCard style={styles.info}>
          <SkeletonLine variant="title" width="60%" />
          <SkeletonLine variant="caption" width="80%" />
          <View style={styles.stats}>
            <View style={styles.stat}>
              <Skeleton width={56} height={46} />
            </View>
            <View style={styles.divider} />
            <View style={styles.stat}>
              <Skeleton width={56} height={46} />
            </View>
          </View>
        </SkeletonCard>
        <View style={[styles.tabsBar, styles.tabs, styles.tabsSkeleton]}>
          {[72, 56, 64].map((width) => (
            <Skeleton key={width} width={width} height={20} />
          ))}
        </View>
        <View style={styles.section}>
          {[0, 1].map((i) => (
            <View key={i} style={styles.row}>
              <DishCardSkeleton style={styles.cell} />
              <DishCardSkeleton style={styles.cell} />
            </View>
          ))}
        </View>
      </Placeholder>
      <View style={[styles.topBar, { top: insets.top + space.md }]}>
        <BackButton style={styles.round} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  pressed: { opacity: 0.8 },
  cover: { borderRadius: 0 },
  // react-native-web turns start/end into physical left/right; a full-width row follows RTL on every platform.
  topBar: { position: "absolute", left: space.lg, right: space.lg, flexDirection: "row", justifyContent: "space-between" },
  round: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  barButton: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  info: { marginTop: -INFO_OVERLAP, marginBottom: space.md, marginHorizontal: space.lg, padding: space.lg, gap: space.sm, ...card },
  titleRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  name: { flex: 1 },
  stats: { flexDirection: "row", alignItems: "center", paddingTop: space.sm },
  stat: { flex: 1, alignItems: "center" },
  statValue: { flexDirection: "row", alignItems: "center", gap: space.xs },
  divider: { width: 1, alignSelf: "stretch", backgroundColor: colors.border },
  notice: { padding: space.md, borderRadius: radius.md, backgroundColor: colors.warningSoft },
  scrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    pointerEvents: "none",
    backgroundImage: "linear-gradient(rgba(0, 0, 0, 0.35), rgba(0, 0, 0, 0))",
  },
  backdrop: { position: "absolute", top: 0, left: 0, right: 0, pointerEvents: "none", backgroundColor: colors.background },
  tabsSticky: { pointerEvents: "box-none" },
  tabsBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tabsScroller: { flex: 1 },
  tabs: { paddingHorizontal: space.lg, gap: space.lg },
  tab: { minHeight: 48, justifyContent: "center", borderBottomWidth: 3, borderBottomColor: "transparent" },
  tabActive: { borderBottomColor: colors.primary },
  section: { paddingHorizontal: space.lg, paddingTop: space.lg, gap: space.lg },
  row: { flexDirection: "row", gap: space.md },
  cell: { flex: 1 },
  tabsSkeleton: { minHeight: 49 },
  skeleton: { flex: 1, overflow: "hidden", backgroundColor: colors.background },
});
