import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import { router } from "expo-router";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { api } from "@/convex/_generated/api";
import { AppText } from "@/components/app-text";
import { LinkRow } from "@/components/link-row";
import { SignedOut } from "@/components/signed-out";
import { SupportRows } from "@/components/support-rows";
import { DELETE_ACCOUNT_URL, PRIVACY_URL, SUPPORT_PHONE } from "@/constants";
import { useCart } from "@/lib/cart";
import { openPage } from "@/lib/links";
import { useSignOut } from "@/lib/push";
import { clearDrafts } from "@/lib/special-draft";
import { showToast } from "@/lib/toast";
import { card, colors, space } from "@/theme";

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
      {SUPPORT_PHONE ? <SupportRows /> : null}
      <LinkRow icon="information-circle" title="عن توصيل بركة السبع" onPress={() => router.push("/about")} />
      <LinkRow icon="shield-checkmark" title="سياسة الخصوصية" onPress={() => openPage(PRIVACY_URL)} />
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
          <LinkRow icon="person" title="اكتب اسمك" subtitle="عشان المندوب يعرف يسأل عليك" onPress={() => router.push("/sign-in")} />
        </View>
      ) : null}

      <View style={styles.group}>
        <LinkRow
          icon="location"
          title="عناويني"
          subtitle={addresses?.length ? addresses.map((a) => a.street).join(" · ") : undefined}
          onPress={() => router.push("/addresses")}
        />
        <LinkRow icon="receipt" title="طلباتي" onPress={() => router.navigate("/orders")} />
      </View>
      {help}
      {me?.isAdmin ? (
        <View style={styles.group}>
          <LinkRow icon="construct" title="لوحة التحكم" subtitle="بتظهر للأدمن بس" onPress={() => router.push("/admin")} />
        </View>
      ) : null}
      <View style={styles.group}>
        <LinkRow icon="log-out" title="تسجيل الخروج" danger onPress={() => void onSignOut()} />
        <LinkRow icon="trash" title="حذف الحساب" subtitle="هنوريك تطلب الحذف إزاي" danger onPress={() => openPage(DELETE_ACCOUNT_URL)} />
      </View>
    </ScrollView>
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
});
