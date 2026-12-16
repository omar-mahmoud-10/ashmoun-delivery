import { useQuery } from "convex/react";
import { router } from "expo-router";
import { use } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { css, cubicBezier, useReducedMotion } from "react-native-reanimated";
import { api } from "@/convex/_generated/api";
import { AppText } from "@/components/app-text";
import { CART_BAR_SPACE, CartBar } from "@/components/cart-bar";
import { DishCardSkeleton } from "@/components/dish-card";
import { BANNER_MAX_WIDTH, BANNER_PEEK, BannerCarousel } from "@/components/home/banner-carousel";
import { DeliveryPausedBanner } from "@/components/home/delivery-paused-banner";
import { HomeHeader, HomeStatusBar } from "@/components/home/home-header";
import { LiveOrderBanner, LiveSpecialOrderBanner } from "@/components/home/live-order-banner";
import { OrderAgainStrip } from "@/components/home/order-again-strip";
import { SectionRail } from "@/components/home/section-rail";
import { SpecialOrderCard } from "@/components/home/special-order-card";
import { PhotoBox } from "@/components/photo-box";
import { ShopCardSkeleton } from "@/components/shop-card";
import { FadeInView, Placeholder, Skeleton, SkeletonLine, useWaited } from "@/components/skeleton";
import { ArrivingContext } from "@/lib/start";
import { useNow } from "@/lib/use-now";
import { radius, space } from "@/theme";

export default function Home() {
  const now = useNow();
  const categories = useQuery(api.catalog.categories);
  const home = useQuery(api.home.home);
  const loading = home === undefined || categories === undefined;
  const waited = useWaited(loading);
  const arriving = use(ArrivingContext);
  const entrance = useReducedMotion() || !arriving ? undefined : arrival;

  return (
    <View style={styles.screen}>
      <Animated.View style={entrance?.strip}>
        <HomeStatusBar />
      </Animated.View>
      <ScrollView scrollEnabled={!loading} contentContainerStyle={styles.list}>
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
              <BannerCarousel banners={home.banners} />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.circles}
                style={styles.bleed}>
                {categories.map((c) => (
                  <Pressable
                    key={c._id}
                    accessibilityRole="link"
                    onPress={() => router.push({ pathname: "/category/[id]", params: { id: c._id } })}
                    style={({ pressed }) => [styles.category, pressed && styles.pressed]}>
                    <PhotoBox imageUrl={c.imageUrl} size={64} style={styles.circle} />
                    <AppText variant="caption" numberOfLines={1}>
                      {c.name}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
              <OrderAgainStrip />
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
      <View style={styles.bannersSkeleton}>
        <Skeleton radius={radius.lg} style={styles.bannerSkeleton} />
        <Skeleton width={BANNER_PEEK - space.md} radius={radius.lg} />
      </View>
      <View style={[styles.circles, styles.bleed]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <View key={i} style={styles.category}>
            <Skeleton width={64} height={64} radius={32} />
            <SkeletonLine variant="caption" width={48} />
          </View>
        ))}
      </View>
      {(["dish", "shop", "dish"] as const).map((kind, i) => (
        <View key={i} style={styles.railSkeleton}>
          <View style={styles.railHeaderSkeleton}>
            <SkeletonLine variant="title" width={140} />
            <SkeletonLine variant="caption" width={40} />
          </View>
          <View style={[styles.circles, styles.bleed]}>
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
  list: { padding: space.lg, paddingBottom: CART_BAR_SPACE, gap: space.lg },
  top: { marginHorizontal: -space.lg, marginTop: -space.lg },
  pressed: { opacity: 0.85 },
  bleed: { marginHorizontal: -space.lg },
  circles: { flexDirection: "row", gap: space.md, paddingHorizontal: space.lg },
  category: { width: 72, alignItems: "center", gap: space.xs },
  circle: { borderRadius: 32 },
  content: { gap: space.lg },
  bannersSkeleton: { flexDirection: "row", gap: space.md },
  bannerSkeleton: { flex: 1, aspectRatio: 2, maxWidth: BANNER_MAX_WIDTH },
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
