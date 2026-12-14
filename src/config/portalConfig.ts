export const PORTAL_CONFIG = {
  portalCode: 'PPL_KKN_2026',
  appName: 'Portal Digital PLP Spatnova',
  // Titik Koordinat Sekolah Mitra
  schoolLatitude: -8.073132721858894,
  schoolLongitude: 113.79695400288252,
  maxRadiusMeters: 100,
  // Rentang jam absen masuk (05:00 - 07:01 tepat waktu, > 07:01 status TL)
  checkInStartHour: 5,
  checkInStartMinute: 0,
  onTimeHour: 7,
  onTimeMinute: 1,
  // Rentang jam absen pulang (14:00 - 17:00 normal, < 14:00 status PSW)
  checkOutStartHour: 14,
  checkOutStartMinute: 0,
  checkOutEndHour: 17,
  checkOutEndMinute: 0,
  // PIN Default Guru Pamong
  defaultSupervisorPin: 'PAMONG2026',
  // Email Admin Utama
  primaryAdminEmail: 'raffri.setiawan11@guru.smp.belajar.id',
} as const;

export const JOURNAL_CATEGORIES = [
  'Praktik Mengajar di Kelas',
  'Menyusun Perangkat Ajar',
  'Piket & Administrasi',
  'Bimbingan Guru Pamong',
  'Program Sekolah',
  'Program Kerja PLP',
] as const;

export type JournalCategory = (typeof JOURNAL_CATEGORIES)[number];
