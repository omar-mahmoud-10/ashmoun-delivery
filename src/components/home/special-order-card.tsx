import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { MAX_PHOTOS } from "@/convex/lib/specialOrders";
import { AppText } from "@/components/app-text";
import { addPhotos, takePhoto, useSpecialDraft } from "@/lib/special-draft";
import { useSpecialClosed } from "@/lib/special-orders";
import { showToast } from "@/lib/toast";
import { colors, fonts, radius, space } from "@/theme";

const openRequest = () => router.push("/special/new");

async function startWithPhoto() {
  if (useSpecialDraft.getState().photos.length >= MAX_PHOTOS) return openRequest();
  try {
    const photos = await takePhoto();
    if (photos.length === 0) return;
    useSpecialDraft.setState((draft) => addPhotos(draft, photos));
    openRequest();
  } catch {
    showToast({ message: "مقدرناش نفتح الكاميرا، حاول تاني", tone: "error" });
  }
}

export function SpecialOrderCard() {
  const closed = useSpecialClosed();
  return (
    <View style={styles.ask}>
      <AppText variant="subtitle" style={styles.title}>
        مش لاقي طلبك؟ إحنا نجيبه لك
      </AppText>
      {closed ? (
        <View style={[styles.input, styles.closed]}>
          <AppText variant="caption" tone="dangerInk" style={styles.shrink}>
            {closed}
          </AppText>
        </View>
      ) : (
        <View style={styles.input}>
          <Pressable accessibilityRole="link" onPress={openRequest} style={({ pressed }) => [styles.write, pressed && styles.writePressed]}>
            <Ionicons name="chatbubble-ellipses" size={20} color={colors.primary} />
            <AppText tone="mutedInk" numberOfLines={1} style={styles.shrink}>
              اكتب أو صوّر اللي محتاجه
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="صوّر طلبك"
            onPress={() => void startWithPhoto()}
            style={({ pressed }) => [styles.cameraTarget, pressed && styles.pressed]}>
            <View style={styles.camera}>
              <Ionicons name="camera" size={20} color={colors.onPrimary} />
            </View>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ask: { gap: space.xs },
  title: { fontFamily: fonts.bold },
  input: {
    flexDirection: "row",
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  closed: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  write: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
  },
  writePressed: { opacity: 0.6 },
  shrink: { flexShrink: 1 },
  cameraTarget: { width: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.pill },
  camera: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  pressed: { opacity: 0.8 },
});
