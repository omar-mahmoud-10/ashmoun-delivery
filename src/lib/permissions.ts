import { Alert, Linking } from "react-native";

/** For a permission the phone won't ask about again: says what it is for and opens the app's settings page. */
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
