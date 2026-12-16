import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { MAX_FILE_BYTES } from "@/convex/lib/files";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { fetchWithin } from "./fetch-within";

export type LocalFile = { uri: string; type?: string };

function storageIdFrom(json: unknown) {
  if (typeof json === "object" && json !== null && "storageId" in json && typeof json.storageId === "string") {
    return json.storageId as Id<"_storage">;
  }
  throw new Error("upload response has no storageId");
}

// The web picker hands over whatever file was picked: it may not open, and it ignores `quality`.
async function webPhoto(photo: Blob) {
  const bitmap = await createImageBitmap(photo).catch(() => null);
  if (bitmap === null) throw new ConvexError("الصورة دي مش بتفتح، اختار صورة تانية");
  if (photo.size <= MAX_FILE_BYTES) return photo;
  const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return await canvas.convertToBlob({ type: "image/jpeg", quality: 0.7 });
}

export async function uploadFile(uploadUrl: string, file: LocalFile) {
  const original = await (await fetch(file.uri)).blob();
  const body = Platform.OS === "web" && file.type?.startsWith("image/") ? await webPhoto(original) : original;
  const response = await fetchWithin(120_000)(uploadUrl, {
    method: "POST",
    headers: { "Content-Type": body === original ? (file.type ?? (body.type || "image/jpeg")) : body.type },
    body,
  });
  if (!response.ok) throw new Error(`upload failed with ${response.status}`);
  return storageIdFrom(await response.json());
}

/** Opens the photo library and uploads the picked photo, through the picker's crop step unless `crop` is false; resolves to null when the admin cancels. */
export function usePhotoUpload({ crop = true }: { crop?: boolean } = {}) {
  const generateUploadUrl = useMutation(api.adminCatalog.generatePhotoUploadUrl);
  return async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: crop,
      aspect: [4, 3],
      quality: 0.7,
    });
    if (picked.canceled) return null;
    const asset = picked.assets[0];
    return await uploadFile(await generateUploadUrl(), { uri: asset.uri, type: asset.mimeType });
  };
}
