import { StyleSheet, View } from "react-native";
import { AppText } from "@/components/app-text";
import { Sheet } from "@/components/sheet";
import { SupportRows } from "@/components/support-rows";
import { card } from "@/theme";

export default function Help() {
  return (
    <Sheet>
      <AppText variant="title">محتاج مساعدة؟</AppText>
      <View style={styles.group}>
        <SupportRows />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  group: { ...card, overflow: "hidden" },
});
