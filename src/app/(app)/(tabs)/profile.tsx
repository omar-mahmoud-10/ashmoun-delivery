import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import { router } from "expo-router";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { AppText } from "@/components/app-text";
import { SignedOut } from "@/components/signed-out";
import { SUPPORT_WHATSAPP } from "@/constants";
import { useCart } from "@/lib/cart";
import { useSignOut } from "@/lib/push";
import { clearDrafts } from "@/lib/special-draft";
import { showToast } from "@/lib/toast";
import { card, colors, radius, space, type IconName } from "@/theme";

export default function Profile() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const addresses = useQuery(api.addresses.mine, isAuthenticated ? {} : "skip");
  const signOut = useSignOut();

  async function onSignOut() {
    try {
      await signOut();
    } catch {
      return showToast({ message: "مقدرناش نخرجك، جرب تاني", icon: "alert-circle", tone: "error" });
    }
    useCart.getState().clear();
    clearDrafts();
    showToast({ message: "خرجت من حسابك", icon: "log-out" });
  }

  const help = (
    <View style={styles.group}>
      {SUPPORT_WHATSAPP ? (
        <Row
          icon="logo-whatsapp"
          title="كلمنا واتساب"
          subtitle="مشكلة في طلب؟ بنرد بسرعة"
          onPress={() => void Linking.openURL(`https://wa.me/${SUPPORT_WHATSAPP}`)}
        />
      ) : null}
      <Row icon="information-circle" title="عن توصيل بركة السبع" onPress={() => router.push("/about")} />
    </View>
  );

  if (!isAuthenticated) {
    return (
      <ScrollView>
        {isLoading ? (
          <ActivityIndicator style={styles.loading} color={colors.primary} />
        ) : (
          <SignedOut icon="person" title="أهلاً بيك" message="سجل الدخول عشان تتابع طلباتك وتحفظ عناوينك." />
        )}
        <View style={styles.guestHelp}>{help}</View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <View style={[styles.card, styles.header]}>
        <View style={styles.avatar}>
          {me?.name ? (
            <AppText variant="title" tone="primaryInk" allowFontScaling={false}>
              {me.name.slice(0, 1)}
            </AppText>
          ) : (
            <Ionicons name="person" size={22} color={colors.primaryInk} />
          )}
        </View>
        <View style={styles.flex}>
          <AppText variant="subtitle">{me?.name}</AppText>
          <AppText variant="caption" tone="muted">
            {me?.phone}
          </AppText>
        </View>
      </View>

      {me?.name === "" ? (
        <View style={styles.group}>
          <Row icon="person" title="اكتب اسمك" subtitle="عشان المندوب يعرف يسأل عليك" onPress={() => router.push("/sign-in")} />
        </View>
      ) : null}

      <View style={styles.group}>
        <Row
          icon="location"
          title="عناويني"
          subtitle={addresses?.length ? addresses.map((a) => a.street).join(" · ") : undefined}
          onPress={() => router.push("/addresses")}
        />
        <Row icon="receipt" title="طلباتي" onPress={() => router.navigate("/orders")} />
      </View>
      {help}
      {me?.isAdmin ? (
        <View style={styles.group}>
          <Row icon="construct" title="لوحة التحكم" subtitle="بتظهر للأدمن بس" onPress={() => router.push("/admin")} />
        </View>
      ) : null}
      <View style={styles.group}>
        <Row icon="log-out" title="تسجيل الخروج" danger onPress={() => void onSignOut()} />
      </View>
    </ScrollView>
  );
}

type RowProps = { icon: IconName; title: string; subtitle?: string; danger?: boolean; onPress: () => void };

function Row({ icon, title, subtitle, danger = false, onPress }: RowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={[styles.rowIcon, danger && styles.rowIconDanger]}>
        <Ionicons name={icon} size={20} color={danger ? colors.dangerInk : colors.primary} />
      </View>
      <View style={styles.flex}>
        <AppText variant="subtitle" tone={danger ? "dangerInk" : "ink"}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {danger ? null : <Ionicons name="chevron-back" size={18} color={colors.faint} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { padding: space.lg, gap: space.md },
  loading: { margin: space.xxl },
  card: { ...card, padding: space.lg },
  flex: { flex: 1 },
  guestHelp: { paddingHorizontal: space.lg },
  header: { flexDirection: "row", alignItems: "center", gap: space.md },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft,
  },
  group: { ...card, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 60, paddingHorizontal: space.lg, paddingVertical: space.sm },
  pressed: { backgroundColor: colors.background },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft,
  },
  rowIconDanger: { backgroundColor: colors.dangerSoft },
});
