import { requireSupabase } from '../lib/supabase';

export const PROFILE_PHOTO_BUCKET = 'profile-photos';
const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024;
const mimeExtensions = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function uploadProfilePhotoFile(client, userId, asset) {
  const mimeType = resolveImageMimeType(asset);
  const extension = mimeExtensions[mimeType];
  if (!extension) throw new Error('Choose a JPEG, PNG, or WebP image.');
  if (asset.fileSize > MAX_PROFILE_PHOTO_BYTES) throw new Error('Choose an image smaller than 5 MB.');
  if (!asset.base64) throw new Error('Could not read the selected image. Please choose it again.');

  const bytes = decodeBase64(asset.base64);
  if (bytes.byteLength > MAX_PROFILE_PHOTO_BYTES) throw new Error('Choose an image smaller than 5 MB.');

  const path = `${userId}/profile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const { error } = await client.storage.from(PROFILE_PHOTO_BUCKET).upload(path, bytes, {
    contentType: mimeType,
    cacheControl: '3600',
    upsert: false,
  });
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
