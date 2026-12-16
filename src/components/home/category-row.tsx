import type { FunctionReturnType } from "convex/server";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { api } from "@/convex/_generated/api";
import { AppText } from "@/components/app-text";
import { PhotoBox } from "@/components/photo-box";
import { Skeleton } from "@/components/skeleton";
import { fonts, radius, space } from "@/theme";

type Category = FunctionReturnType<typeof api.catalog.categories>[number];

const SIDE = 92;
const PICTURE = 50;
const TINTS = ["#FFDCC8", "#D6EEDB", "#FFEBB0", "#F0DCC6", "#D5E6FA"];

export function CategoryRow({ categories }: { categories: Category[] }) {
  if (categories.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.bleed}>
      {categories.map(({ _id, name, cutoutUrl, imageUrl }, index) => (
        <Pressable
          key={_id}
          accessibilityRole="link"
          onPress={() => router.push({ pathname: "/category/[id]", params: { id: _id } })}
          style={({ pressed }) => [
            styles.card,
            { backgroundColor: TINTS[index % TINTS.length] },
            pressed && styles.pressed,
          ]}>
          {cutoutUrl === undefined ? (
            <PhotoBox imageUrl={imageUrl} size={PICTURE} />
          ) : (
            <Image
              source={cutoutUrl}
              contentFit="contain"
              transition={{ duration: 250, skipOnCacheHit: "memory" }}
              accessibilityIgnoresInvertColors
              style={styles.cutout}
            />
          )}
          <AppText variant="caption" numberOfLines={1} style={styles.name}>
            {name}
          </AppText>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function CategoryRowSkeleton() {
  return (
    <View style={[styles.row, styles.bleed]}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} width={SIDE} height={SIDE} radius={radius.lg} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -space.lg },
  row: { flexDirection: "row", gap: space.md, paddingHorizontal: space.lg },
  card: {
    width: SIDE,
    minHeight: SIDE,
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    gap: space.xs,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.85 },
  cutout: { width: "100%", height: PICTURE },
  name: { fontFamily: fonts.bold },
});
