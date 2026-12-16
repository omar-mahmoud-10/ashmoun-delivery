import Ionicons from "@expo/vector-icons/Ionicons";
import { useConvexAuth, useQuery } from "convex/react";
import { router, Stack } from "expo-router";
import type { PropsWithChildren } from "react";
import { ActivityIndicator, Pressable, StyleSheet } from "react-native";
import { api } from "@/convex/_generated/api";
import { sheetOptions } from "@/components/sheet";
import { SignedOut } from "@/components/signed-out";
import { Unavailable } from "@/components/unavailable";
import { colors, space, stackScreenOptions } from "@/theme";

function AdminOnly({ children }: PropsWithChildren) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  if (!isLoading && !isAuthenticated) {
    return <SignedOut icon="lock-closed" title="سجل الدخول عشان تفتح لوحة التحكم" message="الصفحة دي للأدمن بس، وهترجعلها بعد ما تدخل." />;
  }
  if (me === undefined) return <ActivityIndicator style={styles.loading} color={colors.primary} />;
  return me?.isAdmin ? children : <Unavailable message="الصفحة دي للأدمن بس" />;
}

export default function AdminLayout() {
  return (
    <Stack screenOptions={stackScreenOptions} screenLayout={({ children }) => <AdminOnly>{children}</AdminOnly>}>
      <Stack.Screen
        name="index"
        options={{
          title: "لوحة التحكم",
          headerLeft: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="رجوع للتطبيق"
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/profile"))}
              hitSlop={12}
              style={styles.back}>
              <Ionicons name="arrow-forward" size={24} color={colors.ink} />
            </Pressable>
          ),
        }}
      />
      <Stack.Screen name="order/[id]" options={{ title: "" }} />
      <Stack.Screen name="special/[id]/index" options={{ title: "" }} />
      <Stack.Screen name="special/[id]/accept" options={sheetOptions} />
      <Stack.Screen name="special/[id]/price" options={sheetOptions} />
      <Stack.Screen name="special-hours" options={{ title: "مواعيد الطلبات الخاصة" }} />
      <Stack.Screen name="drivers" options={{ title: "المندوبين" }} />
      <Stack.Screen name="delivery" options={{ title: "إعدادات التوصيل" }} />
      <Stack.Screen name="payments" options={{ title: "طرق الدفع" }} />
      <Stack.Screen name="shops" options={{ title: "المحلات" }} />
      <Stack.Screen name="home" options={{ title: "الصفحة الرئيسية" }} />
      <Stack.Screen name="shop/[id]" options={{ title: "" }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  back: { padding: space.sm },
  loading: { marginTop: space.xxl },
});
