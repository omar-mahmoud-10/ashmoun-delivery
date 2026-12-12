import { Stack } from "expo-router";
import { Linking, Pressable, ScrollView, StyleSheet } from "react-native";
import { AppText } from "@/components/app-text";
import { Brand } from "@/components/brand";
import { DELIVERY_AREA } from "@/constants";
import { space } from "@/theme";

export default function About() {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: "عن توصيل بركة السبع" }} />
      <Brand />
      <AppText>{DELIVERY_AREA}، من محلات المدينة لحد باب البيت.</AppText>
      <AppText tone="muted">الدفع كاش للمندوب لما الطلب يوصلك.</AppText>
      <Pressable accessibilityRole="link" onPress={() => void Linking.openURL("https://www.openstreetmap.org/copyright")} style={({ pressed }) => [styles.credit, pressed && styles.pressed]}>
        <AppText variant="caption" tone="muted" style={styles.link}>
          حدود منطقة التوصيل: © OpenStreetMap contributors
        </AppText>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, paddingTop: 0, gap: space.md },
  credit: { minHeight: 44, justifyContent: "center" },
  link: { textDecorationLine: "underline" },
  pressed: { opacity: 0.6 },
});
