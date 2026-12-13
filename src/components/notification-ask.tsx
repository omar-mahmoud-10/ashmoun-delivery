import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, View } from "react-native";
import { useNotificationAsk } from "@/lib/push";
import { colors, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { Button } from "./button";

export function NotificationAsk() {
  const { needed, ask } = useNotificationAsk();
  if (!needed) return null;
  return (
    <View style={styles.card}>
      <Ionicons name="notifications" size={22} color={colors.primary} />
      <AppText style={styles.text}>فعّل الإشعارات عشان نعرّفك أول ما طلبك يتأكد ويطلع مع المندوب.</AppText>
      <Button size="compact" label="فعّل" accessibilityLabel="فعّل الإشعارات" onPress={ask} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  text: { flex: 1 },
});
