import Ionicons from "@expo/vector-icons/Ionicons";
import { StatusBar } from "expo-status-bar";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useOffline } from "@/lib/offline";
import { colors, space } from "@/theme";
import { AppText } from "./app-text";

export function OfflineBar() {
  const insets = useSafeAreaInsets();
  if (!useOffline()) return null;

  return (
    <View role="alert" style={[styles.bar, { paddingTop: insets.top + space.sm }]}>
      <StatusBar style="light" />
      <Ionicons name="cloud-offline" size={18} color={colors.onPrimary} />
      <AppText variant="caption" tone="onPrimary">
        مفيش إنترنت، هنكمل أول ما النت يرجع
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
    backgroundColor: colors.ink,
  },
});
