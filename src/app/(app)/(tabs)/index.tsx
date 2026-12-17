import { useQuery } from "convex/react";
import { use } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { css, cubicBezier, useReducedMotion } from "react-native-reanimated";
import { api } from "@/convex/_generated/api";
import { CartBar, useCartBarSpace } from "@/components/cart-bar";
import { DishCardSkeleton } from "@/components/dish-card";
import { BannerCarousel, BannerCarouselSkeleton } from "@/components/home/banner-carousel";
import { CategoryRow, CategoryRowSkeleton } from "@/components/home/category-row";
import { DeliveryPausedBanner } from "@/components/home/delivery-paused-banner";
import { HomeHeader, HomeStatusBar } from "@/components/home/home-header";
import { LiveOrderBanner, LiveSpecialOrderBanner } from "@/components/home/live-order-banner";
import { SectionRail } from "@/components/home/section-rail";
import { SpecialOrderCard } from "@/components/home/special-order-card";
import { ShopCardSkeleton } from "@/components/shop-card";
import { FadeInView, Placeholder, SkeletonLine, useWaited } from "@/components/skeleton";
import { ArrivingContext } from "@/lib/start";
import { useNow } from "@/lib/use-now";
import { space } from "@/theme";

export default function Home() {
  const now = useNow();
  const categories = useQuery(api.catalog.categories);
  const home = useQuery(api.home.home);
  const loading = home === undefined || categories === undefined;
  const waited = useWaited(loading);
  const arriving = use(ArrivingContext);
  const paddingBottom = useCartBarSpace();
  const entrance = useReducedMotion() || !arriving ? undefined : arrival;

  return (
    <View style={styles.screen}>
      <Animated.View style={entrance?.strip}>
        <HomeStatusBar />
      </Animated.View>
      <ScrollView scrollEnabled={!loading} contentContainerStyle={[styles.list, { paddingBottom }]}>
        <Animated.View style={[styles.top, entrance?.header]}>
          <HomeHeader />
        </Animated.View>
        <Animated.View style={[styles.content, entrance?.body]}>
          <DeliveryPausedBanner />
          <LiveOrderBanner />
          <LiveSpecialOrderBanner />
          <SpecialOrderCard />
          {loading ? (
            <HomeSkeleton />
          ) : (
            <FadeInView when={waited} style={styles.content}>
              <CategoryRow categories={categories} />
              <BannerCarousel banners={home.banners} />
              {home.sections.map((section) => (
                <SectionRail key={section._id} section={section} now={now} />
              ))}
            </FadeInView>
          )}
        </Animated.View>
      </ScrollView>
      <CartBar />
    </View>
  );
}

function HomeSkeleton() {
  return (
    <Placeholder style={styles.content}>
      <CategoryRowSkeleton />
      <BannerCarouselSkeleton />
      {(["dish", "shop", "dish"] as const).map((kind, i) => (
        <View key={i} style={styles.railSkeleton}>
          <View style={styles.railHeaderSkeleton}>
            <SkeletonLine variant="title" width={140} />
            <SkeletonLine variant="caption" width={40} />
          </View>
          <View style={styles.rowSkeleton}>
            {[0, 1, 2].map((j) =>
              kind === "dish" ? (
                <DishCardSkeleton key={j} style={styles.dishSkeleton} />
              ) : (
                <ShopCardSkeleton key={j} style={styles.shopSkeleton} />
              ),
            )}
          </View>
        </View>
      ))}
    </Placeholder>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { padding: space.lg, gap: space.lg },
  top: { marginHorizontal: -space.lg, marginTop: -space.lg },
  rowSkeleton: { flexDirection: "row", gap: space.md },
  content: { gap: space.lg },
  railSkeleton: { gap: space.sm },
  railHeaderSkeleton: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  dishSkeleton: { width: 150 },
  shopSkeleton: { width: 260 },
});

const dropIn = { animationFillMode: "backwards", animationTimingFunction: cubicBezier(0.23, 1, 0.32, 1) } as const;

const arrival = css.create({
  strip: {
    ...dropIn,
    animationName: { from: { transform: [{ translateY: "-100%" }] }, to: { transform: [{ translateY: "0%" }] } },
    animationDelay: "160ms",
    animationDuration: "160ms",
  },
  header: {
    ...dropIn,
    animationName: { from: { transform: [{ translateY: "-100%" }] }, to: { transform: [{ translateY: "0%" }] } },
    animationDelay: "260ms",
    animationDuration: "460ms",
  },
  body: {
    ...dropIn,
    animationName: {
      from: { opacity: 0, transform: [{ translateY: 22 }] },
      to: { opacity: 1, transform: [{ translateY: 0 }] },
    },
    animationDelay: "380ms",
    animationDuration: "400ms",
  },
});
