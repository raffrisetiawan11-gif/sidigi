import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { JOURNAL_CATEGORIES, PORTAL_CONFIG, type JournalCategory } from '../config/portalConfig';
import { auth, db } from './firebase';

export interface PortalBackupCollections {
  schoolProfile: Record<string, unknown> | null;
  letterheadConfig?: Record<string, unknown> | null;
  gradingConfig: Record<string, unknown> | null;
  supervisors: { id: string; data: Record<string, unknown> }[];
  students: { id: string; data: Record<string, unknown> }[];
  authorizedTeachers: { id: string; data: Record<string, unknown> }[];
  journals: { id: string; data: Record<string, unknown> }[];
  attendances: { id: string; data: Record<string, unknown> }[];
}

export interface PortalBackupFile {
  app: string;
  schemaVersion: number;
  portalCode: string;
  exportedAt: string;
  exportedBy: string;
  counts: {
    supervisors: number;
    students: number;
    authorizedTeachers: number;
    journals: number;
    attendances: number;
  };
  collections: PortalBackupCollections;
}

export interface RestoreOptions {
  includeMaster: boolean;
  includeAccess: boolean;
  includeJournals: boolean;
  includeAttendances: boolean;
}

export interface RestoreReport {
  createdOrUpdatedMaster: number;
  createdOrUpdatedAccess: number;
  createdOrUpdatedJournals: number;
  createdAttendances: number;
  skippedExistingAttendances: number;
  skippedExistingAccess: number;
  warnings: string[];
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{2,128}$/;

function sanitizeValueForExport(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'object') {
    const maybeTs = value as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      return maybeTs.toDate().toISOString();
    }
    if (Array.isArray(value)) {
      return value.map(sanitizeValueForExport);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = sanitizeValueForExport(v);
    }
    return out;
  }
  return value;
}

function asString(val: unknown, fallback = '', maxLen = 120): string {
  if (typeof val !== 'string') return fallback;
  return val.slice(0, maxLen);
}

function asSafeId(id: string, prefix: string): string {
  const cleaned = id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (VALID_ID_REGEX.test(cleaned)) return cleaned;
  return `${prefix}_${Date.now().toString(36)}`;
}

/**
 * Mengambil seluruh data portal dari Firestore dan mengunduhnya sebagai file .json.
 */
export async function exportPortalBackupJson(userEmail: string | null): Promise<{
  fileName: string;
  backup: PortalBackupFile;
}> {
  const user = auth.currentUser;
  if (!user) throw new Error('Pengguna belum masuk.');

  const [
    schoolSnap,
    letterheadSnap,
    gradingSnap,
    supSnap,
    stuSnap,
    teacherSnap,
    journalSnap,
    attSnap,
  ] = await Promise.all([
    getDoc(doc(db, 'school_profile', 'default')),
    getDoc(doc(db, 'letterhead_config', 'default')),
    getDoc(doc(db, 'grading_config', 'default')),
    getDocs(
      query(
        collection(db, 'supervisors'),
        where('portalCode', '==', PORTAL_CONFIG.portalCode),
        limit(200)
      )
    ),
    getDocs(
      query(
        collection(db, 'students'),
        where('portalCode', '==', PORTAL_CONFIG.portalCode),
        limit(300)
      )
    ),
    getDocs(query(collection(db, 'authorized_teachers'), limit(150))),
    getDocs(
      query(
        collection(db, 'journals'),
        where('portalCode', '==', PORTAL_CONFIG.portalCode),
        limit(500)
      )
    ),
    getDocs(
      query(
        collection(db, 'attendances'),
        where('portalCode', '==', PORTAL_CONFIG.portalCode),
        limit(500)
      )
    ),
  ]);

  const supervisors = supSnap.docs.map((d) => ({
    id: d.id,
    data: sanitizeValueForExport(d.data()) as Record<string, unknown>,
  }));
  const students = stuSnap.docs.map((d) => ({
    id: d.id,
    data: sanitizeValueForExport(d.data()) as Record<string, unknown>,
  }));
  const authorizedTeachers = teacherSnap.docs.map((d) => ({
    id: d.id,
    data: sanitizeValueForExport(d.data()) as Record<string, unknown>,
  }));
  const journals = journalSnap.docs.map((d) => ({
    id: d.id,
    data: sanitizeValueForExport(d.data()) as Record<string, unknown>,
  }));
  const attendances = attSnap.docs.map((d) => ({
    id: d.id,
    data: sanitizeValueForExport(d.data()) as Record<string, unknown>,
  }));

  const now = new Date();
  const backup: PortalBackupFile = {
    app: 'Portal Digital PLP Spatnova',
    schemaVersion: 1,
    portalCode: PORTAL_CONFIG.portalCode,
    exportedAt: now.toISOString(),
    exportedBy: userEmail || user.email || 'admin',
    counts: {
      supervisors: supervisors.length,
      students: students.length,
      authorizedTeachers: authorizedTeachers.length,
      journals: journals.length,
      attendances: attendances.length,
    },
    collections: {
      schoolProfile: schoolSnap.exists()
        ? (sanitizeValueForExport(schoolSnap.data()) as Record<string, unknown>)
        : null,
      letterheadConfig: letterheadSnap.exists()
        ? (sanitizeValueForExport(letterheadSnap.data()) as Record<string, unknown>)
        : null,
      gradingConfig: gradingSnap.exists()
        ? (sanitizeValueForExport(gradingSnap.data()) as Record<string, unknown>)
        : null,
      supervisors,
      students,
      authorizedTeachers,
      journals,
      attendances,
    },
  };

  const dateSlug = now.toISOString().slice(0, 10);
  const timeSlug = `${String(now.getHours()).padStart(2, '0')}${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const fileName = `backup-plp-spatnova-${dateSlug}-${timeSlug}.json`;

  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return { fileName, backup };
}

/**
 * Memvalidasi isi file JSON hasil backup Portal Digital PLP Spatnova.
 */
export function parseBackupFile(rawText: string): PortalBackupFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('File tidak dapat dibaca. Pastikan Anda memilih file backup .json yang valid.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Format file backup tidak sesuai.');
  }

  const candidate = parsed as Partial<PortalBackupFile>;
  if (!candidate.collections || typeof candidate.collections !== 'object') {
    throw new Error('Struktur koleksi data tidak ditemukan pada file backup.');
  }

  const col = candidate.collections;
  const supervisors = Array.isArray(col.supervisors) ? col.supervisors : [];
  const students = Array.isArray(col.students) ? col.students : [];
  const authorizedTeachers = Array.isArray(col.authorizedTeachers) ? col.authorizedTeachers : [];
  const journals = Array.isArray(col.journals) ? col.journals : [];
  const attendances = Array.isArray(col.attendances) ? col.attendances : [];

  return {
    app: asString(candidate.app, 'Portal Digital PLP Spatnova', 100),
    schemaVersion: Number(candidate.schemaVersion || 1),
    portalCode: asString(candidate.portalCode, PORTAL_CONFIG.portalCode, 40),
    exportedAt: asString(candidate.exportedAt, new Date().toISOString(), 64),
    exportedBy: asString(candidate.exportedBy, '-', 128),
    counts: {
      supervisors: supervisors.length,
      students: students.length,
      authorizedTeachers: authorizedTeachers.length,
      journals: journals.length,
      attendances: attendances.length,
    },
    collections: {
      schoolProfile:
        col.schoolProfile && typeof col.schoolProfile === 'object' ? col.schoolProfile : null,
      letterheadConfig:
        col.letterheadConfig && typeof col.letterheadConfig === 'object'
          ? col.letterheadConfig
          : null,
      gradingConfig:
        col.gradingConfig && typeof col.gradingConfig === 'object' ? col.gradingConfig : null,
      supervisors,
      students,
      authorizedTeachers,
      journals,
      attendances,
    },
  };
}

/**
 * Memulihkan data dari file backup ke Firestore sesuai aturan keamanan aktif.
 */
export async function restorePortalBackup(
  backup: PortalBackupFile,
  options: RestoreOptions,
  onProgress?: (label: string) => void
): Promise<RestoreReport> {
  const user = auth.currentUser;
  if (!user) throw new Error('Pengguna belum masuk.');

  const report: RestoreReport = {
    createdOrUpdatedMaster: 0,
    createdOrUpdatedAccess: 0,
    createdOrUpdatedJournals: 0,
    createdAttendances: 0,
    skippedExistingAttendances: 0,
    skippedExistingAccess: 0,
    warnings: [],
  };

  const actorEmail = (user.email || 'admin').slice(0, 128);

  // 1. Master Data: School Profile, Grading Config, Supervisors, Students
  if (options.includeMaster) {
    if (backup.collections.schoolProfile) {
      onProgress?.('Memulihkan profil sekolah & kepala sekolah...');
      const sp = backup.collections.schoolProfile;
      const cleanName = asString(sp.schoolName, 'Sekolah Mitra PLP Spatnova', 150).trim();
      if (cleanName.length >= 2) {
        await setDoc(doc(db, 'school_profile', 'default'), {
          portalCode: PORTAL_CONFIG.portalCode,
          schoolName: cleanName,
          npsn: asString(sp.npsn, '', 32),
          address: asString(sp.address, '', 300),
          city: asString(sp.city, 'Jember', 80),
          phoneEmail: asString(sp.phoneEmail, '', 120),
          latitude: Number(sp.latitude ?? PORTAL_CONFIG.schoolLatitude),
          longitude: Number(sp.longitude ?? PORTAL_CONFIG.schoolLongitude),
          maxRadiusMeters: Math.min(5000, Math.max(10, Number(sp.maxRadiusMeters ?? 100))),
          onTimeHour: Math.min(23, Math.max(0, Number(sp.onTimeHour ?? 7))),
          onTimeMinute: Math.min(59, Math.max(0, Number(sp.onTimeMinute ?? 1))),
          principalName: asString(sp.principalName, '', 120),
          principalNip: asString(sp.principalNip, '', 64),
          principalTitle: asString(sp.principalTitle, 'Kepala Sekolah', 80) || 'Kepala Sekolah',
          updatedByEmail: actorEmail,
          updatedAt: serverTimestamp(),
        });
        report.createdOrUpdatedMaster++;
      }
    }

    if (backup.collections.letterheadConfig) {
      onProgress?.('Memulihkan kop surat resmi & logo...');
      const lh = backup.collections.letterheadConfig;
      const borderRaw = asString(lh.borderStyle, 'thick_thin', 20);
      const borderStyle =
        borderRaw === 'double' || borderRaw === 'single' ? borderRaw : 'thick_thin';
      const leftLogo = asString(lh.leftLogoDataUrl, '', 180000);
      const rightLogo = asString(lh.rightLogoDataUrl, '', 180000);
      await setDoc(doc(db, 'letterhead_config', 'default'), {
        portalCode: PORTAL_CONFIG.portalCode,
        enabled: lh.enabled !== false,
        headerLine1: asString(lh.headerLine1, '', 150),
        headerLine2: asString(lh.headerLine2, '', 150),
        headerLine3: asString(lh.headerLine3, '', 150),
        headerLine4: asString(lh.headerLine4, '', 240),
        headerLine5: asString(lh.headerLine5, '', 200),
        headerLine6: asString(lh.headerLine6, '', 200),
        leftLogoDataUrl: leftLogo,
        rightLogoDataUrl: rightLogo,
        showLeftLogo: lh.showLeftLogo !== false,
        showRightLogo: lh.showRightLogo !== false,
        borderStyle,
        updatedByEmail: actorEmail,
        updatedAt: serverTimestamp(),
      });
      report.createdOrUpdatedMaster++;
    }

    if (backup.collections.gradingConfig) {
      onProgress?.('Memulihkan pengaturan bobot penilaian...');
      const gc = backup.collections.gradingConfig;
      const rawAspects = Array.isArray(gc.aspects) ? gc.aspects : [];
      if (rawAspects.length >= 1 && rawAspects.length <= 15) {
        const sanitizedAspects = rawAspects.map((item, idx) => {
          const obj = (item || {}) as Record<string, unknown>;
          const src = asString(obj.sourceType, 'manual', 32);
          return {
            id: asSafeId(asString(obj.id, `asp_${idx}`, 64), 'asp'),
            name: asString(obj.name, `Aspek ${idx + 1}`, 100).trim() || `Aspek ${idx + 1}`,
            weight: Math.min(100, Math.max(0, Number(obj.weight ?? 0))),
            sourceType:
              src === 'auto_discipline' || src === 'auto_journal' || src === 'manual'
                ? src
                : 'manual',
          };
        });
        await setDoc(doc(db, 'grading_config', 'default'), {
          portalCode: PORTAL_CONFIG.portalCode,
          aspects: sanitizedAspects,
          updatedByEmail: actorEmail,
          updatedAt: serverTimestamp(),
        });
        report.createdOrUpdatedMaster++;
      }
    }

    if (backup.collections.supervisors.length > 0) {
      onProgress?.(`Memulihkan ${backup.collections.supervisors.length} Guru Pamong...`);
      for (const item of backup.collections.supervisors) {
        const id = asSafeId(item.id, 'sup');
        const d = item.data || {};
        const fullName = asString(d.fullName, '', 120).trim();
        if (fullName.length < 2) continue;

        const roleRaw = asString(d.role, 'Guru Pamong', 40);
        const role =
          roleRaw === 'Guru Pamong' ||
          roleRaw === 'Guru Koordinator' ||
          roleRaw === 'Guru Pamong & Koordinator'
            ? roleRaw
            : 'Guru Pamong';

        const supRef = doc(db, 'supervisors', id);
        const existingSnap = await getDoc(supRef);
        if (existingSnap.exists()) {
          await updateDoc(supRef, {
            fullName,
            nip: asString(d.nip, '', 64),
            role,
            subject: asString(d.subject, '', 120),
            email: asString(d.email, '', 128).toLowerCase(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(supRef, {
            portalCode: PORTAL_CONFIG.portalCode,
            fullName,
            nip: asString(d.nip, '', 64),
            role,
            subject: asString(d.subject, '', 120),
            email: asString(d.email, '', 128).toLowerCase(),
            createdByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        report.createdOrUpdatedMaster++;
      }
    }

    if (backup.collections.students.length > 0) {
      onProgress?.(`Memulihkan ${backup.collections.students.length} data mahasiswa...`);
      for (const item of backup.collections.students) {
        const id = asSafeId(item.id, 'mhs');
        const d = item.data || {};
        const nim = asString(d.nim, '', 32)
          .trim()
          .replace(/[^a-zA-Z0-9._-]/g, '');
        const fullName = asString(d.fullName, '', 100).trim();
        const prodiCampus = asString(d.prodiCampus, '', 120).trim();
        const supervisorName = asString(d.supervisorName, '', 100).trim();
        const pinHash = asString(d.pinHash, '', 64);
        if (
          nim.length < 3 ||
          fullName.length < 2 ||
          prodiCampus.length < 2 ||
          supervisorName.length < 2 ||
          !/^[a-f0-9]{64}$/.test(pinHash)
        ) {
          report.warnings.push(`Mahasiswa ${fullName || id} dilewati karena field wajib tidak valid.`);
          continue;
        }

        const supervisorId = asString(d.supervisorId, '', 128);
        const loginEmail = asString(d.loginEmail, '', 128).trim().toLowerCase();
        const teachingScore = Math.min(100, Math.max(0, Number(d.teachingScore ?? 0)));
        const customScores =
          d.customScores && typeof d.customScores === 'object' && !Array.isArray(d.customScores)
            ? (d.customScores as Record<string, number>)
            : undefined;

        const stuRef = doc(db, 'students', id);
        const existingSnap = await getDoc(stuRef);
        if (existingSnap.exists()) {
          const updatePayload: Record<string, unknown> = {
            nim,
            fullName,
            prodiCampus,
            supervisorId: VALID_ID_REGEX.test(supervisorId) ? supervisorId : '',
            supervisorName,
            loginEmail,
            pinHash,
            teachingScore,
            updatedAt: serverTimestamp(),
          };
          if (customScores) updatePayload.customScores = customScores;
          await updateDoc(stuRef, updatePayload);
        } else {
          const createPayload: Record<string, unknown> = {
            portalCode: PORTAL_CONFIG.portalCode,
            nim,
            fullName,
            prodiCampus,
            supervisorName,
            loginEmail,
            pinHash,
            teachingScore,
            createdByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (VALID_ID_REGEX.test(supervisorId)) createPayload.supervisorId = supervisorId;
          if (customScores) createPayload.customScores = customScores;
          await setDoc(stuRef, createPayload);
        }
        report.createdOrUpdatedMaster++;
      }
    }
  }

  // 2. Authorized Teachers (Google Admin Login Emails)
  if (options.includeAccess && backup.collections.authorizedTeachers.length > 0) {
    onProgress?.('Memulihkan daftar akun Google Admin/Pamong...');
    for (const item of backup.collections.authorizedTeachers) {
      const d = item.data || {};
      const email = asString(d.email || item.id, '', 128).trim().toLowerCase();
      const name = asString(d.name, '', 100).trim();
      if (email.length < 5 || !email.includes('@') || name.length < 2) continue;

      const ref = doc(db, 'authorized_teachers', email);
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        report.skippedExistingAccess++;
        continue;
      }
      await setDoc(ref, {
        email,
        name,
        addedByUid: user.uid,
        createdAt: serverTimestamp(),
      });
      report.createdOrUpdatedAccess++;
    }
  }

  // 3. Journals
  if (options.includeJournals && backup.collections.journals.length > 0) {
    onProgress?.(`Memulihkan ${backup.collections.journals.length} entri jurnal...`);
    for (const item of backup.collections.journals) {
      const id = asSafeId(item.id, 'jrn');
      const d = item.data || {};
      const studentId = asString(d.studentId, '', 128);
      const studentName = asString(d.studentName, '', 100).trim();
      const studentNim = asString(d.studentNim, '', 32).trim();
      const activityDate = asString(d.activityDate, '', 10);
      const description = asString(d.description, '', 3000).trim();
      const photoDataUrl = asString(d.photoDataUrl, '', 450000);

      if (
        !VALID_ID_REGEX.test(studentId) ||
        studentName.length < 2 ||
        studentNim.length < 3 ||
        !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(activityDate) ||
        description.length < 5 ||
        photoDataUrl.length < 32
      ) {
        report.warnings.push(`Jurnal ${id} dilewati karena format tidak valid.`);
        continue;
      }

      const stuCheck = await getDoc(doc(db, 'students', studentId));
      if (!stuCheck.exists()) {
        report.warnings.push(
          `Jurnal ${studentName} (${activityDate}) dilewati karena ID mahasiswa ${studentId} belum ada.`
        );
        continue;
      }

      const rawCategory = asString(d.category, JOURNAL_CATEGORIES[0], 64);
      const category = (JOURNAL_CATEGORIES as readonly string[]).includes(rawCategory)
        ? (rawCategory as JournalCategory)
        : JOURNAL_CATEGORIES[0];

      const rawCategories = Array.isArray(d.categories)
        ? (d.categories.filter(
            (c): c is JournalCategory =>
              typeof c === 'string' && (JOURNAL_CATEGORIES as readonly string[]).includes(c)
          ) as JournalCategory[])
        : [];
      const categories = rawCategories.length > 0 ? rawCategories.slice(0, 8) : [category];

      const rawStatus = asString(d.status, 'Menunggu', 20);
      const status =
        rawStatus === 'Menunggu' || rawStatus === 'Disetujui' || rawStatus === 'Revisi'
          ? rawStatus
          : 'Menunggu';

      const score = Math.min(100, Math.max(0, Number(d.score ?? 0)));
      const feedbackNote = asString(d.feedbackNote, '', 1500);
      const reviewedByEmail = asString(d.reviewedByEmail, '', 128);

      const jrnRef = doc(db, 'journals', id);
      const existingSnap = await getDoc(jrnRef);
      if (existingSnap.exists()) {
        await updateDoc(jrnRef, {
          activityDate,
          category: categories[0],
          categories,
          description,
          photoDataUrl,
          status,
          score,
          feedbackNote,
          reviewedByEmail,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(jrnRef, {
          portalCode: PORTAL_CONFIG.portalCode,
          studentId,
          studentName,
          studentNim,
          activityDate,
          category: categories[0],
          categories,
          description,
          photoDataUrl,
          status,
          score,
          feedbackNote,
          reviewedByEmail,
          submittedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      report.createdOrUpdatedJournals++;
    }
  }

  // 4. Attendances
  if (options.includeAttendances && backup.collections.attendances.length > 0) {
    onProgress?.(`Memulihkan ${backup.collections.attendances.length} log absensi...`);
    for (const item of backup.collections.attendances) {
      const id = asSafeId(item.id, 'abs');
      const attRef = doc(db, 'attendances', id);
      const existingSnap = await getDoc(attRef);
      if (existingSnap.exists()) {
        report.skippedExistingAttendances++;
        continue;
      }

      const d = item.data || {};
      const studentId = asString(d.studentId, '', 128);
      const studentName = asString(d.studentName, '', 100).trim();
      const studentNim = asString(d.studentNim, '', 32).trim();
      const dateKey = asString(d.dateKey, '', 10);
      const timeLabel = asString(d.timeLabel, '07:00:00', 16);
      const selfieDataUrl = asString(d.selfieDataUrl, '', 350000);
      const deviceId = asString(d.deviceId, 'DEV-RESTORE', 128);

      if (
        !VALID_ID_REGEX.test(studentId) ||
        studentName.length < 2 ||
        studentNim.length < 3 ||
        !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateKey) ||
        selfieDataUrl.length < 32
      ) {
        report.warnings.push(`Log absensi ${id} dilewati karena format tidak valid.`);
        continue;
      }

      const stuCheck = await getDoc(doc(db, 'students', studentId));
      if (!stuCheck.exists()) {
        report.warnings.push(`Log absensi ${studentName} (${dateKey}) dilewati karena mahasiswa belum ada.`);
        continue;
      }

      const typeRaw = asString(d.type, 'Absen Masuk', 24);
      const type = typeRaw === 'Absen Pulang' ? 'Absen Pulang' : 'Absen Masuk';
      const punctRaw = asString(d.punctualityStatus, 'Tepat Waktu', 24);
      const punctualityStatus =
        punctRaw === 'Tepat Waktu' ||
        punctRaw === 'TL' ||
        punctRaw === 'Terlambat' ||
        punctRaw === 'PSW' ||
        punctRaw === 'Absen Pulang'
          ? punctRaw
          : 'Tepat Waktu';

      await setDoc(attRef, {
        portalCode: PORTAL_CONFIG.portalCode,
        studentId,
        studentName,
        studentNim,
        type,
        punctualityStatus,
        distanceMeters: Math.min(5000, Math.max(0, Number(d.distanceMeters ?? 0))),
        latitude: Math.min(90, Math.max(-90, Number(d.latitude ?? 0))),
        longitude: Math.min(180, Math.max(-180, Number(d.longitude ?? 0))),
        faceConfidence: Math.min(1, Math.max(0, Number(d.faceConfidence ?? 0.9))),
        deviceId: deviceId.length >= 4 ? deviceId : 'DEV-RESTORE',
        selfieDataUrl,
        dateKey,
        timeLabel: timeLabel.length >= 5 ? timeLabel : '07:00:00',
        submittedByUid: user.uid,
        createdAt: serverTimestamp(),
      });
      report.createdAttendances++;
    }
  }

  return report;
}
