import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { fetchWithin } from "./fetch-within";

const MAX_PHOTO_WIDTH = 1080;

export type LocalFile = { uri: string; type?: string };

function storageIdFrom(json: unknown) {
  if (typeof json === "object" && json !== null && "storageId" in json && typeof json.storageId === "string") {
    return json.storageId as Id<"_storage">;
  }
  throw new Error("upload response has no storageId");
}

async function shrinkPhoto(uri: string): Promise<LocalFile> {
  const photo = await ImageManipulator.manipulate(uri, { maxWidth: MAX_PHOTO_WIDTH })
    .renderAsync()
    .catch(() => {
      throw new ConvexError("الصورة دي مش بتفتح، اختار صورة تانية");
    });
  const save = async (format: SaveFormat) => ({
    uri: (await photo.saveAsync({ format, compress: 0.7 })).uri,
    type: `image/${format}`,
  });
  // Safari can't encode WebP: https://developer.mozilla.org/docs/Web/API/HTMLCanvasElement/toBlob#browser_compatibility
  return await save(SaveFormat.WEBP).catch(() => save(SaveFormat.JPEG));
}

export async function uploadFile(uploadUrl: string, file: LocalFile) {
  const body = await (await fetch(file.uri)).blob();
  const response = await fetchWithin(120_000)(uploadUrl, {
    method: "POST",
    headers: { "Content-Type": file.type ?? body.type },
    body,
  });
  if (!response.ok) throw new Error(`upload failed with ${response.status}`);
  return storageIdFrom(await response.json());
}

export async function uploadPhoto(uploadUrl: string, { uri }: Pick<LocalFile, "uri">) {
  return await uploadFile(uploadUrl, await shrinkPhoto(uri));
}

/** Opens the photo library and uploads the picked photo, through the picker's crop step unless `crop` is false; resolves to null when the admin cancels. */
export function usePhotoUpload({ crop = true }: { crop?: boolean } = {}) {
  const generateUploadUrl = useMutation(api.adminCatalog.generatePhotoUploadUrl);
  return async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: crop,
      aspect: [4, 3],
    });
    if (picked.canceled) return null;
    return await uploadPhoto(await generateUploadUrl(), picked.assets[0]);
  };
}
