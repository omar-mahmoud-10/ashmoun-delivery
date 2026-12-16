import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, View } from "react-native";
import { colors, radius, space } from "@/theme";
import { AppText } from "./app-text";

export function Brand() {
  return (
    <View style={styles.brand}>
      <View style={styles.mark}>
        <Ionicons name="bicycle" size={38} color={colors.primary} />
      </View>
      <AppText variant="display">توصيل بركة السبع</AppText>
      <AppText tone="muted">أكلك وطلباتك من محلات بركة السبع لحد باب البيت.</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { gap: space.sm, paddingTop: space.xxl, paddingBottom: space.lg },
  mark: {
    width: 72,
    height: 72,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
});
