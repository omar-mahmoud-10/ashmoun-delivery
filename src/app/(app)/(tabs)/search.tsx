import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexConnectionState, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect, useRef, useState, type ComponentProps, type ComponentRef } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { isShopOpen } from "@/convex/lib/hours";
import { matchRanges } from "@/convex/lib/search";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { CART_BAR_SPACE, CartBar } from "@/components/cart-bar";
import { DishAction, priceLabel } from "@/components/dish-card";
import { PhotoBox } from "@/components/photo-box";
import { SearchBox } from "@/components/search-box";
import { ShopStatusPill } from "@/components/shop-status";
import { FadeInView, Placeholder, Skeleton, SkeletonRow, useWaited } from "@/components/skeleton";
import { useEtaMinutes } from "@/lib/eta";
import { addDraftText } from "@/lib/special-draft";
import { useSpecialClosed } from "@/lib/special-orders";
import { useNow } from "@/lib/use-now";
import { card, colors, fonts, itemCount, radius, space } from "@/theme";

type Group = FunctionReturnType<typeof api.catalog.search>[number];

const SEARCH_DELAY_MS = 250;
const SNIPPET_LEAD = 16;

export default function Search() {
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const navigation = useNavigation();
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const results = useQuery(api.catalog.search, term === "" ? "skip" : { text: term });
  const [shown, setShown] = useState<{ term: string; groups: Group[] }>();
  const connection = useConvexConnectionState();
  const offline = !connection.isWebSocketConnected && connection.connectionRetries > 0;
  const typing = query.trim() !== "";
  if (!typing && shown !== undefined) setShown(undefined);
  if (typing && results !== undefined && results !== shown?.groups) setShown({ term, groups: results });

  function changeQuery(text: string) {
    setQuery(text);
    if (text.trim() === "") setTerm("");
  }

  useEffect(() => {
    if (focus) input.current?.focus();
  }, [focus]);

  useEffect(() => {
    const id = setTimeout(() => setTerm(query.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(id);
  }, [query]);

  useEffect(
    () =>
      navigation.addListener("blur", () => {
        const tabs = navigation.getState();
        if (tabs && tabs.routes[tabs.index]?.name !== "search") changeQuery("");
      }),
    [navigation],
  );

  return (
    <View style={styles.screen}>
      <View style={styles.searchRow}>
        <SearchBox ref={input} value={query} onChangeText={changeQuery} placeholder="دور على أكلة أو محل" />
      </View>
      {!typing ? (
        <CategoryGrid />
      ) : shown === undefined ? (
        offline ? (
          <Offline />
        ) : (
          <ResultsSkeleton />
        )
      ) : (
        <FadeInView when style={[styles.grow, query.trim() !== shown.term && styles.stale]}>
          <Results term={shown.term} groups={shown.groups} onClear={() => changeQuery("")} />
        </FadeInView>
      )}
      <CartBar />
    </View>
  );
}

function ResultsSkeleton() {
  return (
    <Placeholder style={styles.list}>
      {[0, 1].map((i) => (
        <View key={i} style={styles.box}>
          <View style={styles.skeletonRow}>
            <SkeletonRow mark={48} />
          </View>
          {[0, 1].map((j) => (
            <View key={j} style={[styles.skeletonRow, styles.dishLine]}>
              <SkeletonRow mark={56} />
            </View>
          ))}
        </View>
      ))}
    </Placeholder>
  );
}

function Offline() {
  return (
    <View style={styles.empty}>
      <Ionicons name="cloud-offline-outline" size={40} color={colors.muted} />
      <AppText tone="muted" style={styles.emptyText}>
        مفيش إنترنت، هنكمل البحث أول ما النت يرجع
      </AppText>
    </View>
  );
}

function requestTerm(term: string) {
  addDraftText(term);
  router.push("/special/new");
}

function Results({ term, groups, onClear }: { term: string; groups: Group[]; onClear: () => void }) {
  const now = useNow();
  const closed = useSpecialClosed();

  if (groups.length === 0) {
    return (
      <View style={styles.empty}>
        <Ionicons name="search" size={40} color={colors.muted} />
        <AppText tone="muted" style={styles.emptyText}>{`مفيش نتايج لـ "${term}"`}</AppText>
        {closed ? (
          <AppText tone="mutedInk" style={styles.emptyText}>{`"اطلب أي حاجة" ${closed}`}</AppText>
        ) : (
          <Button label="اطلبه وإحنا نجيبه لك" onPress={() => requestTerm(term)} />
        )}
        <Button kind="secondary" label="امسح البحث" onPress={onClear} />
      </View>
    );
  }

  const openFirst = [...groups].sort((a, b) => Number(isShopOpen(b.shop, now)) - Number(isShopOpen(a.shop, now)));
  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.list}>
      {openFirst.map((group) => (
        <ShopResult key={group.shop._id} group={group} term={term} now={now} />
      ))}
    </ScrollView>
  );
}

function openShop(shopId: Id<"shops">, dish?: Id<"products">, q?: string) {
  router.push({ pathname: "/shop/[id]", params: { id: shopId, ...(dish && { dish }), ...(q && { q }) } });
}

function descriptionMatch({ name, description }: { name: string; description: string }, term: string) {
  if (matchRanges(name, term).length > 0) return undefined;
  const first = matchRanges(description, term)[0];
  if (first === undefined) return undefined;
  const cut = description.lastIndexOf(" ", first.start - SNIPPET_LEAD);
  return first.start <= SNIPPET_LEAD || cut === -1 ? description : `…${description.slice(cut + 1)}`;
}

function ShopResult({ group: { shop, dishes, moreDishIds }, term, now }: { group: Group; term: string; now: number }) {
  const etaMinutes = useEtaMinutes(shop.prepMinutes);
  const open = isShopOpen(shop, now);
  const firstMore = moreDishIds[0];
  const snippet = descriptionMatch(shop, term);
  return (
    <View style={styles.box}>
      <Pressable
        accessibilityRole="link"
        onPress={() => openShop(shop._id)}
        style={({ pressed }) => [styles.shopHeader, pressed && styles.pressed]}>
        <PhotoBox imageUrl={shop.imageUrl} size={48} style={!open && styles.dimmed} />
        <View style={styles.grow}>
          <Highlighted text={shop.name} term={term} variant="subtitle" numberOfLines={1} style={styles.shopName} />
          {snippet === undefined ? null : (
            <Highlighted text={snippet} term={term} variant="caption" tone="muted" numberOfLines={1} />
          )}
          <View style={styles.shopMeta}>
            <Ionicons name="star" size={12} color={colors.warning} />
            <AppText variant="caption" tone="muted">
              {etaMinutes === undefined ? shop.rating.toFixed(1) : `${shop.rating.toFixed(1)} · ${etaMinutes} د`}
            </AppText>
            <ShopStatusPill shop={shop} now={now} />
          </View>
        </View>
        <View style={styles.shopLink}>
          <AppText variant="caption" tone="primary">
            المحل
          </AppText>
          <Ionicons name="chevron-back" size={14} color={colors.primary} />
        </View>
      </Pressable>
      {dishes.map((product) => (
        <DishRow key={product._id} product={product} shop={shop} term={term} now={now} dimmed={!open} />
      ))}
      {firstMore === undefined ? null : (
        <Pressable
          accessibilityRole="link"
          onPress={() => openShop(shop._id, firstMore, term)}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
          <AppText variant="caption" tone="primary">
            {`شوف ${itemCount(moreDishIds.length)} كمان`}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

type DishRowProps = { product: Doc<"products">; shop: Doc<"shops">; term: string; now: number; dimmed: boolean };

function DishRow({ product, shop, term, now, dimmed }: DishRowProps) {
  const muted = dimmed || !product.available;
  const snippet = descriptionMatch(product, term);
  return (
    <View style={styles.dishRow}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={product.name}
        onPress={() => openShop(shop._id, product._id)}
        style={({ pressed }) => [styles.dishMain, pressed && styles.pressed]}>
        <PhotoBox imageUrl={product.imageUrl} size={56} style={muted && styles.dimmed} />
        <View style={styles.grow}>
          <Highlighted text={product.name} term={term} variant="subtitle" tone={muted ? "muted" : "ink"} numberOfLines={2} />
          {snippet === undefined ? null : (
            <Highlighted text={snippet} term={term} variant="caption" tone="muted" numberOfLines={1} />
          )}
          <AppText variant="caption" tone={muted ? "muted" : "mutedInk"}>
            {priceLabel(product)}
          </AppText>
        </View>
      </Pressable>
      <DishAction product={product} shop={shop} now={now} />
    </View>
  );
}

type HighlightedProps = Omit<ComponentProps<typeof AppText>, "children"> & { text: string; term: string };

function Highlighted({ text, term, ...props }: HighlightedProps) {
  const ranges = matchRanges(text, term);
  const parts = ranges.flatMap((range, i) => [
    { key: `t${i}`, text: text.slice(ranges[i - 1]?.end ?? 0, range.start), match: false },
    { key: `m${i}`, text: text.slice(range.start, range.end), match: true },
  ]);
  parts.push({ key: "end", text: text.slice(ranges.at(-1)?.end ?? 0), match: false });
  return (
    <AppText {...props}>
      {parts.map((part) =>
        part.match ? (
          <Text key={part.key} style={styles.match}>
            {part.text}
          </Text>
        ) : (
          part.text
        ),
      )}
    </AppText>
  );
}

function CategoryGrid() {
  const categories = useQuery(api.catalog.categories);
  const waited = useWaited(categories === undefined);

  if (categories === undefined) {
    return (
      <View style={styles.list}>
        <AppText variant="title">الأقسام</AppText>
        <Placeholder style={styles.tiles}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={styles.row}>
              {[0, 1].map((j) => (
                <View key={j} style={styles.tile}>
                  <Skeleton height={110} radius={radius.lg} />
                  <Skeleton width="55%" height={18} style={styles.tileName} />
                </View>
              ))}
            </View>
          ))}
        </Placeholder>
      </View>
    );
  }

  return (
    <FadeInView when={waited}>
      <FlatList
        data={categories}
        numColumns={2}
        keyExtractor={(c) => c._id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        columnWrapperStyle={styles.row}
        ListHeaderComponent={<AppText variant="title">الأقسام</AppText>}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push({ pathname: "/category/[id]", params: { id: item._id } })}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
            <PhotoBox imageUrl={item.imageUrl} style={styles.tilePhoto} />
            <AppText variant="subtitle" numberOfLines={1}>
              {item.name}
            </AppText>
          </Pressable>
        )}
      />
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  searchRow: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.xs },
  list: { padding: space.lg, paddingBottom: CART_BAR_SPACE, gap: space.md },
  row: { flexDirection: "row", gap: space.md },
  tiles: { gap: space.md },
  tileName: { marginVertical: 4 },
  skeletonRow: { padding: space.md },
  dishLine: { borderTopWidth: 1, borderTopColor: colors.border },
  tile: { flex: 1, gap: space.xs },
  tilePhoto: { height: 110, borderRadius: radius.lg },
  pressed: { opacity: 0.85 },
  grow: { flex: 1 },
  dimmed: { opacity: 0.45 },
  stale: { opacity: 0.6 },
  match: { color: colors.primary },
  box: { ...card, overflow: "hidden" },
  shopName: { fontFamily: fonts.bold },
  shopHeader: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md },
  shopMeta: { flexDirection: "row", alignItems: "center", gap: 4, flexWrap: "wrap" },
  shopLink: { flexDirection: "row", alignItems: "center", gap: 2 },
  dishRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  dishMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.md },
  more: { minHeight: 44, alignItems: "center", justifyContent: "center", borderTopWidth: 1, borderTopColor: colors.border },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: space.xl, paddingHorizontal: space.lg },
  emptyText: { textAlign: "center" },
});
