import Ionicons from "@expo/vector-icons/Ionicons";
import { setAudioModeAsync, useAudioRecorderState, type AudioRecorder } from "expo-audio";
import { usePreventRemove } from "expo-router";
import { useEffect, useEffectEvent, useRef } from "react";
import { AppState, Platform, Pressable, StyleSheet, View } from "react-native";
import { MAX_VOICE_SECONDS } from "@/convex/lib/specialOrders";
import { AppText } from "@/components/app-text";
import { haptics } from "@/lib/haptics";
import type { VoiceFile } from "@/lib/special-draft";
import { showToast } from "@/lib/toast";
import { colors, fonts, radius, space } from "@/theme";

const web = Platform.OS === "web";
const MIN_SECONDS = 1;

export function clock(seconds: number) {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

type Props = { recorder: AudioRecorder; onRecorded: (voice: VoiceFile) => void; onCancel: () => void };

/**
 * The row shown while `recorder` is recording. It stops on its own at the longest length the server takes, and going back
 * or leaving the app stops it and keeps what was said.
 */
export function VoiceRecorder({ recorder, onRecorded, onCancel }: Props) {
  const seconds = useAudioRecorderState(recorder, 200).durationMillis / 1000;
  const full = seconds >= MAX_VOICE_SECONDS;
  const stopped = useRef(false);

  async function stop(keep: boolean) {
    if (stopped.current) return;
    stopped.current = true;
    const length = Math.min(recorder.getStatus().durationMillis / 1000, MAX_VOICE_SECONDS);
    await recorder.stop().catch(() => {});
    await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    if (!keep) return onCancel();
    if (length < MIN_SECONDS || !recorder.uri) {
      showToast({ message: "التسجيل قصير، سجل تاني", tone: "error" });
      return onCancel();
    }
    onRecorded({ uri: recorder.uri, seconds: Math.round(length), type: web ? undefined : "audio/mp4" });
  }

  const keep = useEffectEvent(() => void stop(true));
  useEffect(() => {
    if (full) keep();
  }, [full]);

  usePreventRemove(true, () => void stop(true));

  useEffect(() => {
    if (web) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") keep();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    // The browser keeps the microphone on until the recorder is stopped.
    if (!web) return;
    return () => {
      if (!stopped.current) void recorder.stop().catch(() => {});
    };
  }, [recorder]);

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="امسح التسجيل"
        onPress={() => void stop(false)}
        style={({ pressed }) => [styles.icon, pressed && styles.pressed]}>
        <Ionicons name="trash" size={22} color={colors.dangerInk} />
      </Pressable>
      <View style={styles.status}>
        <View style={styles.dot} />
        <AppText variant="subtitle">{clock(seconds)}</AppText>
        <AppText variant="caption" tone="muted">
          بنسجل صوتك، لحد دقيقتين
        </AppText>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="خلصت التسجيل"
        onPress={() => {
          haptics.tap();
          void stop(true);
        }}
        style={({ pressed }) => [styles.done, pressed && styles.pressed]}>
        <Ionicons name="checkmark" size={22} color={colors.onPrimary} />
        <AppText variant="caption" tone="onPrimary" style={styles.doneLabel}>
          خلصت
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 48 },
  icon: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  status: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.sm },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.danger },
  done: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  doneLabel: { fontFamily: fonts.bold },
  pressed: { opacity: 0.7 },
});
