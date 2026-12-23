import { Timestamp } from 'firebase/firestore';
import type { JournalCategory } from '../config/portalConfig';

export type AttendanceType = 'Absen Masuk' | 'Absen Pulang';
export type PunctualityStatus = 'Tepat Waktu' | 'TL' | 'Terlambat' | 'PSW' | 'Absen Pulang';
export type JournalStatus = 'Menunggu' | 'Disetujui' | 'Revisi';
export type TabId = 'absensi' | 'jurnal' | 'pamong' | 'master';

export type SupervisorRole = 'Guru Pamong' | 'Guru Koordinator' | 'Guru Pamong & Koordinator';

export interface SchoolProfileRecord {
  id: string;
  portalCode: string;
  schoolName: string;
  npsn: string;
  address: string;
  city: string;
  phoneEmail: string;
  latitude: number;
  longitude: number;
  maxRadiusMeters: number;
  onTimeHour: number;
  onTimeMinute: number;
  principalName: string;
  principalNip: string;
  principalTitle: string;
  updatedByEmail: string;
  updatedAt?: Timestamp;
}

export interface SupervisorRecord {
  id: string;
  portalCode: string;
  fullName: string;
  nip: string;
  role: SupervisorRole;
  subject: string;
  email: string;
  createdByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const DEFAULT_SCHOOL_PROFILE: SchoolProfileRecord = {
  id: 'default',
  portalCode: 'PPL_KKN_2026',
  schoolName: 'Sekolah Mitra PLP Spatnova',
  npsn: '',
  address: '',
  city: 'Jember',
  phoneEmail: '',
  latitude: -8.073132721858894,
  longitude: 113.79695400288252,
  maxRadiusMeters: 100,
  onTimeHour: 7,
  onTimeMinute: 1,
  principalName: '',
  principalNip: '',
  principalTitle: 'Kepala Sekolah',
  updatedByEmail: '',
};

export type LetterheadBorderStyle = 'thick_thin' | 'double' | 'single';

export interface LetterheadConfigRecord {
  id: string;
  portalCode: string;
  enabled: boolean;
  headerLine1: string; // Pemerintah Kabupaten / Instansi Induk
  headerLine2: string; // Dinas Pendidikan / Yayasan
  headerLine3: string; // Nama Satuan Pendidikan (opsional override)
  headerLine4: string; // Alamat Lengkap (opsional override)
  headerLine5: string; // Telp / Email / Website / Kode Pos (opsional override)
  headerLine6: string; // Baris tambahan (mis. NPSN / Akreditasi / Laman)
  leftLogoDataUrl: string; // Logo Pemkab (kiri)
  rightLogoDataUrl: string; // Logo Sekolah (kanan)
  showLeftLogo: boolean;
  showRightLogo: boolean;
  borderStyle: LetterheadBorderStyle;
  updatedByEmail: string;
  updatedAt?: Timestamp;
}

export const DEFAULT_LETTERHEAD_CONFIG: LetterheadConfigRecord = {
  id: 'default',
  portalCode: 'PPL_KKN_2026',
  enabled: true,
  headerLine1: 'PEMERINTAH KABUPATEN JEMBER',
  headerLine2: 'DINAS PENDIDIKAN',
  headerLine3: '',
  headerLine4: '',
  headerLine5: '',
  headerLine6: '',
  leftLogoDataUrl: '',
  rightLogoDataUrl: '',
  showLeftLogo: true,
  showRightLogo: true,
  borderStyle: 'thick_thin',
  updatedByEmail: '',
};

export type AspectSourceType = 'auto_discipline' | 'auto_journal' | 'manual';

export interface AssessmentAspect {
  id: string;
  name: string;
  weight: number; // 0..100
  sourceType: AspectSourceType;
}

export interface GradingConfigRecord {
  id: string;
  portalCode: string;
  aspects: AssessmentAspect[];
  updatedByEmail: string;
  updatedAt?: Timestamp;
}

export const DEFAULT_ASSESSMENT_ASPECTS: AssessmentAspect[] = [
  {
    id: 'discipline',
    name: 'Kedisiplinan Absensi',
    weight: 30,
    sourceType: 'auto_discipline',
  },
  {
    id: 'journal',
    name: 'Jurnal Disetujui',
    weight: 40,
    sourceType: 'auto_journal',
  },
  {
    id: 'teaching',
    name: 'Praktik Mengajar',
    weight: 30,
    sourceType: 'manual',
  },
];

export interface StudentRecord {
  id: string;
  portalCode: string;
  nim: string;
  fullName: string;
  prodiCampus: string;
  supervisorId?: string;
  supervisorName: string;
  loginEmail?: string;
  pinHash: string;
  teachingScore: number;
  customScores?: Record<string, number>;
  createdByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AttendanceRecord {
  id: string;
  portalCode: string;
  studentId: string;
  studentName: string;
  studentNim: string;
  type: AttendanceType;
  punctualityStatus: PunctualityStatus;
  distanceMeters: number;
  latitude: number;
  longitude: number;
  faceConfidence: number;
  deviceId: string;
  selfieDataUrl: string;
  dateKey: string;
  timeLabel: string;
  submittedByUid: string;
  createdAt?: Timestamp;
}

export interface JournalRecord {
  id: string;
  portalCode: string;
  studentId: string;
  studentName: string;
  studentNim: string;
  activityDate: string;
  category: JournalCategory;
  categories?: JournalCategory[];
  description: string;
  photoDataUrl: string;
  status: JournalStatus;
  score: number;
  feedbackNote: string;
  reviewedByEmail: string;
  submittedByUid: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AuthorizedTeacherRecord {
  id: string;
  email: string;
  name: string;
  addedByUid: string;
  createdAt?: Timestamp;
}

export interface StudentGradeSummary {
  student: StudentRecord;
  totalPresent: number;
  totalLate: number;
  totalCheckout: number;
  disciplineScore: number;
  approvedJournalCount: number;
  totalJournalCount: number;
  pendingJournalCount: number;
  revisionJournalCount: number;
  avgJournalScore: number;
  teachingScore: number;
  aspectScores: Record<string, number>;
  finalScore: number;
  letterGrade: 'A' | 'B' | 'C' | 'D';
}

export interface StudentAttendanceSummary {
  student: StudentRecord;
  totalCheckIn: number;
  onTimeCount: number;
  lateCount: number;
  checkOutCount: number;
  normalCheckOutCount: number;
  pswCount: number;
  onTimePercent: number;
}
