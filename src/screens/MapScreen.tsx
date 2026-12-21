import React, { useMemo, useState, useCallback } from 'react';
import {
  View, Text, Pressable, StyleSheet, ScrollView, StatusBar, Image,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MapViewLeaflet, { PUSAT_MALANG } from '../components/MapViewLeaflet';
import type { MapMarker, Koordinat } from '../components/MapViewLeaflet';
import { colors, shadow, statusStyle, radius } from '../constants/theme';
import type { Laporan, StatusLaporan } from '../dummy-data/models';
import { useAuth } from '../context/auth-context';
import { waktuRelatif } from '../utils/time';

const STATUS_FILTER = ['Semua', 'Dilaporkan', 'Diverifikasi', 'Dikerjakan', 'Selesai'];

function hashStr(s: string): number {
  let h = 0;
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

function koordinatDariLaporan(item: Laporan): Koordinat {
  if (item?.lat != null && item?.lng != null) {
    return { lat: Number(item.lat), lng: Number(item.lng) };
  }
  const h = hashStr(`${item.lokasi || item.judul || ''}`);
  const lat = PUSAT_MALANG.lat + ((h % 1000) / 1000 - 0.5) * 0.09;
  const lng = PUSAT_MALANG.lng + (((h >> 5) % 1000) / 1000 - 0.5) * 0.14;
  return { lat, lng };
}

export default function MapScreen({ laporan = [], onBack = () => {}, onUpdateStatus = null }: {
  laporan?: Laporan[];
  onBack?: () => void;
  onUpdateStatus?: ((id: string | number | null, status: StatusLaporan) => Promise<unknown>) | null;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const role = user?.role ?? 'user';
  const [filter, setFilter] = useState('Semua');
  const [terpilih, setTerpilih] = useState<Laporan | null>(null);

  const tampil = useMemo(
    () => (filter === 'Semua' ? laporan : laporan.filter((x) => x.status === filter)),
    [laporan, filter],
  );

  const markers = useMemo<MapMarker[]>(
    () => tampil.map((item) => {
      const st = statusStyle[item.status] || { bg: '#E4E8FE', text: '#4338CA', dot: colors.primary };
      const pos = koordinatDariLaporan(item);
      return {
        id: item.id, lat: pos.lat, lng: pos.lng,
        emoji: item.emoji || '📍', title: item.judul,
        bg: st.bg, fg: st.dot,
      };
    }),
    [tampil],
  );

  const pusatPeta = useMemo<Koordinat>(() => {
    if (terpilih) return koordinatDariLaporan(terpilih);
    const denganKoord = tampil.find((x) => x.lat != null && x.lng != null);
    return denganKoord ? { lat: Number(denganKoord.lat), lng: Number(denganKoord.lng) } : PUSAT_MALANG;
  }, [tampil, terpilih]);

  const pilih = useCallback((id: string | number | null) => {
    const item = laporan.find((x) => String(x.id) === String(id));
    if (!item) return;
    setTerpilih((lama) => (lama && String(lama.id) === String(item.id) ? null : item));
  }, [laporan]);

  const ubahStatus = useCallback(async (item: Laporan, status: StatusLaporan) => {
    if (!onUpdateStatus) return;
    try {
      await onUpdateStatus(item.id, status);
      setTerpilih((prev) => (prev && String(prev.id) === String(item.id) ? { ...prev, status } as Laporan : prev));
    } catch {
      /* toast error ditangani oleh context */
    }
  }, [onUpdateStatus]);

  const stTerpilih = terpilih
    ? (statusStyle[terpilih.status] || { bg: '#E4E8FE', text: '#4338CA', dot: colors.primary })
    : null;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* HEADER */}
      <LinearGradient colors={colors.primaryGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel="Kembali">
          <Ionicons name="arrow-back" size={21} color="#fff" />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Peta Laporan</Text>
          <Text style={styles.headerSub}>{tampil.length} titik kerusakan dilaporkan</Text>
        </View>
        <View style={styles.livePill}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>OSM LIVE</Text>
        </View>
      </LinearGradient>

      {/* FILTER STATUS */}
      <View style={styles.filterWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {STATUS_FILTER.map((s) => {
            const aktif = filter === s;
            return (
              <Pressable
                key={s}
                onPress={() => { setFilter(s); setTerpilih(null); }}
                style={[styles.filterChip, aktif && styles.filterChipOn]}
                accessibilityRole="button"
                accessibilityLabel={`Filter status ${s}`}
                accessibilityState={{ selected: aktif }}
              >
                {s !== 'Semua' && <View style={[styles.filterDot, { backgroundColor: statusStyle[s].dot }]} />}
                <Text style={[styles.filterText, aktif && styles.filterTextOn]}>{s}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* PETA SUNGGUHAN */}
      <View style={[styles.mapWrap, shadow.card]}>
        <MapViewLeaflet
          center={pusatPeta}
          zoom={14}
          markers={markers}
          aktifId={terpilih?.id || null}
          onMarkerPress={pilih}
        />
      </View>

      {/* KARTU INFO LAPORAN SAAT MARKER DITEKAN */}
      {terpilih && stTerpilih ? (
        <View style={[styles.sheet, shadow.pop]}>
          <View style={styles.sheetTop}>
            {terpilih.foto ? (
              <Image source={{ uri: terpilih.foto }} style={styles.sheetFoto} />
            ) : (
              <View style={[styles.sheetIcon, { backgroundColor: colors.primaryLight }]}>
                <Text style={{ fontSize: 22 }}>{terpilih.emoji}</Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <View style={styles.sheetBadgeRow}>
                <View style={[styles.badge, { backgroundColor: stTerpilih.bg }]}>
                  <View style={[styles.statusDot, { backgroundColor: stTerpilih.dot }]} />
                  <Text style={[styles.badgeText, { color: stTerpilih.text }]}>{terpilih.status}</Text>
                </View>
                <Text style={styles.sheetTime}>{waktuRelatif(terpilih.createdAt ?? null)}</Text>
              </View>
              <Text style={styles.sheetTitle} numberOfLines={2}>{terpilih.judul}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                <Ionicons name="location-outline" size={13} color={colors.muted} />
                <Text style={styles.sheetLoc} numberOfLines={1}>
                  {terpilih.lokasi}
                  {terpilih.lat != null ? ` (${Number(terpilih.lat).toFixed(4)}, ${Number(terpilih.lng).toFixed(4)})` : ''}
                </Text>
              </View>
            </View>
            <Pressable onPress={() => setTerpilih(null)} hitSlop={8} accessibilityLabel="Tutup detail pin">
              <Ionicons name="close-circle" size={24} color={colors.placeholder} />
            </Pressable>
          </View>

          {terpilih.deskripsi ? (
            <Text style={styles.sheetDesc} numberOfLines={3}>{terpilih.deskripsi}</Text>
          ) : null}

          {/* Aksi cepat sesuai role */}
          {role === 'admin' && terpilih.status === 'Dilaporkan' && onUpdateStatus ? (
            <View style={styles.actionRow}>
              <Pressable
                style={[styles.actionBtn, { backgroundColor: colors.successBg }]}
                onPress={() => ubahStatus(terpilih, 'Diverifikasi')}
              >
                <Ionicons name="checkmark-circle-outline" size={16} color={colors.success} />
                <Text style={[styles.actionText, { color: colors.success }]}>ACC Verifikasi</Text>
              </Pressable>
              <Pressable
                style={[styles.actionBtn, { backgroundColor: colors.dangerBg }]}
                onPress={() => ubahStatus(terpilih, 'Ditolak')}
              >
                <Ionicons name="close-circle-outline" size={16} color={colors.danger} />
                <Text style={[styles.actionText, { color: colors.danger }]}>Tolak</Text>
              </Pressable>
            </View>
          ) : null}

          {role === 'teknisi' && onUpdateStatus ? (
            <View style={styles.actionRow}>
              {terpilih.status === 'Diverifikasi' && (
                <Pressable
                  style={[styles.actionBtn, { backgroundColor: colors.infoBg }]}
                  onPress={() => ubahStatus(terpilih, 'Dikerjakan')}
                >
                  <Ionicons name="hand-left-outline" size={16} color={colors.info} />
                  <Text style={[styles.actionText, { color: colors.info }]}>Klaim Kerjakan</Text>
                </Pressable>
              )}
              {terpilih.status === 'Dikerjakan' && (
                <Pressable
                  style={[styles.actionBtn, { backgroundColor: colors.successBg }]}
                  onPress={() => ubahStatus(terpilih, 'Selesai')}
                >
                  <Ionicons name="checkmark-done" size={16} color={colors.success} />
                  <Text style={[styles.actionText, { color: colors.success }]}>Tandai Selesai</Text>
                </Pressable>
              )}
              {terpilih.status === 'Selesai' && (
                <Pressable
                  style={[styles.actionBtn, { backgroundColor: colors.warningBg }]}
                  onPress={() => ubahStatus(terpilih, 'Dikerjakan')}
                >
                  <Ionicons name="refresh-outline" size={16} color={colors.warning} />
                  <Text style={[styles.actionText, { color: colors.warning }]}>Belum Selesai</Text>
                </Pressable>
              )}
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.hintBar}>
          <Ionicons name="location-outline" size={16} color={colors.primary} />
          <Text style={styles.hintText}>Tap marker di peta untuk melihat detail kerusakan yang dilaporkan</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 16, borderBottomLeftRadius: 24, borderBottomRightRadius: 24, zIndex: 20 },
  back: { width: 42, height: 42, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 19, fontWeight: '900', color: '#fff' },
  headerSub: { fontSize: 12.5, color: '#DDD6FE', marginTop: 2 },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(0,0,0,0.25)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#4ADE80' },
  liveText: { fontSize: 10.5, fontWeight: '900', color: '#fff', letterSpacing: 0.8 },
  filterWrap: { flexShrink: 0, marginTop: 12, paddingVertical: 4, zIndex: 15 },
  filters: { gap: 8, paddingHorizontal: 16, alignItems: 'center' },
  filterChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 38, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border },
  filterChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterDot: { width: 7, height: 7, borderRadius: 4 },
  filterText: { fontSize: 13, fontWeight: '700', color: colors.muted },
  filterTextOn: { color: '#fff' },
  mapWrap: { flex: 1, margin: 16, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, zIndex: 10 },
  sheet: { margin: 16, marginTop: 0, backgroundColor: '#fff', borderRadius: 18, padding: 14, gap: 10, borderWidth: 1, borderColor: colors.line },
  sheetTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  sheetFoto: { width: 60, height: 60, borderRadius: 14, backgroundColor: colors.bg },
  sheetIcon: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  sheetBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  sheetTime: { fontSize: 11, color: colors.placeholder, fontWeight: '600' },
  sheetTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  sheetLoc: { fontSize: 12, color: colors.muted, flexShrink: 1 },
  sheetDesc: { fontSize: 13, color: colors.text, lineHeight: 18, backgroundColor: colors.bg, padding: 10, borderRadius: 12 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  actionRow: { flexDirection: 'row', gap: 8 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, borderRadius: 12, paddingHorizontal: 10 },
  actionText: { fontSize: 12.5, fontWeight: '800' },
  hintBar: { margin: 16, marginTop: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.primaryLight, borderRadius: 14, minHeight: 44, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.tintBorder },
  hintText: { fontSize: 12, color: colors.primaryDark, fontWeight: '700', textAlign: 'center' },
});
