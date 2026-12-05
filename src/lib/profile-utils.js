export function getAge(birthday) {
  if (!birthday) return null;
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthday));
  if (!parts) return null;
  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const day = Number(parts[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  const today = new Date();
  let age = today.getFullYear() - date.getFullYear();
  const monthDifference = today.getMonth() - date.getMonth();
  if (monthDifference < 0 || (monthDifference === 0 && today.getDate() < date.getDate())) age -= 1;
  return age;
}

export function isProfileComplete(profile) {
  return Boolean(
    profile?.display_name
    && profile?.birthday
    && profile?.interests?.length >= 3
    && profile?.hobbies?.length > 0
    && (profile?.profile_photo || profile?.photoUrl),
  );
}

export function normalizeProfile(row, photoUrl = null) {
  if (!row) return null;
  return {
    ...row,
    name: row.display_name || 'DateMate member',
    age: Number.isFinite(row.age) ? row.age : getAge(row.birthday),
    description: row.bio || '',
    photoUrl,
    photo: photoUrl,
    photos: Array.isArray(row.photos) ? row.photos : [],
  };
}

export async function signedPhotoUrl(client, path, bucket = 'profile-photos') {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const { data, error } = await client.storage.from(bucket).createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}
