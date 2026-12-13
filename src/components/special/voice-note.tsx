import Ionicons from "@expo/vector-icons/Ionicons";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useEffect } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText } from "@/components/app-text";
import { colors, radius, space } from "@/theme";
import { clock } from "./voice-recorder";

// `seconds` is the length rounded to the nearest second, so a note can end up to half a second before it.
const ROUNDING = 0.5;

type Props = {
  url: string;
  seconds: number;
  /** Only the active note holds a player, so starting one stops the other. */
  active: boolean;
  onActivate: () => void;
};

export function VoiceNote({ url, seconds, active, onActivate }: Props) {
  if (active) return <ActiveNote url={url} seconds={seconds} />;
  return <NoteRow playing={false} progress={0} label={clock(seconds)} onPress={onActivate} />;
}

function ActiveNote({ url, seconds }: { url: string; seconds: number }) {
  const player = useAudioPlayer(url, { updateInterval: 200 });
  const { playing, currentTime, didJustFinish } = useAudioPlayerStatus(player);
  const ended = !playing && (didJustFinish || currentTime >= seconds - ROUNDING);

  useEffect(() => {
    player.play();
  }, [player]);

  async function toggle() {
    if (playing) return player.pause();
    if (ended) await player.seekTo(0);
    player.play();
  }

  return (
    <NoteRow
      playing={playing}
      progress={ended ? 0 : Math.min(1, currentTime / seconds)}
      label={clock(ended ? seconds : seconds - currentTime)}
      onPress={() => void toggle()}
    />
  );
}

type RowProps = { playing: boolean; progress: number; label: string; onPress: () => void };

function NoteRow({ playing, progress, label, onPress }: RowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={playing ? "وقف التسجيل" : "شغل التسجيل"}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.button}>
        <Ionicons name={playing ? "pause" : "play"} size={20} color={colors.onPrimary} />
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
      </View>
      <AppText variant="caption" tone="mutedInk" style={styles.time}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 44, minWidth: 200, flexDirection: "row", alignItems: "center", gap: space.sm },
  pressed: { opacity: 0.7 },
  button: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  track: { flex: 1, height: 4, borderRadius: radius.pill, overflow: "hidden", backgroundColor: colors.faint },
  fill: { height: "100%", borderRadius: radius.pill, backgroundColor: colors.primary },
  time: { minWidth: 36, textAlign: "center" },
});
