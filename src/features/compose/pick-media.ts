import * as ImagePicker from 'expo-image-picker';

import type { PickedMedia } from '@/core/content/social';

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images', 'videos'],
  quality: 0.85,
  videoMaxDuration: 90,
  allowsEditing: false,
};

function toPicked(asset: ImagePicker.ImagePickerAsset): PickedMedia {
  const type = asset.type === 'video' || asset.type === 'pairedVideo' ? 'video' : 'image';
  const ext = type === 'video' ? 'mp4' : 'jpg';
  const fileName = asset.fileName ?? asset.uri.split('/').pop() ?? `moment.${ext}`;
  return {
    uri: asset.uri,
    fileName,
    mimeType: asset.mimeType ?? (type === 'video' ? 'video/mp4' : 'image/jpeg'),
    type,
    width: asset.width || null,
    height: asset.height || null,
    durationMs: asset.duration ?? null,
  };
}

/** System photo library (no permission prompt needed on iOS 14+ / Android photo picker). */
export async function pickFromLibrary(): Promise<PickedMedia | null> {
  const result = await ImagePicker.launchImageLibraryAsync(OPTIONS);
  const asset = result.canceled ? null : result.assets[0];
  return asset ? toPicked(asset) : null;
}

/** Native camera for a photo or a short video. */
export async function captureWithCamera(): Promise<PickedMedia | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) throw new Error('Allow camera access in Settings to take a photo or video.');
  const result = await ImagePicker.launchCameraAsync(OPTIONS);
  const asset = result.canceled ? null : result.assets[0];
  return asset ? toPicked(asset) : null;
}
