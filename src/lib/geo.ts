import { PORTAL_CONFIG } from '../config/portalConfig';

const EARTH_RADIUS_METERS = 6371000;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Menghitung jarak antara dua koordinat GPS menggunakan rumus Haversine (dalam meter).
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number = PORTAL_CONFIG.schoolLatitude,
  lon2: number = PORTAL_CONFIG.schoolLongitude
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function isCheckInWindowOpen(now: Date = new Date()): boolean {
  const minutesSinceMidnight = now.getHours() * 60 + now.getMinutes();
  const startMinutes =
    PORTAL_CONFIG.checkInStartHour * 60 + PORTAL_CONFIG.checkInStartMinute;
  return minutesSinceMidnight >= startMinutes;
}

export function isWithinCheckOutWindow(now: Date = new Date()): boolean {
  const minutesSinceMidnight = now.getHours() * 60 + now.getMinutes();
  const startMinutes =
    PORTAL_CONFIG.checkOutStartHour * 60 + PORTAL_CONFIG.checkOutStartMinute;
  const endMinutes =
    PORTAL_CONFIG.checkOutEndHour * 60 + PORTAL_CONFIG.checkOutEndMinute;
  return minutesSinceMidnight >= startMinutes && minutesSinceMidnight <= endMinutes;
}

export function evaluatePunctuality(
  type: 'Absen Masuk' | 'Absen Pulang',
  now: Date = new Date(),
  onTimeHour: number = PORTAL_CONFIG.onTimeHour,
  onTimeMinute: number = PORTAL_CONFIG.onTimeMinute
): 'Tepat Waktu' | 'TL' | 'PSW' | 'Absen Pulang' {
  const minutesSinceMidnight = now.getHours() * 60 + now.getMinutes();
  if (type === 'Absen Pulang') {
    const checkOutStartMinutes =
      PORTAL_CONFIG.checkOutStartHour * 60 + PORTAL_CONFIG.checkOutStartMinute;
    return minutesSinceMidnight < checkOutStartMinutes ? 'PSW' : 'Absen Pulang';
  }
  const cutoffMinutes = onTimeHour * 60 + onTimeMinute;
  return minutesSinceMidnight <= cutoffMinutes ? 'Tepat Waktu' : 'TL';
}

export function getTodayDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimeLabel(now: Date = new Date()): string {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function getOrCreateBrowserDeviceId(): string {
  const STORAGE_KEY = 'ppl_kkn_device_id';
  try {
    const existing = window.localStorage.getItem(STORAGE_KEY);
    if (existing && existing.length >= 6) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()
        : Math.random().toString(36).slice(2, 14).toUpperCase();
    const newId = `DEV-${randomPart}`;
    window.localStorage.setItem(STORAGE_KEY, newId);
    return newId;
  } catch {
    return 'DEV-BROWSER-LOCAL';
  }
}

export function formatGeolocationError(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const geoErr = err as GeolocationPositionError;
    if (geoErr.code === 1) {
      return 'Izin lokasi ditolak/diblokir browser. Ketuk ikon gembok di bilah alamat → Izinkan Lokasi, lalu klik Perbarui GPS.';
    }
    if (geoErr.code === 2) {
      return 'Sinyal GPS/Lokasi tidak tersedia. Aktifkan Layanan Lokasi (GPS) pada perangkat lalu coba lagi.';
    }
    if (geoErr.code === 3) {
      return 'Waktu pencarian lokasi habis. Pastikan GPS perangkat aktif lalu ketuk Perbarui GPS.';
    }
  }
  return err instanceof Error ? err.message : 'Gagal membaca titik lokasi perangkat.';
}

/**
 * Mengambil posisi GPS dengan fallback otomatis dari high-accuracy ke network/low-accuracy
 * agar tetap berhasil di dalam ruangan, laptop, atau HP dengan sinyal GPS lemah.
 */
export function getCurrentPositionResilient(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(new Error('Browser ini tidak mendukung Geolocation API.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      resolve,
      (firstErr) => {
        // Jika ditolak izinnya (code 1), tidak perlu retry low-accuracy
        if (firstErr.code === 1) {
          reject(firstErr);
          return;
        }
        // Fallback otomatis ke akurasi standar (Wi-Fi/Jaringan seluler + cache singkat)
        navigator.geolocation.getCurrentPosition(
          resolve,
          (secondErr) => {
            reject(secondErr);
          },
          {
            enableHighAccuracy: false,
            timeout: 12000,
            maximumAge: 120000,
          }
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 7000,
        maximumAge: 15000,
      }
    );
  });
}
