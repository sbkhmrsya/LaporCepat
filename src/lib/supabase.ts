import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

declare const process: { env: { EXPO_PUBLIC_SUPABASE_URL?: string; EXPO_PUBLIC_SUPABASE_ANON_KEY?: string } };

const rawUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '').trim();
export const supabaseConfigured = Boolean(rawUrl && anonKey);

const CHUNK_SIZE = 1800;
const safeKey = (key: string): string => key.replace(/[^a-zA-Z0-9._-]/g, '_');

const secureAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    const base = safeKey(key);
    const countRaw = await SecureStore.getItemAsync(`${base}.chunks`);
    if (countRaw) {
      const count = Number(countRaw);
      if (Number.isFinite(count) && count > 0) {
        const parts: string[] = [];
        for (let i = 0; i < count; i++) {
          const part = await SecureStore.getItemAsync(`${base}.${i}`);
          if (part == null) return null;
          parts.push(part);
        }
        return parts.join('');
      }
    }
    return SecureStore.getItemAsync(base);
  },
  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
      return;
    }
    const base = safeKey(key);
    if (value.length <= CHUNK_SIZE) {
      await SecureStore.deleteItemAsync(`${base}.chunks`).catch(() => {});
      await SecureStore.setItemAsync(base, value);
      return;
    }
    const chunks: string[] = [];
    for (let i = 0; i < value.length; i += CHUNK_SIZE) {
      chunks.push(value.slice(i, i + CHUNK_SIZE));
    }
    await SecureStore.setItemAsync(`${base}.chunks`, String(chunks.length));
    for (let i = 0; i < chunks.length; i++) {
      await SecureStore.setItemAsync(`${base}.${i}`, chunks[i]);
    }
    await SecureStore.deleteItemAsync(base).catch(() => {});
  },
  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
      return;
    }
    const base = safeKey(key);
    const countRaw = await SecureStore.getItemAsync(`${base}.chunks`).catch(() => null);
    if (countRaw) {
      const count = Number(countRaw);
      if (Number.isFinite(count) && count > 0) {
        for (let i = 0; i < count; i++) {
          await SecureStore.deleteItemAsync(`${base}.${i}`).catch(() => {});
        }
      }
      await SecureStore.deleteItemAsync(`${base}.chunks`).catch(() => {});
    }
    await SecureStore.deleteItemAsync(base).catch(() => {});
  },
};

export const supabase = createClient(rawUrl || 'https://placeholder.supabase.co', anonKey || 'placeholder-anon-key', {
  auth: { storage: secureAuthStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});
