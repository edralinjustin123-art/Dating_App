import { requireSupabase } from '../lib/supabase';

export async function getPublicAppSettings() {
  const { data, error } = await requireSupabase().from('app_settings')
    .select('key, value').in('key', ['welcome_message', 'announcement_text']);
  if (error) throw error;
  return Object.fromEntries((data || []).map((item) => [item.key, item.value]));
}
