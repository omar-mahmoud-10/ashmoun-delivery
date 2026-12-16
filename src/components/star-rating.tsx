import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { errorMessage } from "@/lib/errors";
import { haptics } from "@/lib/haptics";
import { showToast } from "@/lib/toast";
import { colors } from "@/theme";

const STARS = [1, 2, 3, 4, 5] as const;
const GOLD = "#F2A20C";

type Props = { label?: string; rating?: number; onRate?: (stars: number) => Promise<unknown>; size?: number };

/** Stars to tap once. With a `rating` already given, or without `onRate`, they only show it. */
export function StarRating({ label = "تقييم الطلب", rating, onRate, size = 32 }: Props) {
  const [sending, setSending] = useState<number | null>(null);
  const shown = rating ?? sending ?? 0;
  const locked = onRate === undefined || rating !== undefined || sending !== null;

  async function send(stars: number) {
    if (onRate === undefined) return;
    haptics.tap();
    setSending(stars);
    try {
      await onRate(stars);
      showToast({ message: "شكراً على تقييمك", icon: "star" });
    } catch (e) {
      showToast({ message: errorMessage(e), tone: "error" });
    } finally {
      setSending(null);
    }
  }

  return (
    <View role="radiogroup" aria-label={label} style={styles.row}>
      {STARS.map((stars) => (
        <Pressable
          key={stars}
          accessibilityRole="radio"
          accessibilityLabel={`${stars} من 5 نجوم`}
          aria-checked={stars === shown}
          disabled={locked}
          hitSlop={4}
          onPress={() => void send(stars)}
          style={({ pressed }) => [styles.star, { width: size + 8, height: size + 8 }, pressed && styles.pressed]}>
          <Ionicons name={stars <= shown ? "star" : "star-outline"} size={size} color={stars <= shown ? GOLD : colors.faint} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "center" },
  star: { alignItems: "center", justifyContent: "center" },
  pressed: { transform: [{ scale: 0.9 }] },
});
