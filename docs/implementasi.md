# Panduan Implementasi — LaporCepatV2

Dokumen ini merangkum arsitektur, fitur yang telah diimplementasikan, serta langkah konfigurasi untuk menjalankan aplikasi **LaporCepatV2** (Expo SDK 58 / React Native 0.88 / Expo Router / TypeScript / Supabase).

---

## 1. Struktur Folder Proyek

```text
laporCepat/
├── .env                          # Konfigurasi EXPO_PUBLIC_SUPABASE_URL & ANON_KEY
├── .env-example                  # Template variabel environment
├── app.json                      # Konfigurasi Expo, ikon, skema URL, & plugin native
├── eslint.config.js              # Konfigurasi ESLint Expo
├── package.json                  # Dependency & script (entry: expo-router/entry)
├── tsconfig.json                 # Konfigurasi TypeScript & path alias (@/* -> ./src/*)
├── assets/                       # Aset statis aplikasi
├── backend/                      # Contoh script backend push notification
├── docs/                         # Dokumentasi & skema SQL Supabase
│   ├── Dokumentasi-Alur-Logika-Modul-5.md
│   └── supabase-schema.sql
└── src/
    ├── app/                      # File-based routing (Expo Router)
    │   ├── _layout.tsx           # RootLayout: AuthProvider, LaporanProvider, NavigationGuard
    │   ├── index.tsx             # Rute "/" (LoginScreen)
    │   ├── register.tsx          # Rute "/register" (RegisterScreen)
    │   ├── home.tsx              # Rute "/home" (HomeScreen)
    │   ├── buat.tsx              # Rute "/buat" (BuatLaporanScreen)
    │   ├── peta.tsx              # Rute "/peta" (MapScreen)
    │   ├── riwayat.tsx           # Rute "/riwayat" (RiwayatScreen)
    │   ├── profil.tsx            # Rute "/profil" (ProfilScreen)
    │   ├── gps.tsx               # Rute "/gps" (GpsScreen)
    │   ├── notification.tsx      # Rute "/notification" (NotificationScreen)
    │   └── todo.tsx              # Rute "/todo" (TodoScreen)
    ├── components/               # Komponen UI reusable (CameraSheet, MapPickerModal, dll.)
    ├── constants/                # config.ts & theme.ts
    ├── context/                  # auth-context.tsx & laporan-context.tsx
    ├── dummy-data/               # laporanAwal.ts & models.ts (validasi & mapper Laporan)
    ├── hooks/                    # use-auth.ts, use-color-scheme.ts, use-theme.ts
    ├── lib/                      # supabase.ts (client Supabase + SecureStore adapter)
    ├── screens/                  # Implementasi layar & StyleSheet
    ├── services/                 # authService, laporanApi, cuacaApi, notificationService, storage
    ├── styles/                   # Direktori style terpisah
    ├── types/                    # Tipe TypeScript (cuaca.ts)
    └── utils/                    # delay.ts, dialog.ts, time.ts, toast.tsx
```

---

## 2. Routing & Proteksi Sesi (`src/app/_layout.tsx`)

- **Entry Point:** `package.json` menggunakan `"main": "expo-router/entry"` dengan direktori rute di `src/app/`.
- **Global Providers:** `SafeAreaProvider` → `AuthProvider` → `LaporanProvider`.
- **NavigationGuard:**
  - Selama `showSplash` atau `loading` bernilai `true`, aplikasi menampilkan `SplashScreen`.
  - Menggunakan `useSegments()` untuk mendeteksi rute aktif:
    - Jika `user == null` dan berada di luar `/` atau `/register`, otomatis diarahkan ke `/`.
    - Jika `user != null` dan masih berada di `/` atau `/register`, otomatis diarahkan ke `/home`.
- **Sinkronisasi Siklus Aplikasi (`src/context/laporan-context.tsx`):**
  - Saat `AppState` kembali ke `active` dari background/inactive, `muatLaporan()` dipanggil otomatis.
  - Saat user logout, state `laporan` dan `errorLaporan` dibersihkan.

---

## 3. Implementasi Database & Autentikasi Supabase (Modul 4)

### A. Klien & Penyimpanan Aman (`src/lib/supabase.ts` & `src/services/storage.ts`)
- Menggunakan `EXPO_PUBLIC_SUPABASE_URL` dan `EXPO_PUBLIC_SUPABASE_ANON_KEY` dari `.env`.
- Sesi autentikasi disimpan secara terenkripsi menggunakan `expo-secure-store` pada Android/iOS (dan `localStorage` pada Web).

### B. Autentikasi (`src/services/authService.ts` & `src/context/auth-context.tsx`)
- Ketika `.env` terisi (`supabaseConfigured === true`):
  - `register()` → `supabase.auth.signUp({ email, password, options: { data: { nama, username } } })`
  - `login()` → `supabase.auth.signInWithPassword({ email, password })`
  - `logout()` → `supabase.auth.signOut()` + pembersihan token lokal
  - `restoreSession()` → `supabase.auth.getSession()`
  - `AuthProvider` berlangganan `supabase.auth.onAuthStateChange()` untuk pembaruan sesi real-time.
- Ketika `.env` kosong (`supabaseConfigured === false`): otomatis fallback ke mode lokal/demo (`loginDemo`) agar aplikasi tetap dapat diuji.

### C. CRUD Laporan & Row Level Security (`src/services/laporanApi.ts` & `docs/supabase-schema.sql`)
- `getLaporan()` → `SELECT * FROM laporan ORDER BY created_at DESC`
- `createLaporan()` → `INSERT` baris baru dengan `user_id` dari `supabase.auth.getUser()`
- `updateLaporan()` → `UPDATE` status/data laporan berdasarkan `id`
- `deleteLaporan()` → `DELETE` laporan berdasarkan `id`
- Isolasi data per pengguna diterapkan di PostgreSQL melalui kebijakan RLS `auth.uid() = user_id` pada [supabase-schema.sql](file:///c:/Users/wisnu/Documents/GitHub/laporCepat/docs/supabase-schema.sql).

---

## 4. Implementasi Native Device Access (Modul 5)

| Library Expo | Lokasi Implementasi | Fungsi Utama |
| :--- | :--- | :--- |
| `expo-location` | `src/screens/GpsScreen.tsx`, `src/components/MapPickerModal.tsx` | Meminta izin foreground (`requestForegroundPermissionsAsync`), mengambil koordinat (`getCurrentPositionAsync`), dan reverse geocoding alamat. |
| `expo-camera` | `src/components/CameraSheet.tsx` | Memeriksa/meminta izin via `useCameraPermissions()`, menampilkan `<CameraView />`, kontrol flash & switch kamera depan/belakang, serta `takePictureAsync()`. |
| `expo-document-picker` | `src/screens/BuatLaporanScreen.tsx` | Memilih berkas pendukung (`getDocumentAsync`), membedakan `DocumentPickerSuccessResult` & `DocumentPickerCanceledResult`, menampilkan nama/ukuran/MIME type. |
| `expo-haptics` | `BuatLaporanScreen.tsx`, `CameraSheet.tsx`, `ProfilScreen.tsx` | Memberikan umpan balik getar taktil saat ambil foto, pilih dokumen, salin token, dan kirim laporan. |
| `expo-clipboard` | `src/screens/ProfilScreen.tsx` | Menyalin JWT Access Token langsung ke clipboard perangkat (`Clipboard.setStringAsync`). |
| `expo-local-authentication` & `expo-secure-store` | `src/services/authService.ts`, `src/screens/ProfilScreen.tsx` | Login biometrik sidik jari/wajah dan penyimpanan kredensial terenkripsi. |
| `expo-notifications` | `src/services/notificationService.ts`, `src/screens/NotificationScreen.tsx` | Registrasi izin push notification, pengambilan `ExpoPushToken`, dan navigasi dari respons notifikasi. |

---

## 5. Langkah Konfigurasi & Menjalankan Proyek

1. **Pasang dependensi:**
   ```powershell
   npm install
   ```
2. **Konfigurasi Supabase di `.env`:**
   Isi `EXPO_PUBLIC_SUPABASE_URL` dan `EXPO_PUBLIC_SUPABASE_ANON_KEY` dari **Supabase Dashboard → Project Settings → API**.
3. **Buat tabel & kebijakan RLS:**
   Jalankan skrip [docs/supabase-schema.sql](file:///c:/Users/wisnu/Documents/GitHub/laporCepat/docs/supabase-schema.sql) di **Supabase Dashboard → SQL Editor → New Query**.
   *(Untuk pengujian lab tanpa verifikasi email, matikan **Confirm email** di Authentication → Providers → Email).*
4. **Verifikasi TypeScript:**
   ```powershell
   npx tsc --noEmit
   ```
5. **Jalankan di HP (Expo Go):**
   - Jika satu Wi-Fi (jaringan Private):
     ```powershell
     $env:REACT_NATIVE_PACKAGER_HOSTNAME="192.168.1.80"; npx expo start -c
     ```
   - Jika terhalang firewall / Wi-Fi Public / beda jaringan:
     ```powershell
     npx expo start --tunnel -c
     ```
