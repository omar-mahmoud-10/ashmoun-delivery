import { useMutation } from "convex/react";
import * as ImagePicker from "expo-image-picker";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

export type LocalFile = { uri: string; type?: string };

function storageIdFrom(json: unknown) {
  if (typeof json === "object" && json !== null && "storageId" in json && typeof json.storageId === "string") {
    return json.storageId as Id<"_storage">;
  }
  throw new Error("upload response has no storageId");
}

export async function uploadFile(uploadUrl: string, file: LocalFile) {
  const body = await (await fetch(file.uri)).blob();
  const response = await fetch(uploadUrl, {
    method: "POST",
    headers: { "Content-Type": file.type ?? (body.type || "image/jpeg") },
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
