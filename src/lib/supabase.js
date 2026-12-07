import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const chunkSize = 1600;

const authStorage = {
  getItem: async (key) => {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? null;
    const count = Number(await SecureStore.getItemAsync(`${key}.parts`));
    if (!count) return null;
    const parts = await Promise.all(
      Array.from({ length: count }, (_, index) => SecureStore.getItemAsync(`${key}.${index}`)),
    );
    return parts.join('');
  },
  setItem: async (key, value) => {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.setItem(key, value);
      return;
    }
    const previousCount = Number(await SecureStore.getItemAsync(`${key}.parts`)) || 0;
    const parts = [];
    for (let index = 0; index < value.length; index += chunkSize) {
      parts.push(value.slice(index, index + chunkSize));
    }
    await Promise.all(parts.map((part, index) => SecureStore.setItemAsync(`${key}.${index}`, part)));
    await SecureStore.setItemAsync(`${key}.parts`, String(parts.length));
    if (previousCount > parts.length) {
      await Promise.all(
        Array.from({ length: previousCount - parts.length }, (_, index) =>
          SecureStore.deleteItemAsync(`${key}.${parts.length + index}`),
        ),
      );
    }
  },
  removeItem: async (key) => {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.removeItem(key);
      return;
    }
    const count = Number(await SecureStore.getItemAsync(`${key}.parts`)) || 0;
    await Promise.all(
      Array.from({ length: count }, (_, index) => SecureStore.deleteItemAsync(`${key}.${index}`)),
    );
    await SecureStore.deleteItemAsync(`${key}.parts`);
  },
};

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: authStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export function requireSupabase() {
  if (!supabase) {
    throw new Error(
      'DateMate is not connected yet. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to your .env file.',
    );
  }
  return supabase;
}

export function uniqueRealtimeChannelName(name) {
  return `${name}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function throwIfError(result) {
  if (result.error) throw result.error;
  return result.data;
}
