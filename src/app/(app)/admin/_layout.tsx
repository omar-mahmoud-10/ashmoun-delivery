import Ionicons from "@expo/vector-icons/Ionicons";
import { router, Stack } from "expo-router";
import { Pressable, StyleSheet } from "react-native";
import { sheetOptions } from "@/components/sheet";
import { colors, space, stackScreenOptions } from "@/theme";

export default function AdminLayout() {
  return (
    <Stack screenOptions={stackScreenOptions}>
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
});
