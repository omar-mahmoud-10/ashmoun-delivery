import Ionicons from "@expo/vector-icons/Ionicons";
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import { Image } from "expo-image";
import { useEffect, useRef, useState, type ComponentRef, type Ref } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { MAX_PHOTOS, MAX_TEXT } from "@/convex/lib/specialOrders";
import { Dots } from "@/components/dots";
import { webNoOutline } from "@/components/text-field";
import { offerSettings } from "@/lib/permissions";
import { addPhotos, isEmptyDraft, pickPhotos, takePhoto, type Draft } from "@/lib/special-draft";
import { showToast } from "@/lib/toast";
import type { LocalFile } from "@/lib/upload";
import { colors, fonts, radius, space, type IconName } from "@/theme";
import { VoiceNote } from "./voice-note";
import { VoiceRecorder } from "./voice-recorder";

type Props = {
  draft: Draft;
  onChange: (update: (draft: Draft) => Draft) => void;
  onSend: () => void;
  sending: boolean;
  locked?: boolean;
  /** Whether it is still too early to send, for a draft that is ready. */
  loading?: boolean;
  /** How many more photos the draft can hold, counting those already in it. */
  photoLimit: number;
  withVoice?: boolean;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

export function Composer({ draft, onChange, onSend, sending, locked = false, loading = false, photoLimit, withVoice = false, ref }: Props) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [playing, setPlaying] = useState(false);
  const empty = isEmptyDraft(draft);
  const busy = sending || loading;
  const room = photoLimit - draft.photos.length;

  async function addFrom(source: () => Promise<LocalFile[]>) {
    if (room <= 0) return showToast({ message: `وصلت لأقصى عدد، ${MAX_PHOTOS} صور`, tone: "error" });
    try {
      const photos = await source();
      if (photos.length > 0) onChange((latest) => addPhotos(latest, photos, photoLimit));
      if (photos.length > room) showToast({ message: `أقصى عدد ${MAX_PHOTOS} صور، والباقي ماتضافش`, tone: "error" });
    } catch {
      showToast({ message: "مقدرناش نفتح الصور، حاول تاني", tone: "error" });
    }
  }

  const starting = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function record() {
    if (starting.current) return;
    starting.current = true;
    Keyboard.dismiss();
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        return permission.canAskAgain
          ? showToast({ message: "اسمح بالميكروفون عشان نسجل صوتك", tone: "error" })
          : offerSettings({ title: "الميكروفون مقفول", message: "افتحه للتطبيق من إعدادات الموبايل عشان تسجل طلبك بصوتك." });
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      if (mounted.current) setRecording(true);
      else await recorder.stop();
    } catch {
      if (mounted.current) showToast({ message: "مقدرناش نسجل، حاول تاني", tone: "error" });
    } finally {
      starting.current = false;
    }
  }

  if (recording) {
    return (
      <View style={styles.box}>
        <VoiceRecorder
          recorder={recorder}
          onCancel={() => setRecording(false)}
          onRecorded={(voice) => {
            onChange((latest) => ({ ...latest, voice }));
            setRecording(false);
          }}
        />
      </View>
    );
  }

  return (
    <View style={styles.box}>
      {draft.photos.length > 0 ? (
        <View style={styles.photos}>
          {draft.photos.map((photo) => (
            <View key={photo.uri}>
              <Image source={photo.uri} contentFit="cover" style={styles.photo} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="شيل الصورة"
                disabled={sending}
                onPress={() => onChange((latest) => ({ ...latest, photos: latest.photos.filter((p) => p !== photo) }))}
                style={({ pressed }) => [styles.remove, pressed && styles.pressed]}>
                <View style={styles.removeBadge}>
                  <Ionicons name="close" size={16} color={colors.onPrimary} />
                </View>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {draft.voice ? (
        <View style={styles.voice}>
          <View style={styles.note}>
            <VoiceNote url={draft.voice.uri} seconds={draft.voice.seconds} active={playing} onActivate={() => setPlaying(true)} />
          </View>
          <Tool
            icon="trash"
            label="امسح التسجيل"
            disabled={sending}
            onPress={() => {
              setPlaying(false);
              onChange((latest) => ({ ...latest, voice: null }));
            }}
          />
        </View>
      ) : null}
      <View style={styles.row}>
        <Tool icon="camera" label="صوّر" disabled={sending} onPress={() => void addFrom(takePhoto)} />
        <Tool icon="image" label="صور من الموبايل" disabled={sending} onPress={() => void addFrom(() => pickPhotos(room))} />
        <TextInput
          ref={ref}
          accessibilityLabel="اكتب رسالة"
          placeholder="اكتب رسالة..."
          placeholderTextColor={colors.placeholder}
          cursorColor={colors.primary}
          value={draft.text}
          onChangeText={(text) => onChange((latest) => ({ ...latest, text }))}
          maxLength={MAX_TEXT}
          multiline
          editable={!locked}
          {...webRows}
          style={[styles.input, webNoOutline, webGrowWithText]}
        />
        {withVoice && !empty && draft.text === "" && draft.voice === null ? (
          <Tool icon="mic" label="سجل رسالة صوتية" disabled={sending} onPress={() => void record()} />
        ) : null}
        {withVoice && empty ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="سجل رسالة صوتية"
            onPress={() => void record()}
            style={({ pressed }) => [styles.send, pressed && styles.pressed]}>
            <Ionicons name="mic" size={22} color={colors.onPrimary} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="ابعت"
            accessibilityState={{ disabled: empty || busy, busy }}
            disabled={empty || busy}
            onPress={() => {
              setPlaying(false);
              onSend();
            }}
            style={({ pressed }) => [styles.send, empty && styles.off, pressed && styles.pressed]}>
            {busy ? <Dots color={colors.onPrimary} /> : <Ionicons name="send" size={20} color={colors.onPrimary} style={styles.mirrored} />}
          </Pressable>
        )}
      </View>
    </View>
  );
}

const web = Platform.OS === "web";
// A web text area starts two rows tall, while on Android `rows` also caps the height.
const webRows = web ? { rows: 1 } : {};
// react-native-web keeps a multiline input at its `rows`, where native grows it, and RN's types have no field-sizing.
const webGrowWithText: object = web ? { fieldSizing: "content" } : {};

type ToolProps = { icon: IconName; label: string; disabled: boolean; onPress: () => void };

function Tool({ icon, label, disabled, onPress }: ToolProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.tool, pressed && styles.pressed]}>
      <Ionicons name={icon} size={26} color={colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: space.sm,
    paddingHorizontal: space.sm,
    paddingVertical: space.sm,
  },
  photos: { flexDirection: "row", gap: space.md, paddingHorizontal: space.sm, paddingTop: space.sm },
  photo: { width: 64, height: 64, borderRadius: radius.sm, backgroundColor: colors.border },
  voice: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: space.xs, marginHorizontal: space.sm },
  note: { paddingHorizontal: space.sm, borderRadius: radius.md, backgroundColor: colors.primarySoft },
  remove: { position: "absolute", top: -18, end: -18, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  removeBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ink,
  },
  row: { flexDirection: "row", alignItems: "flex-end" },
  tool: { width: 44, height: 48, alignItems: "center", justifyContent: "center" },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 120,
    marginHorizontal: space.xs,
    paddingHorizontal: space.lg,
    paddingVertical: 11,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    fontFamily: fonts.medium,
    fontSize: 16,
    color: colors.ink,
    // Native RTL already aligns inputs to the right; web inputs use dir="auto".
    textAlign: Platform.OS === "web" ? "right" : undefined,
  },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  mirrored: { transform: [{ scaleX: -1 }] },
  off: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
});
