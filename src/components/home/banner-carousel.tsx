import type { FunctionReturnType } from "convex/server";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import type { api } from "@/convex/_generated/api";
import { PhotoBox } from "@/components/photo-box";
import { radius, space } from "@/theme";

type Banner = FunctionReturnType<typeof api.home.home>["banners"][number];

export const BANNER_MAX_WIDTH = 520;
export const BANNER_PEEK = 28;
const WEB = Platform.OS === "web";

function open({ link }: Banner) {
  switch (link.kind) {
    case "shop":
      return router.push({ pathname: "/shop/[id]", params: { id: link.shopId } });
    case "section":
      return router.push({ pathname: "/home-section/[id]", params: { id: link.sectionId } });
    case "none":
      return;
    default: {
      const _exhaustive: never = link;
      return _exhaustive;
    }
  }
}

export function BannerCarousel({ banners }: { banners: Banner[] }) {
  const window = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  if (banners.length === 0) return null;
  const inset = WEB ? 0 : space.lg;
  const width = measured ?? window.width;
  const pageWidth = Math.min(BANNER_MAX_WIDTH, width - inset * 2 - (banners.length > 1 ? BANNER_PEEK : 0));
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      pagingEnabled={WEB}
      snapToInterval={pageWidth + space.md}
      decelerationRate="fast"
      disableIntervalMomentum
      onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}
      contentContainerStyle={[styles.row, !WEB && styles.inset]}
      style={!WEB && styles.bleed}>
      {banners.map((banner, index) => (
        <Pressable
          key={banner._id}
          accessibilityRole={banner.link.kind === "none" ? "image" : "link"}
          accessibilityLabel={`عرض ${index + 1} من ${banners.length}`}
          disabled={banner.link.kind === "none"}
          onPress={() => open(banner)}
          style={({ pressed }) => [styles.slide, { width: pageWidth }, pressed && styles.pressed]}>
          <PhotoBox imageUrl={banner.imageUrl} style={styles.photo} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -space.lg },
  row: { gap: space.md },
  inset: { paddingHorizontal: space.lg },
  slide: { aspectRatio: 2, borderRadius: radius.lg, overflow: "hidden" },
  photo: { ...StyleSheet.absoluteFill, borderRadius: 0 },
  pressed: { opacity: 0.9 },
});
