import { useQuery } from "convex/react";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { AppText } from "@/components/app-text";
import { CART_BAR_SPACE, CartBar } from "@/components/cart-bar";
import { BANNER_MAX_WIDTH, BANNER_PEEK, BannerCarousel } from "@/components/home/banner-carousel";
import { DeliveryPausedBanner } from "@/components/home/delivery-paused-banner";
import { HomeHeader, HomeStatusBar } from "@/components/home/home-header";
import { LiveOrderBanner, LiveSpecialOrderBanner } from "@/components/home/live-order-banner";
import { OrderAgainStrip } from "@/components/home/order-again-strip";
import { SectionRail } from "@/components/home/section-rail";
import { SpecialOrderCard } from "@/components/home/special-order-card";
import { PhotoBox } from "@/components/photo-box";
import { Skeleton } from "@/components/skeleton";
import { useNow } from "@/lib/use-now";
import { radius, space } from "@/theme";

export default function Home() {
  const now = useNow();
  const categories = useQuery(api.catalog.categories);
  const home = useQuery(api.home.home);

  return (
    <View style={styles.screen}>
      <HomeStatusBar />
      {home === undefined || categories === undefined ? (
        <>
          <HomeHeader />
          <HomeSkeleton />
        </>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.list}>
            <View style={styles.top}>
              <HomeHeader />
            </View>
            <SpecialOrderCard />
            <DeliveryPausedBanner />
            <LiveOrderBanner />
            <LiveSpecialOrderBanner />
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
          </ScrollView>
          <CartBar />
        </>
      )}
    </View>
  );
}

function HomeSkeleton() {
  return (
    <View style={[styles.list, styles.skeleton]} accessibilityLabel="بيحمل" aria-busy>
      <Skeleton height={142} radius={radius.lg} />
      <Skeleton width="auto" radius={radius.lg} style={styles.bannerSkeleton} />
      <View style={[styles.circles, styles.bleed]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <View key={i} style={styles.category}>
            <Skeleton width={64} height={64} radius={32} />
            <Skeleton width={48} height={12} />
          </View>
        ))}
      </View>
      {(["dish", "shop", "dish"] as const).map((kind, i) => (
        <View key={i} style={styles.railSkeleton}>
          <View style={styles.railHeaderSkeleton}>
            <Skeleton width={140} height={24} />
            <Skeleton width={40} height={14} />
          </View>
          <View style={[styles.circles, styles.bleed]}>
            {[0, 1, 2].map((j) =>
              kind === "dish" ? (
                <View key={j} style={styles.dishSkeleton}>
                  <Skeleton height={112} radius={radius.md} />
                  <Skeleton width="80%" height={20} />
                  <Skeleton width="50%" height={16} />
                  <Skeleton width={56} height={20} />
                </View>
              ) : (
                <Skeleton key={j} width={260} height={210} radius={radius.lg} />
              ),
            )}
          </View>
        </View>
      ))}
    </View>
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
  skeleton: { flex: 1, overflow: "hidden" },
  bannerSkeleton: { aspectRatio: 2, maxWidth: BANNER_MAX_WIDTH, marginEnd: BANNER_PEEK },
  railSkeleton: { gap: space.sm },
  railHeaderSkeleton: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  dishSkeleton: { width: 150, gap: space.xs },
});
