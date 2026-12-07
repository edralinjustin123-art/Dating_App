import { requireSupabase } from '../lib/supabase';

export const PROFILE_PHOTO_BUCKET = 'profile-photos';
const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024;
const mimeExtensions = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function uploadProfilePhotoFile(client, userId, asset, slotIndex) {
  const mimeType = resolveImageMimeType(asset);
  if (!mimeExtensions[mimeType]) throw new Error('Choose a JPEG, PNG, or WebP image.');
  if (asset.fileSize > MAX_PROFILE_PHOTO_BYTES) throw new Error('Choose an image smaller than 5 MB.');
  if (!asset.base64) throw new Error('Could not read the selected image. Please choose it again.');

  const bytes = decodeBase64(asset.base64);
  if (bytes.byteLength > MAX_PROFILE_PHOTO_BYTES) throw new Error('Choose an image smaller than 5 MB.');

  const path = `${userId}/slot-${slotIndex}-${Date.now()}.jpg`;
  const { error } = await withTimeout(
    client.storage.from(PROFILE_PHOTO_BUCKET).upload(path, bytes.buffer, {
      contentType: asset.mimeType || 'image/jpeg',
      upsert: true,
    }),
    'Photo upload',
  );
  if (error) throw error;
  return { path };
}

export async function deleteProfilePhotoFile(client, path) {
  const { error } = await client.storage.from(PROFILE_PHOTO_BUCKET).remove([path]);
  return error;
}

export async function getProfilePhotoUrl(path) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const { data } = requireSupabase().storage.from(PROFILE_PHOTO_BUCKET).getPublicUrl(path);
  if (!data?.publicUrl) throw new Error('Could not create a profile photo URL.');
  return data.publicUrl;
}

export function withTimeout(promise, operation) {
  let timeoutId;
  const timeout = new Promise((resolve, reject) => {
    timeoutId = setTimeout(() => reject(new Error(`${operation} timed out after 15 seconds. Check your connection and try again.`)), 15000);
  });
  return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimeout(timeoutId));
}

function resolveImageMimeType(asset) {
  const mimeType = asset?.mimeType?.toLowerCase();
  if (mimeExtensions[mimeType]) return mimeType;
  const extension = asset?.fileName?.split('.').pop()?.toLowerCase();
  return ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' })[extension];
}

function decodeBase64(value) {
  if (typeof globalThis.atob !== 'function') {
    throw new Error('This device cannot read the selected image. Update DateMate and try again.');
  }
  const binary = globalThis.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
