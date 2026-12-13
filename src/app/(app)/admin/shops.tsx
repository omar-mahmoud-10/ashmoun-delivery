import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "convex/react";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { AdminGrid, adminPage } from "@/components/admin-grid";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { FormScreen } from "@/components/form-screen";
import { PhotoBox } from "@/components/photo-box";
import { ToggleRow } from "@/components/toggle-row";
import { ShopStatusBadge, shopState, todayHoursLabel } from "@/components/shop-status";
import { errorMessage } from "@/lib/errors";
import { showToast } from "@/lib/toast";
import { usePhotoUpload } from "@/lib/upload";
import { useNow } from "@/lib/use-now";
import { card, colors, space } from "@/theme";

export default function AdminShops() {
  const shops = useQuery(api.catalog.shops, {});
  const [error, setError] = useState<string | null>(null);
  const setPaused = useMutation(api.adminCatalog.setShopPaused);
  const setShopPhoto = useMutation(api.adminCatalog.setShopPhoto);
  const uploadPhoto = usePhotoUpload();
  const [uploadingId, setUploadingId] = useState<Id<"shops"> | null>(null);
  const now = useNow();
  async function changePhoto(shopId: Id<"shops">) {
    setUploadingId(shopId);
    try {
      const storageId = await uploadPhoto();
      const rejected = storageId === null ? null : await setShopPhoto({ shopId, storageId });
      if (rejected) showToast({ message: rejected, tone: "error" });
      else if (storageId !== null) showToast({ message: "التعديل اتحفظ", icon: "checkmark-circle" });
    } catch (e) {
      showToast({ message: errorMessage(e, "الصورة ماترفعتش، جرب تاني"), tone: "error" });
    } finally {
      setUploadingId(null);
    }
  }

  if (shops === undefined) return <ActivityIndicator style={styles.loading} color={colors.primary} />;

  return (
    <FormScreen contentStyle={[styles.content, adminPage]}>
      {error ? <AppText tone="danger">{error}</AppText> : null}
      <AdminGrid>
        {shops.map((shop) => (
          <View key={shop._id} style={styles.card}>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.push({ pathname: "/admin/shop/[id]", params: { id: shop._id } })}
              style={styles.row}>
              <PhotoBox imageUrl={shop.imageUrl} size={48} />
              <View style={styles.body}>
                <AppText variant="subtitle">{shop.name}</AppText>
                <AppText variant="caption" tone="mutedInk">
                  {todayHoursLabel(shop, now)} · تعديل المنيو
                </AppText>
              </View>
              <ShopStatusBadge state={shopState(shop, now)} />
              <Ionicons name="chevron-back" size={16} color={colors.faint} />
            </Pressable>
            <ToggleRow
              label="إيقاف مؤقت"
              value={shop.paused}
              warn
              onValueChange={(paused) => {
                setError(null);
                void setPaused({ shopId: shop._id, paused }).catch((e) => setError(errorMessage(e)));
              }}
            />
            <Button
              kind="secondary"
              label={shop.imageUrl ? "غير صورة الغلاف" : "ضيف صورة غلاف"}
              loading={uploadingId === shop._id}
              disabled={uploadingId !== null}
              onPress={() => void changePhoto(shop._id)}
            />
          </View>
        ))}
      </AdminGrid>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space.xxl },
  content: { padding: space.lg, gap: space.md },
  card: {
    flexGrow: 1,
    gap: space.xs,
    padding: space.md,
    ...card,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  body: { flex: 1 },
});
