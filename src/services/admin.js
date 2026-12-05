import { requireSupabase } from '../lib/supabase';

export async function isAdminUser() {
  const client = requireSupabase();
  const { data, error } = await client.rpc('user_is_admin');
  if (error) throw error;
  return data === true;
}

export async function getAdminDashboard() {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_dashboard_stats');
  if (error) throw error;
  return data;
}

export async function getAdminMembers(search = '', status = 'all', limit = 40) {
  const { data, error } = await requireSupabase().rpc('admin_get_members', {
    p_search: search.trim(),
    p_status: status,
    p_limit: limit,
  });
  if (error) throw error;
  return data || [];
}

export async function getAdminReports() {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_get_reports');
  if (error) throw error;
  return data || [];
}

export async function getAdminVerifications() {
  const { data, error } = await requireSupabase().rpc('admin_get_verifications');
  if (error) throw error;
  return data || [];
}

export async function getAdminActivity(limit = 8) {
  const { data, error } = await requireSupabase().rpc('admin_get_activity', { p_limit: limit });
  if (error) throw error;
  return data || [];
}

export async function getAdminMemberNotes(userId) {
  const { data, error } = await requireSupabase().rpc('admin_get_member_notes', { p_user_id: userId });
  if (error) throw error;
  return data || [];
}

export async function addAdminMemberNote(userId, note) {
  const { error } = await requireSupabase().rpc('admin_add_member_note', {
    p_user_id: userId,
    p_note: note,
  });
  if (error) throw error;
}

export async function verifyAdminMember(userId) {
  const { error } = await requireSupabase().rpc('admin_set_member_verified', { p_user_id: userId });
  if (error) throw error;
}

export async function reviewAdminVerification(verificationId, decision) {
  const { error } = await requireSupabase().rpc('admin_review_verification', {
    p_verification_id: verificationId,
    p_decision: decision,
  });
  if (error) throw error;
}

export async function reviewAdminReport(reportId, action) {
  const { error } = await requireSupabase().rpc('admin_review_report', {
    p_report_id: reportId,
    p_action: action,
  });
  if (error) throw error;
}

export async function getAdminImageUrl(path, bucket = 'profile-photos') {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  if (!['profile-photos', 'verification-selfies', 'chat-images', 'chat-photos'].includes(bucket)) {
    throw new Error('Unsupported administrator image bucket.');
  }
  const client = requireSupabase();
  const { data, error } = await client.storage.from(bucket).createSignedUrl(path, 15 * 60);
  if (!error) return data.signedUrl;
  if (bucket === 'chat-photos') {
    const legacyResult = await client.storage.from('chat-images').createSignedUrl(path, 15 * 60);
    if (legacyResult.error) throw legacyResult.error;
    return legacyResult.data.signedUrl;
  }
  throw error;
}

export async function getAdminUsers(search = '', limit = 100) {
  const client = requireSupabase();
  let query = client.from('profiles')
    .select('id, username, display_name, account_status, created_at')
    .order('created_at', { ascending: false }).limit(Math.min(Math.max(Math.floor(limit), 1), 100));
  if (search.trim()) query = query.or(`display_name.ilike.%${search.trim()}%,username.ilike.%${search.trim()}%`);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function setAccountStatus(userId, status) {
  const client = requireSupabase();
  const { error } = await client.rpc('admin_set_account_status', { p_user_id: userId, p_status: status });
  if (error) throw error;
}

export async function updateReportStatus(reportId, status) {
  const client = requireSupabase();
  const { error } = await client.from('reports').update({ status }).eq('id', reportId);
  if (error) throw error;
}

export async function getApplicationSettings() {
  const client = requireSupabase();
  const { data, error } = await client.from('app_settings').select('key, value, updated_at').order('key');
  if (error) throw error;
  return data || [];
}

export async function updateApplicationSetting(key, value) {
  const client = requireSupabase();
  const { error } = await client.from('app_settings').upsert({ key, value });
  if (error) throw error;
}
