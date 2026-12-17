import { useQuery } from "convex/react";
import { Stack, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/convex/_generated/api";
import { CartBar, useCartBarSpace } from "@/components/cart-bar";
import { DishCard, DishCardSkeleton, pairs } from "@/components/dish-card";
import type { HomeSection } from "@/components/home/section-rail";
import { ShopCard } from "@/components/shop-card";
import { FadeInView, Placeholder, useWaited } from "@/components/skeleton";
import { Unavailable } from "@/components/unavailable";
import { useNow } from "@/lib/use-now";
import { space } from "@/theme";

function Entries({ section, now }: { section: HomeSection; now: number }) {
  switch (section.kind) {
    case "products":
      return pairs(section.items).map((pair) => (
        <View key={pair[0].product._id} style={styles.row}>
          {pair.map(({ product, shop }) => (
            <DishCard key={product._id} product={product} shop={shop} now={now} subtitle={shop.name} showClosed style={styles.cell} />
          ))}
          {pair.length === 1 ? <View style={styles.cell} /> : null}
        </View>
      ));
    case "shops":
      return section.shops.map((shop) => <ShopCard key={shop._id} shop={shop} now={now} />);
    default: {
      const _exhaustive: never = section;
      return _exhaustive;
    }
  }
}

export default function HomeSectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const now = useNow();
  const insets = useSafeAreaInsets();
  const cartBarSpace = useCartBarSpace();
  const home = useQuery(api.home.home);
  const waited = useWaited(home === undefined);
  const section = home?.sections.find((s) => s._id === id);

  if (home !== undefined && section === undefined) return <Unavailable message="القسم ده مش متاح دلوقتي" />;

  return (
    <>
      <Stack.Screen options={{ title: section?.title ?? "" }} />
      <ScrollView contentContainerStyle={[styles.list, { paddingBottom: cartBarSpace + insets.bottom }]}>
        {section === undefined ? (
          <Placeholder style={styles.entries}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={styles.row}>
                <DishCardSkeleton style={styles.cell} />
                <DishCardSkeleton style={styles.cell} />
              </View>
            ))}
          </Placeholder>
        ) : (
          <FadeInView when={waited} style={styles.entries}>
            <Entries section={section} now={now} />
          </FadeInView>
        )}
      </ScrollView>
      <CartBar overSafeArea />
    </>
  );
}

const styles = StyleSheet.create({
  list: { padding: space.lg },
  entries: { gap: space.lg },
  row: { flexDirection: "row", gap: space.md },
  cell: { flex: 1 },
});
