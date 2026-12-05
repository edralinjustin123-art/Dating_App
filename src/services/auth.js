import { requireSupabase, throwIfError } from '../lib/supabase';

export async function signIn(email, password) {
  const client = requireSupabase();
  return throwIfError(await client.auth.signInWithPassword({ email: email.trim(), password }));
}

export async function signUp({ name, username, email, password }) {
  const client = requireSupabase();
  return throwIfError(await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        display_name: name.trim(),
        ...(username?.trim() ? { username: username.trim().toLowerCase() } : {}),
      },
    },
  }));
}

export async function checkUsernameAvailability(username) {
  const client = requireSupabase();
  const { data, error } = await client.rpc('is_username_available', { p_username: username });
  if (error) throw error;
  return data === true;
}

export async function signOut() {
  const client = requireSupabase();
  return throwIfError(await client.auth.signOut());
}

export async function requestPasswordReset(email, redirectTo) {
  const client = requireSupabase();
  return throwIfError(await client.auth.resetPasswordForEmail(email.trim(), { redirectTo }));
}

export async function updatePassword(password) {
  const client = requireSupabase();
  return throwIfError(await client.auth.updateUser({ password }));
}

export async function signInWithProvider(provider, redirectTo) {
  const client = requireSupabase();
  return throwIfError(await client.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  }));
}

export async function exchangeOAuthCode(url) {
  const client = requireSupabase();
  return throwIfError(await client.auth.exchangeCodeForSession(url));
}
