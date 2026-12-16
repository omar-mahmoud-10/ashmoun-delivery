import { Alert, Linking } from "react-native";

export function offerSettings({ title, message }: { title: string; message: string }) {
  Alert.alert(
    title,
    message,
    [
      { text: "مش دلوقتي", style: "cancel" },
      { text: "افتح الإعدادات", onPress: () => void Linking.openSettings() },
    ],
    { cancelable: true },
  );
}
