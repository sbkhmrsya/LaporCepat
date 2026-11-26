import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import * as auth from '../services/authService';
import type { AuthUser, SessionResult, RegisterData } from '../services/authService';
import { supabase, supabaseConfigured } from '../services/supabaseClient';

const authAuthTest = auth.authTest;

export interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  bioEnabled: boolean;
  isAuthenticated: boolean;
  login: (id: string, pw: string) => Promise<any>;
  register: (data: RegisterData) => Promise<any>;
  loginDemo: () => Promise<any>;
  loginBiometric: () => Promise<any>;
  logout: () => Promise<void>;
  authTest: typeof authAuthTest;
  toggleBiometric: (on: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [bioEnabled, setBioEnabled] = useState(false);

  useEffect(() => {
    let alive = true;
    if (supabaseConfigured) {
      const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!alive) return;
        const u = session?.user;
        setUser(u ? { id: u.id, nama: String(u.user_metadata?.nama || u.email || 'Warga'), username: String(u.user_metadata?.username || ''), email: u.email || '' } : null);
        setToken(session?.access_token || null);
        setLoading(false);
      });
      supabase.auth.getSession().then(({ data }) => {
        if (!alive) return;
        const session = data.session; const u = session?.user;
        setUser(u ? { id: u.id, nama: String(u.user_metadata?.nama || u.email || 'Warga'), username: String(u.user_metadata?.username || ''), email: u.email || '' } : null);
        setToken(session?.access_token || null); setLoading(false);
      }).catch(() => { if (alive) setLoading(false); });
      return () => { alive = false; listener.subscription.unsubscribe(); };
    }
    auth.restoreSession()
      .then((u: SessionResult | null) => { if (alive) { setUser(u); setToken(u?.token ?? null); } })
      .catch(() => { if (alive) { setUser(null); setToken(null); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!user) { setBioEnabled(false); return; }
    auth.isBiometricEnabledFor(user.email).then(setBioEnabled).catch(() => setBioEnabled(false));
  }, [user]);

  const value: AuthContextValue = useMemo(() => ({
    user,
    token,
    loading,
    bioEnabled,
    isAuthenticated: !!user && !!token,
    login: async (id: string, pw: string) => { if (supabaseConfigured) { const { data, error } = await supabase.auth.signInWithPassword({ email: id, password: pw }); if (error) throw error; const u = data.user!; const r = { id: u.id, nama: String(u.user_metadata?.nama || u.email || 'Warga'), username: String(u.user_metadata?.username || ''), email: u.email || '', token: data.session?.access_token || '' }; setUser(r); setToken(r.token); return r; } const r = await auth.login(id, pw); setUser(r.user || r); setToken(r.token); return r; },
    register: async (data: RegisterData) => { if (supabaseConfigured) { const { data: result, error } = await supabase.auth.signUp({ email: data.email || '', password: data.password || '', options: { data: { nama: data.nama || '', username: data.username || '' } } }); if (error) throw error; if (result.session && result.user) { const r = { id: result.user.id, nama: String(result.user.user_metadata?.nama || result.user.email || 'Warga'), username: String(result.user.user_metadata?.username || ''), email: result.user.email || '', token: result.session.access_token }; setUser(r); setToken(r.token); return r; } return { message: 'Pendaftaran berhasil. Silakan verifikasi email sebelum masuk.' }; } const r = await auth.register(data); setUser(r.user || r); setToken(r.token); return r; },
    loginDemo: async () => { if (supabaseConfigured) throw new Error('Akun demo hanya tersedia pada mode mock.'); const r = await auth.loginDemo(); setUser(r.user || r); setToken(r.token); return r; },
    loginBiometric: async () => { if (supabaseConfigured) throw new Error('Login biometrik belum dikaitkan dengan Supabase. Gunakan email dan password.'); const r = await auth.loginBiometric(); setUser(r.user || r); setToken(r.token); return r; },
    logout: async () => { if (supabaseConfigured) { const { error } = await supabase.auth.signOut(); if (error) throw error; } else { await auth.logout(); } setUser(null); setToken(null); },
    authTest: authAuthTest,
    toggleBiometric: async (on: boolean) => {
      if (on) await auth.enableBiometric(user); else await auth.disableBiometric();
      setBioEnabled(on);
    },
  }), [user, token, loading, bioEnabled]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth dipakai di luar AuthProvider.');
  return ctx;
};
