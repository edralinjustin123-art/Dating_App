import { requireSupabase } from '../lib/supabase';

export async function getNotifications() {
  const client = requireSupabase();
  const { data, error } = await client.from('notifications')
    .select('id, recipient_id, sender_id, type, reference_id, is_read, created_at')
    .order('created_at', { ascending: false }).limit(100);
  if (error) throw error;
  return data || [];
}

export async function getUnreadNotificationCount() {
  const client = requireSupabase();
  const { count, error } = await client.from('notifications').select('id', { count: 'exact', head: true }).eq('is_read', false);
  if (error) throw error;
  return count || 0;
}

export async function markNotificationRead(notificationId = null) {
  const client = requireSupabase();
  const { error } = await client.rpc('mark_notifications_read', { p_notification_id: notificationId });
  if (error) throw error;
}
