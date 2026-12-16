import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { MAX_PHOTOS, type MessageContent } from "@/convex/lib/specialOrders";
import { offerSettings } from "@/lib/permissions";
import { useSendNow } from "@/lib/send-now";
import { showToast } from "@/lib/toast";
import { uploadFile, uploadPhoto, type LocalFile } from "@/lib/upload";

export type VoiceFile = LocalFile & { seconds: number };
export type Draft = { text: string; photos: LocalFile[]; voice: VoiceFile | null };

export const emptyDraft: Draft = { text: "", photos: [], voice: null };

export function isEmptyDraft({ text, photos, voice }: Draft) {
  return text.trim() === "" && photos.length === 0 && voice === null;
}

// Browser file URLs stop working after a reload.
const storedDraft = (draft: Draft): Draft => (Platform.OS === "web" ? { ...emptyDraft, text: draft.text } : draft);

/** The new request being written. It outlives the screen, so signing in or leaving the app keeps it. */
export const useSpecialDraft = create<Draft>()(
  persist(() => emptyDraft, {
    name: "special-draft",
    storage: createJSONStorage(() => AsyncStorage),
    partialize: storedDraft,
  }),
);

/** Replies being written in special order chats, by order id. */
export const useReplyDrafts = create<Record<string, Draft>>()(
  persist((): Record<string, Draft> => ({}), {
    name: "reply-drafts",
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (drafts) => Object.fromEntries(Object.entries(drafts).map(([orderId, draft]) => [orderId, storedDraft(draft)])),
  }),
);

export function updateReplyDraft(orderId: string, update: (draft: Draft) => Draft) {
  useReplyDrafts.setState(({ [orderId]: draft = emptyDraft, ...others }) => {
    const updated = update(draft);
    return isEmptyDraft(updated) ? others : { ...others, [orderId]: updated };
  }, true);
}

/** Forgets everything typed for a special order, so the next person to use the device doesn't see it. */
export function clearDrafts() {
  useSpecialDraft.setState(emptyDraft);
  useReplyDrafts.setState({}, true);
}

/** Whether an order's reply is on its way. Kept outside the screen, so leaving it mid-send and coming back can't send twice. */
export const useReplySending = create<Record<string, boolean>>(() => ({}));

export function addDraftText(text: string) {
  useSpecialDraft.setState((draft) => {
    const kept = draft.text.trim();
    if (kept.split("\n").includes(text)) return draft;
    return { text: kept === "" ? text : `${kept}\n${text}` };
  });
}

/** Takes `sent` out of a draft, keeping what was added to it since. */
export function withoutSent({ text, photos, voice }: Draft, sent: Draft): Draft {
  return {
    text: text.startsWith(sent.text.trim()) ? text.slice(sent.text.trim().length).trimStart() : text,
    photos: photos.filter(({ uri }) => !sent.photos.some((photo) => photo.uri === uri)),
    voice: voice?.uri === sent.voice?.uri ? null : voice,
  };
}

export function addPhotos(draft: Draft, photos: LocalFile[], limit = MAX_PHOTOS): Draft {
  return { ...draft, photos: [...draft.photos, ...photos].slice(0, limit) };
}

const localFiles = (assets: ImagePicker.ImagePickerAsset[]): LocalFile[] =>
  assets.map(({ uri, mimeType }) => ({ uri, type: mimeType }));

export async function takePhoto() {
  if (Platform.OS !== "web") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      if (permission.canAskAgain) showToast({ message: "اسمح بالكاميرا عشان تصوّر طلبك", tone: "error" });
      else offerSettings({ title: "الكاميرا مقفولة", message: "افتحها للتطبيق من إعدادات الموبايل عشان تصوّر طلبك." });
      return [];
    }
  }
  const taken = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"] });
  return taken.canceled ? [] : localFiles(taken.assets);
}

export async function pickPhotos(limit: number) {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: limit > 1,
    selectionLimit: limit,
  });
  return picked.canceled ? [] : localFiles(picked.assets);
}

const uploaded = new WeakMap<LocalFile, Id<"_storage">>();

/** Uploads a draft's files, once each however many times sending is tried, and returns the messages to send. */
export function useDraftUpload() {
  const sendNow = useSendNow();
  async function upload(file: LocalFile, send: typeof uploadFile) {
    const fileId = uploaded.get(file) ?? (await send(await sendNow().mutation(api.specialOrders.generateUploadUrl, {}), file));
    uploaded.set(file, fileId);
    return fileId;
  }

  return async ({ text, photos, voice }: Draft) => {
    const [photoIds, audioId] = await Promise.all([
      Promise.all(photos.map((photo) => upload(photo, uploadPhoto))),
      voice ? upload(voice, uploadFile) : null,
    ]);
    const messages: MessageContent[] = [];
    if (photoIds.length > 0) messages.push({ kind: "photos", photoIds });
    if (text.trim() !== "") messages.push({ kind: "text", text });
    if (voice && audioId) messages.push({ kind: "voice", audioId, seconds: voice.seconds });
    return messages;
  };
}
