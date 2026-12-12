import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { MAX_PHOTOS } from "@/convex/lib/specialOrders";
import { AppText } from "@/components/app-text";
import { addPhotos, takePhoto, useSpecialDraft } from "@/lib/special-draft";
import { useSpecialClosed } from "@/lib/special-orders";
import { showToast } from "@/lib/toast";
import { card, colors, radius, space } from "@/theme";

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
    <View style={[styles.card, closed ? styles.cardClosed : null]}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="اطلب أي حاجة"
        onPress={openRequest}
        style={({ pressed }) => [styles.heading, pressed && styles.pressed]}>
        <View style={styles.badge}>
          <Ionicons name="chatbubble-ellipses" size={26} color={colors.onPrimary} />
        </View>
        <View style={styles.grow}>
          <AppText variant="title">اطلب أي حاجة</AppText>
          <AppText variant="caption" tone={closed ? "dangerInk" : "mutedInk"}>
            {closed ?? "مش لاقي طلبك؟ اكتبه أو صوّره وإحنا نجيبه لك"}
          </AppText>
        </View>
      </Pressable>
      {closed ? null : (
        <View style={styles.inputRow}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="اكتب طلبك"
            onPress={openRequest}
            style={({ pressed }) => [styles.input, pressed && styles.pressed]}>
            <AppText tone="mutedInk" numberOfLines={1}>
              محتاج إيه النهارده؟
            </AppText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="صوّر طلبك"
            onPress={() => void startWithPhoto()}
            style={({ pressed }) => [styles.camera, pressed && styles.pressed]}>
            <Ionicons name="camera" size={24} color={colors.onPrimary} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...card, gap: space.md, padding: space.lg, borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.primarySoft },
  cardClosed: { borderColor: colors.border, backgroundColor: colors.surface },
  heading: { flexDirection: "row", alignItems: "center", gap: space.md },
  badge: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  grow: { flex: 1 },
  inputRow: { flexDirection: "row", gap: space.sm },
  input: {
    flex: 1,
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  camera: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  pressed: { opacity: 0.8 },
});
