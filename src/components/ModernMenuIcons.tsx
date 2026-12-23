import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * Emblem merek Portal Digital PLP Spatnova (squircle gradasi modern + topi wisuda geometris)
 */
export const PortalEmblemIcon: React.FC<IconProps> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="spatnova-emblem-grad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38BDF8" />
        <stop offset="55%" stopColor="#0284C7" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
    </defs>
    <rect x="1" y="1" width="34" height="34" rx="10" fill="url(#spatnova-emblem-grad)" />
    <rect
      x="1.5"
      y="1.5"
      width="33"
      height="33"
      rx="9.5"
      stroke="white"
      strokeOpacity="0.22"
    />
    <path
      d="M18 9.5L8.5 14L18 18.5L27.5 14L18 9.5Z"
      fill="white"
      fillOpacity="0.95"
    />
    <path
      d="M12.5 16.5V21.7C12.5 23.2 14.95 25 18 25C21.05 25 23.5 23.2 23.5 21.7V16.5L18 19.2L12.5 16.5Z"
      fill="white"
      fillOpacity="0.72"
    />
    <path
      d="M26.5 14.8V21.5"
      stroke="#93C5FD"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <circle cx="26.5" cy="22.5" r="1.4" fill="#FDE68A" />
  </svg>
);

/**
 * Ikon Duotone Menu Utama: Absensi Wajah & GPS
 */
export const AbsensiDuotoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="4" width="16" height="16" rx="5" fill="currentColor" fillOpacity="0.16" />
    <path
      d="M4 8V6.5C4 5.12 5.12 4 6.5 4H8M16 4H17.5C18.88 4 20 5.12 20 6.5V8M20 16V17.5C20 18.88 18.88 20 17.5 20H16M8 20H6.5C5.12 20 4 18.88 4 17.5V16"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <circle cx="9.5" cy="10.5" r="1" fill="currentColor" />
    <circle cx="14.5" cy="10.5" r="1" fill="currentColor" />
    <path
      d="M9.5 14.2C10.2 15.1 11.05 15.5 12 15.5C12.95 15.5 13.8 15.1 14.5 14.2"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Ikon Duotone Menu Utama: Jurnal Mengajar Harian
 */
export const JurnalDuotoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M6.5 4H16.5C17.88 4 19 5.12 19 6.5V17.5C19 18.88 17.88 20 16.5 20H6.5C5.4 20 4.5 19.1 4.5 18V6C4.5 4.9 5.4 4 6.5 4Z"
      fill="currentColor"
      fillOpacity="0.16"
    />
    <path
      d="M7 4H16.5C17.88 4 19 5.12 19 6.5V17.5C19 18.88 17.88 20 16.5 20H7C5.62 20 4.5 18.88 4.5 17.5V6.5C4.5 5.12 5.62 4 7 4Z"
      stroke="currentColor"
      strokeWidth="1.85"
    />
    <path d="M8.5 4V20" stroke="currentColor" strokeWidth="1.75" />
    <path
      d="M11.5 9.2H15.8M11.5 12.8H14.5"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Ikon Duotone Menu Utama: Panel Guru Pamong
 */
export const PamongDuotoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="5" y="4.5" width="14" height="16.5" rx="3" fill="currentColor" fillOpacity="0.16" />
    <path
      d="M9 4.5H15M9 4.5C9 3.67 9.67 3 10.5 3H13.5C14.33 3 15 3.67 15 4.5M9 4.5C9 5.33 9.67 6 10.5 6H13.5C14.33 6 15 5.33 15 4.5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M8.5 5H6.8C5.8 5 5 5.8 5 6.8V18.2C5 19.2 5.8 20 6.8 20H17.2C18.2 20 19 19.2 19 18.2V6.8C19 5.8 18.2 5 17.2 5H15.5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M9 13L11.2 15.2L15.5 10.8"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Ikon Duotone Menu Utama: Master Data
 */
export const MasterDataDuotoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <ellipse cx="12" cy="6.8" rx="7.5" ry="3" fill="currentColor" fillOpacity="0.22" />
    <ellipse cx="12" cy="6.8" rx="7.5" ry="3" stroke="currentColor" strokeWidth="1.85" />
    <path
      d="M4.5 6.8V12C4.5 13.66 7.86 15 12 15C16.14 15 19.5 13.66 19.5 12V6.8"
      stroke="currentColor"
      strokeWidth="1.85"
    />
    <path
      d="M4.5 12V17.2C4.5 18.86 7.86 20.2 12 20.2C16.14 20.2 19.5 18.86 19.5 17.2V12"
      stroke="currentColor"
      strokeWidth="1.85"
    />
  </svg>
);

/**
 * Sub-Menu Master Data: Profil Sekolah
 */
export const SchoolDuotoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M4 10L12 4.5L20 10V20H4V10Z" fill="currentColor" fillOpacity="0.16" />
    <path
      d="M3 10.5L12 4.5L21 10.5M5 9.5V20H19V9.5M9.5 20V14.5C9.5 13.95 9.95 13.5 10.5 13.5H13.5C14.05 13.5 14.5 13.95 14.5 14.5V20"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="9.5" r="1.1" fill="currentColor" />
  </svg>
);

/**
 * Sub-Menu Master Data: Kepala Sekolah
 */
export const PrincipalDuotoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 3.5L19 6.5V12C19 16.4 16 19.6 12 21C8 19.6 5 16.4 5 12V6.5L12 3.5Z"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="10" r="2.1" stroke="currentColor" strokeWidth="1.75" />
    <path
      d="M8.5 15.8C9.2 14.3 10.5 13.5 12 13.5C13.5 13.5 14.8 14.3 15.5 15.8"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Sub-Menu Master Data: Guru Pamong
 */
export const PamongUserDuotoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="9.5" cy="8.2" r="3.3" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.85" />
    <path
      d="M3.8 19C4.4 15.9 6.7 14.2 9.5 14.2C12.3 14.2 14.6 15.9 15.2 19"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
    />
    <path
      d="M15.8 11.8L17.4 13.4L20.5 10.2"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Sub-Menu Master Data: Data Mahasiswa
 */
export const StudentCapDuotoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 5L3.5 9.5L12 14L20.5 9.5L12 5Z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.85" strokeLinejoin="round" />
    <path
      d="M6.8 11.5V16.2C6.8 17.8 9.1 19.2 12 19.2C14.9 19.2 17.2 17.8 17.2 16.2V11.5"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
    />
    <path d="M20 10.2V15.5" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" />
  </svg>
);

/**
 * Sub-Menu Master Data: Pemetaan Pamong
 */
export const MappingDuotoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="6.5" cy="7.5" r="3" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.85" />
    <circle cx="17.5" cy="16.5" r="3" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.85" />
    <path
      d="M9.5 7.5H13.5C15.7 7.5 17.5 9.3 17.5 11.5V13.5M14.5 16.5H10.5C8.3 16.5 6.5 14.7 6.5 12.5V10.5"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Sub-Menu Panel Pamong: Rekap Penilaian
 */
export const GradeChartDuotoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="4" y="4" width="16" height="16" rx="4" fill="currentColor" fillOpacity="0.15" />
    <path
      d="M8.2 16.5V12.5M12 16.5V8M15.8 16.5V10.5"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Switcher Absensi: Absen Masuk
 */
export const CheckInDuotoneIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M14 4.5H17.5C18.88 4.5 20 5.62 20 7V17C20 18.38 18.88 19.5 17.5 19.5H14"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M4 12H15M15 12L11 8M15 12L11 16"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Switcher Absensi: Absen Pulang
 */
export const CheckOutDuotoneIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M10 4.5H6.5C5.12 4.5 4 5.62 4 7V17C4 18.38 5.12 19.5 6.5 19.5H10"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M10 12H20M20 12L16 8M20 12L16 16"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Switcher Jurnal Mobile: Tulis & Riwayat
 */
export const ComposeDuotoneIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M14.5 5.5L18.5 9.5L9 19H5V15L14.5 5.5Z"
      fill="currentColor"
      fillOpacity="0.18"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <path d="M12.5 7.5L16.5 11.5" stroke="currentColor" strokeWidth="1.9" />
  </svg>
);

export const HistoryDuotoneIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.9" />
    <path
      d="M12 8V12.2L15 13.8"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Sub-Menu Master Data: Akses Login Perangkat (Email & Nama)
 */
export const LoginDeviceDuotoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect
      x="6.5"
      y="3.5"
      width="11"
      height="17"
      rx="2.6"
      fill="currentColor"
      fillOpacity="0.16"
      stroke="currentColor"
      strokeWidth="1.85"
    />
    <path
      d="M10 6.2H14M12 17.3H12.01"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <circle cx="12" cy="10.8" r="1.7" stroke="currentColor" strokeWidth="1.7" />
    <path
      d="M9.3 14.7C9.9 13.6 10.85 13 12 13C13.15 13 14.1 13.6 14.7 14.7"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Sub-Menu Master Data: Backup & Restore File
 */
export const BackupRestoreDuotoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M5 14.5C3.9 14.5 3 13.6 3 12.5C3 11.4 3.9 10.5 5 10.5C5.2 7.4 7.8 5 11 5C14 5 16.5 7.1 17 10C19.2 10.1 21 11.9 21 14C21 16.2 19.2 18 17 18H6.5C5.1 18 4 16.9 4 15.5"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M12 10.5V16.5M12 16.5L9.5 14M12 16.5L14.5 14"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Sub-Menu Master Data: Kop Surat Resmi & Logo
 */
export const LetterheadDuotoneIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect
      x="4"
      y="3.5"
      width="16"
      height="17"
      rx="2.6"
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.85"
    />
    <path
      d="M7 9.5H17"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <circle cx="8.2" cy="6.6" r="1.2" fill="currentColor" />
    <circle cx="15.8" cy="6.6" r="1.2" fill="currentColor" />
    <path
      d="M10.4 6.6H13.6M7.5 13H16.5M7.5 16H13.2"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
  </svg>
);

