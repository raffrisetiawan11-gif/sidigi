import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { PORTAL_CONFIG, type JournalCategory } from '../config/portalConfig';
import {
  DEFAULT_ASSESSMENT_ASPECTS,
  DEFAULT_LETTERHEAD_CONFIG,
  DEFAULT_SCHOOL_PROFILE,
  type AssessmentAspect,
  type AttendanceRecord,
  type AttendanceType,
  type AuthorizedTeacherRecord,
  type JournalRecord,
  type JournalStatus,
  type LetterheadBorderStyle,
  type LetterheadConfigRecord,
  type PunctualityStatus,
  type SchoolProfileRecord,
  type StudentAttendanceSummary,
  type StudentGradeSummary,
  type StudentRecord,
  type SupervisorRecord,
  type SupervisorRole,
} from '../types/portal';
import { hashStudentPin } from './crypto';
import { auth, db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';

function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

const DEMO_SUPERVISORS: {
  id: string;
  fullName: string;
  nip: string;
  role: SupervisorRole;
  subject: string;
  email: string;
}[] = [
  {
    id: 'sup_siti_aminah',
    fullName: 'Hj. Siti Aminah, S.Pd.',
    nip: '19780412 200501 2 011',
    role: 'Guru Pamong',
    subject: 'Matematika',
    email: '',
  },
  {
    id: 'sup_hendra_wijaya',
    fullName: 'Drs. Hendra Wijaya',
    nip: '19750819 200312 1 004',
    role: 'Guru Koordinator',
    subject: 'Bahasa Indonesia',
    email: '',
  },
  {
    id: 'sup_ratna_kusuma',
    fullName: 'Dra. Ratna Kusuma',
    nip: '19791103 200604 2 009',
    role: 'Guru Pamong',
    subject: 'Ilmu Pengetahuan Alam',
    email: '',
  },
  {
    id: 'sup_agus_santoso',
    fullName: 'Agus Santoso, S.Pd.',
    nip: '19820625 200902 1 005',
    role: 'Guru Pamong',
    subject: 'Pendidikan Jasmani',
    email: '',
  },
];

const DEMO_STUDENTS = [
  {
    id: 'mhs_siti_rahmawati',
    nim: '220101045',
    fullName: 'Siti Rahmawati',
    prodiCampus: 'Pendidikan Matematika · Universitas Jember',
    supervisorId: 'sup_siti_aminah',
    supervisorName: 'Hj. Siti Aminah, S.Pd.',
    pin: '1234',
    teachingScore: 88,
  },
  {
    id: 'mhs_ahmad_fauzan',
    nim: '220101082',
    fullName: 'Ahmad Fauzan',
    prodiCampus: 'Pendidikan Bahasa Indonesia · Universitas Negeri Malang',
    supervisorId: 'sup_hendra_wijaya',
    supervisorName: 'Drs. Hendra Wijaya',
    pin: '2345',
    teachingScore: 85,
  },
  {
    id: 'mhs_dewi_lestari',
    nim: '220101119',
    fullName: 'Dewi Lestari',
    prodiCampus: 'Pendidikan IPA · Universitas Jember',
    supervisorId: 'sup_ratna_kusuma',
    supervisorName: 'Dra. Ratna Kusuma',
    pin: '3456',
    teachingScore: 90,
  },
  {
    id: 'mhs_rizky_pratama',
    nim: '220101154',
    fullName: 'Rizky Pratama',
    prodiCampus: 'Pendidikan Jasmani · Universitas Negeri Surabaya',
    supervisorId: 'sup_agus_santoso',
    supervisorName: 'Agus Santoso, S.Pd.',
    pin: '4567',
    teachingScore: 82,
  },
];

export function findSupervisorForStudent(
  student: Pick<StudentRecord, 'supervisorId' | 'supervisorName'> | null | undefined,
  supervisors: SupervisorRecord[]
): SupervisorRecord | null {
  if (!student || supervisors.length === 0) return null;
  if (student.supervisorId) {
    const byId = supervisors.find((s) => s.id === student.supervisorId);
    if (byId) return byId;
  }
  const targetName = student.supervisorName.trim().toLowerCase();
  if (!targetName) return null;
  return supervisors.find((s) => s.fullName.trim().toLowerCase() === targetName) || null;
}

export async function checkIsAdminUser(email?: string | null): Promise<boolean> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) return false;
  if (cleanEmail === PORTAL_CONFIG.primaryAdminEmail.toLowerCase()) return true;
  try {
    const snap = await getDoc(doc(db, 'authorized_teachers', cleanEmail));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function seedDemoStudentsIfNeeded(force = false): Promise<number> {
  const user = auth.currentUser;
  if (!user) return 0;

  try {
    if (!force) {
      const metaSnap = await getDoc(doc(db, 'portal_meta', 'seed_v1'));
      if (metaSnap.exists()) return 0;

      const existingSnap = await getDocs(
        query(collection(db, 'students'), where('portalCode', '==', PORTAL_CONFIG.portalCode), limit(1))
      );
      if (!existingSnap.empty) {
        await setDoc(doc(db, 'portal_meta', 'seed_v1'), {
          seeded: true,
          seededByUid: user.uid,
          createdAt: serverTimestamp(),
        });
        return 0;
      }
    }

    const batch = writeBatch(db);
    let createdCount = 0;

    for (const sup of DEMO_SUPERVISORS) {
      const supRef = doc(db, 'supervisors', sup.id);
      const existingSup = force ? await getDoc(supRef) : null;
      if (existingSup && existingSup.exists()) continue;

      batch.set(supRef, {
        portalCode: PORTAL_CONFIG.portalCode,
        fullName: sup.fullName,
        nip: sup.nip,
        role: sup.role,
        subject: sup.subject,
        email: sup.email,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const demo of DEMO_STUDENTS) {
      const studentRef = doc(db, 'students', demo.id);
      const existing = force ? await getDoc(studentRef) : null;
      if (existing && existing.exists()) continue;

      const pinHash = await hashStudentPin(demo.id, demo.pin);
      batch.set(studentRef, {
        portalCode: PORTAL_CONFIG.portalCode,
        nim: demo.nim,
        fullName: demo.fullName,
        prodiCampus: demo.prodiCampus,
        supervisorId: demo.supervisorId,
        supervisorName: demo.supervisorName,
        pinHash,
        teachingScore: demo.teachingScore,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdCount++;
    }

    if (!force) {
      batch.set(doc(db, 'portal_meta', 'seed_v1'), {
        seeded: true,
        seededByUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }

    if (createdCount > 0 || !force) {
      await batch.commit();
    }
    return createdCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students');
  }
}

export function subscribeStudents(
  onData: (students: StudentRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'students';
  const q = query(
    collection(db, path),
    where('portalCode', '==', PORTAL_CONFIG.portalCode),
    limit(150)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: StudentRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<StudentRecord, 'id'>),
      }));
      list.sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeAttendances(
  isAdmin: boolean,
  uid: string,
  onData: (records: AttendanceRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'attendances';
  const q = isAdmin
    ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(400))
    : query(collection(db, path), where('submittedByUid', '==', uid), limit(150));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: AttendanceRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AttendanceRecord, 'id'>),
      }));
      list.sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeJournals(
  isAdmin: boolean,
  uid: string,
  onData: (records: JournalRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'journals';
  const q = isAdmin
    ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(250))
    : query(collection(db, path), where('submittedByUid', '==', uid), limit(150));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: JournalRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<JournalRecord, 'id'>),
      }));
      list.sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function createAttendanceRecord(payload: {
  student: StudentRecord;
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
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Pengguna belum masuk.');

  const id = makeSafeId('abs');
  const path = `attendances/${id}`;

  try {
    await setDoc(doc(db, 'attendances', id), {
      portalCode: PORTAL_CONFIG.portalCode,
      studentId: payload.student.id,
      studentName: payload.student.fullName.slice(0, 100),
      studentNim: payload.student.nim.slice(0, 32),
      type: payload.type,
      punctualityStatus: payload.punctualityStatus,
      distanceMeters: Number(payload.distanceMeters.toFixed(1)),
      latitude: payload.latitude,
      longitude: payload.longitude,
      faceConfidence: Math.min(1, Math.max(0, payload.faceConfidence)),
      deviceId: payload.deviceId.slice(0, 128),
      selfieDataUrl: payload.selfieDataUrl.slice(0, 349999),
      dateKey: payload.dateKey,
      timeLabel: payload.timeLabel.slice(0, 16),
      submittedByUid: user.uid,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAttendanceByAdmin(
  attendanceId: string,
  payload: {
    student: StudentRecord;
    type: AttendanceType;
    punctualityStatus: PunctualityStatus;
    dateKey: string;
    timeLabel: string;
    distanceMeters: number;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Pengguna belum masuk.');

  const cleanDate = payload.dateKey.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    throw new Error('Format tanggal harus YYYY-MM-DD.');
  }
  const cleanTime = payload.timeLabel.trim().slice(0, 16);
  if (cleanTime.length < 5) {
    throw new Error('Format jam minimal 5 karakter (mis. 06:55).');
  }
  const rawDistance = Number(payload.distanceMeters);
  if (Number.isNaN(rawDistance)) {
    throw new Error('Jarak GPS harus berupa angka.');
  }
  const clampedDistance = Math.min(5000, Math.max(0, Number(rawDistance.toFixed(1))));

  const path = `attendances/${attendanceId}`;
  try {
    await updateDoc(doc(db, 'attendances', attendanceId), {
      studentId: payload.student.id,
      studentName: payload.student.fullName.trim().slice(0, 100),
      studentNim: payload.student.nim.trim().slice(0, 32),
      type: payload.type,
      punctualityStatus: payload.punctualityStatus,
      dateKey: cleanDate,
      timeLabel: cleanTime,
      distanceMeters: clampedDistance,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAttendanceByAdmin(attendanceId: string): Promise<void> {
  const path = `attendances/${attendanceId}`;
  try {
    await deleteDoc(doc(db, 'attendances', attendanceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function normalizeJournalCategories(
  primaryCategory: JournalCategory,
  categories?: JournalCategory[]
): { category: JournalCategory; categories: JournalCategory[] } {
  const deduped = Array.from(
    new Set(
      (categories && categories.length > 0 ? categories : [primaryCategory]).filter(
        Boolean
      )
    )
  ).slice(0, 8);
  const finalList = deduped.length > 0 ? deduped : [primaryCategory];
  return {
    category: finalList[0],
    categories: finalList,
  };
}

export async function createJournalRecord(payload: {
  student: StudentRecord;
  activityDate: string;
  category: JournalCategory;
  categories?: JournalCategory[];
  description: string;
  photoDataUrl: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Pengguna belum masuk.');

  const id = makeSafeId('jrn');
  const path = `journals/${id}`;
  const normalizedCats = normalizeJournalCategories(payload.category, payload.categories);

  try {
    await setDoc(doc(db, 'journals', id), {
      portalCode: PORTAL_CONFIG.portalCode,
      studentId: payload.student.id,
      studentName: payload.student.fullName.slice(0, 100),
      studentNim: payload.student.nim.slice(0, 32),
      activityDate: payload.activityDate,
      category: normalizedCats.category,
      categories: normalizedCats.categories,
      description: payload.description.trim().slice(0, 3000),
      photoDataUrl: payload.photoDataUrl.slice(0, 449999),
      status: 'Menunggu',
      score: 0,
      feedbackNote: '',
      reviewedByEmail: '',
      submittedByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudentJournal(
  journalId: string,
  payload: {
    activityDate: string;
    category: JournalCategory;
    categories?: JournalCategory[];
    description: string;
    photoDataUrl: string;
  }
): Promise<void> {
  const path = `journals/${journalId}`;
  const normalizedCats = normalizeJournalCategories(payload.category, payload.categories);
  try {
    await updateDoc(doc(db, 'journals', journalId), {
      activityDate: payload.activityDate,
      category: normalizedCats.category,
      categories: normalizedCats.categories,
      description: payload.description.trim().slice(0, 3000),
      photoDataUrl: payload.photoDataUrl.slice(0, 449999),
      status: 'Menunggu',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resubmitRevisedJournal(
  journalId: string,
  payload: {
    activityDate: string;
    category: JournalCategory;
    categories?: JournalCategory[];
    description: string;
    photoDataUrl: string;
  }
): Promise<void> {
  return updateStudentJournal(journalId, payload);
}

export async function deleteStudentJournal(journalId: string): Promise<void> {
  const path = `journals/${journalId}`;
  try {
    await deleteDoc(doc(db, 'journals', journalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reviewJournalRecord(
  journalId: string,
  payload: {
    status: Exclude<JournalStatus, 'Menunggu'>;
    score?: number;
    feedbackNote: string;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Pengguna belum masuk.');

  const path = `journals/${journalId}`;
  const updateBody: Record<string, unknown> = {
    status: payload.status,
    feedbackNote: payload.feedbackNote.trim().slice(0, 1500),
    reviewedByEmail: (user.email || 'guru.pamong').slice(0, 128),
    updatedAt: serverTimestamp(),
  };
  if (typeof payload.score === 'number' && !Number.isNaN(payload.score)) {
    updateBody.score = Math.min(100, Math.max(0, Math.round(payload.score)));
  }

  try {
    await updateDoc(doc(db, 'journals', journalId), updateBody);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateJournalByAdmin(
  journalId: string,
  payload: {
    activityDate: string;
    category: JournalCategory;
    categories?: JournalCategory[];
    description: string;
    photoDataUrl?: string;
    status: JournalStatus;
    feedbackNote: string;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Pengguna belum masuk.');

  const path = `journals/${journalId}`;
  const normalizedCats = normalizeJournalCategories(payload.category, payload.categories);
  const updateBody: Record<string, unknown> = {
    activityDate: payload.activityDate,
    category: normalizedCats.category,
    categories: normalizedCats.categories,
    description: payload.description.trim().slice(0, 3000),
    status: payload.status,
    feedbackNote: payload.feedbackNote.trim().slice(0, 1500),
    reviewedByEmail: (user.email || 'guru.pamong').slice(0, 128),
    updatedAt: serverTimestamp(),
  };
  if (payload.photoDataUrl) {
    updateBody.photoDataUrl = payload.photoDataUrl.slice(0, 449999);
  }

  try {
    await updateDoc(doc(db, 'journals', journalId), updateBody);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createStudentRecord(payload: {
  nim: string;
  fullName: string;
  prodiCampus: string;
  supervisorId?: string;
  supervisorName: string;
  loginEmail?: string;
  pin: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Pengguna belum masuk.');

  const id = makeSafeId('mhs');
  const pinHash = await hashStudentPin(id, payload.pin);
  const path = `students/${id}`;
  const cleanEmail = (payload.loginEmail || '').trim().toLowerCase().slice(0, 128);

  try {
    const docData: Record<string, unknown> = {
      portalCode: PORTAL_CONFIG.portalCode,
      nim: payload.nim.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32),
      fullName: payload.fullName.trim().slice(0, 100),
      prodiCampus: payload.prodiCampus.trim().slice(0, 120),
      supervisorName: payload.supervisorName.trim().slice(0, 100),
      loginEmail: cleanEmail,
      pinHash,
      teachingScore: 0,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.supervisorId) {
      docData.supervisorId = payload.supervisorId;
    }
    await setDoc(doc(db, 'students', id), docData);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudentTeachingScore(
  studentId: string,
  teachingScore: number
): Promise<void> {
  const path = `students/${studentId}`;
  const clamped = Math.min(100, Math.max(0, Number(teachingScore.toFixed(1))));
  try {
    await updateDoc(doc(db, 'students', studentId), {
      teachingScore: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStudentAspectScore(
  studentId: string,
  aspectId: string,
  score: number,
  existingCustomScores: Record<string, number> = {}
): Promise<void> {
  const path = `students/${studentId}`;
  const clamped = Math.min(100, Math.max(0, Number(score.toFixed(1))));
  const nextCustomScores: Record<string, number> = {
    ...existingCustomScores,
    [aspectId]: clamped,
  };
  try {
    const payload: Record<string, unknown> = {
      customScores: nextCustomScores,
      updatedAt: serverTimestamp(),
    };
    if (aspectId === 'teaching') {
      payload.teachingScore = clamped;
    }
    await updateDoc(doc(db, 'students', studentId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeGradingConfig(
  onData: (aspects: AssessmentAspect[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'grading_config/default';
  return onSnapshot(
    doc(db, 'grading_config', 'default'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_ASSESSMENT_ASPECTS);
        return;
      }
      const data = snap.data() as { aspects?: AssessmentAspect[] };
      if (Array.isArray(data.aspects) && data.aspects.length > 0) {
        onData(data.aspects);
      } else {
        onData(DEFAULT_ASSESSMENT_ASPECTS);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function saveGradingConfig(aspects: AssessmentAspect[]): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Pengguna belum masuk.');
  if (aspects.length === 0 || aspects.length > 15) {
    throw new Error('Jumlah aspek penilaian harus antara 1 sampai 15.');
  }
  const totalWeight = aspects.reduce((sum, a) => sum + Number(a.weight || 0), 0);
  if (Math.round(totalWeight * 10) / 10 !== 100) {
    throw new Error(`Total bobot seluruh aspek harus 100% (saat ini ${totalWeight}%).`);
  }

  const sanitizedAspects = aspects.map((a) => ({
    id: a.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || makeSafeId('asp'),
    name: a.name.trim().slice(0, 100),
    weight: Math.min(100, Math.max(0, Number(Number(a.weight).toFixed(1)))),
    sourceType: a.sourceType,
  }));

  const path = 'grading_config/default';
  try {
    await setDoc(doc(db, 'grading_config', 'default'), {
      portalCode: PORTAL_CONFIG.portalCode,
      aspects: sanitizedAspects,
      updatedByEmail: (user.email || 'guru.pamong').slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateStudentPin(studentId: string, newPin: string): Promise<void> {
  const path = `students/${studentId}`;
  const pinHash = await hashStudentPin(studentId, newPin);
  try {
    await updateDoc(doc(db, 'students', studentId), {
      pinHash,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStudentRecord(
  studentId: string,
  payload: {
    nim: string;
    fullName: string;
    prodiCampus: string;
    supervisorId?: string;
    supervisorName: string;
    loginEmail?: string;
    newPin?: string;
  }
): Promise<void> {
  const path = `students/${studentId}`;
  const updateBody: Record<string, unknown> = {
    nim: payload.nim.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32),
    fullName: payload.fullName.trim().slice(0, 100),
    prodiCampus: payload.prodiCampus.trim().slice(0, 120),
    supervisorId: payload.supervisorId ? payload.supervisorId : '',
    supervisorName: payload.supervisorName.trim().slice(0, 100),
    updatedAt: serverTimestamp(),
  };
  if (typeof payload.loginEmail === 'string') {
    updateBody.loginEmail = payload.loginEmail.trim().toLowerCase().slice(0, 128);
  }
  if (payload.newPin && /^\d{4}$/.test(payload.newPin.trim())) {
    updateBody.pinHash = await hashStudentPin(studentId, payload.newPin.trim());
  }
  try {
    await updateDoc(doc(db, 'students', studentId), updateBody);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStudentLoginEmail(
  studentId: string,
  loginEmail: string
): Promise<void> {
  const path = `students/${studentId}`;
  const cleanEmail = loginEmail.trim().toLowerCase().slice(0, 128);
  if (cleanEmail && (!cleanEmail.includes('@') || !cleanEmail.includes('.'))) {
    throw new Error('Format email Google mahasiswa tidak valid.');
  }
  try {
    await updateDoc(doc(db, 'students', studentId), {
      loginEmail: cleanEmail,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function assignStudentSupervisor(
  studentId: string,
  supervisor: SupervisorRecord | null,
  fallbackName?: string
): Promise<void> {
  const path = `students/${studentId}`;
  const cleanName = (supervisor?.fullName || fallbackName || '').trim().slice(0, 100);
  if (cleanName.length < 2) {
    throw new Error('Nama Guru Pamong minimal 2 karakter.');
  }
  try {
    await updateDoc(doc(db, 'students', studentId), {
      supervisorId: supervisor?.id || '',
      supervisorName: cleanName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudentRecord(studentId: string): Promise<void> {
  const path = `students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeSchoolProfile(
  onData: (profile: SchoolProfileRecord) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'school_profile/default';
  return onSnapshot(
    doc(db, 'school_profile', 'default'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_SCHOOL_PROFILE);
        return;
      }
      const data = snap.data() as Partial<SchoolProfileRecord>;
      onData({
        ...DEFAULT_SCHOOL_PROFILE,
        ...data,
        id: snap.id,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function saveSchoolProfile(payload: {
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
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Pengguna belum masuk.');

  const cleanSchoolName = payload.schoolName.trim().slice(0, 150);
  if (cleanSchoolName.length < 2) {
    throw new Error('Nama sekolah minimal 2 karakter.');
  }
  if (
    Number.isNaN(payload.latitude) ||
    payload.latitude < -90 ||
    payload.latitude > 90 ||
    Number.isNaN(payload.longitude) ||
    payload.longitude < -180 ||
    payload.longitude > 180
  ) {
    throw new Error('Koordinat Latitude/Longitude sekolah tidak valid.');
  }
  const radius = Math.min(5000, Math.max(10, Math.round(Number(payload.maxRadiusMeters) || 100)));
  const hour = Math.min(23, Math.max(0, Math.floor(Number(payload.onTimeHour))));
  const minute = Math.min(59, Math.max(0, Math.floor(Number(payload.onTimeMinute))));

  const path = 'school_profile/default';
  try {
    await setDoc(doc(db, 'school_profile', 'default'), {
      portalCode: PORTAL_CONFIG.portalCode,
      schoolName: cleanSchoolName,
      npsn: payload.npsn.trim().slice(0, 32),
      address: payload.address.trim().slice(0, 300),
      city: payload.city.trim().slice(0, 80),
      phoneEmail: payload.phoneEmail.trim().slice(0, 120),
      latitude: Number(payload.latitude),
      longitude: Number(payload.longitude),
      maxRadiusMeters: radius,
      onTimeHour: hour,
      onTimeMinute: minute,
      principalName: payload.principalName.trim().slice(0, 120),
      principalNip: payload.principalNip.trim().slice(0, 64),
      principalTitle: (payload.principalTitle.trim() || 'Kepala Sekolah').slice(0, 80),
      updatedByEmail: (user.email || 'admin').slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeLetterheadConfig(
  onData: (config: LetterheadConfigRecord) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'letterhead_config/default';
  return onSnapshot(
    doc(db, 'letterhead_config', 'default'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_LETTERHEAD_CONFIG);
        return;
      }
      const data = snap.data() as Partial<LetterheadConfigRecord>;
      onData({
        ...DEFAULT_LETTERHEAD_CONFIG,
        ...data,
        id: snap.id,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function saveLetterheadConfig(payload: {
  enabled: boolean;
  headerLine1: string;
  headerLine2: string;
  headerLine3: string;
  headerLine4: string;
  headerLine5: string;
  headerLine6: string;
  leftLogoDataUrl: string;
  rightLogoDataUrl: string;
  showLeftLogo: boolean;
  showRightLogo: boolean;
  borderStyle: LetterheadBorderStyle;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Pengguna belum masuk.');

  const leftLogo = payload.leftLogoDataUrl || '';
  const rightLogo = payload.rightLogoDataUrl || '';
  if (leftLogo.length > 180000) {
    throw new Error('Ukuran Logo Pemkab terlalu besar (maksimal 180 KB).');
  }
  if (rightLogo.length > 180000) {
    throw new Error('Ukuran Logo Sekolah terlalu besar (maksimal 180 KB).');
  }
  if (
    leftLogo &&
    !leftLogo.startsWith('data:image/png;base64,') &&
    !leftLogo.startsWith('data:image/jpeg;base64,')
  ) {
    throw new Error('Format Logo Pemkab harus PNG atau JPEG.');
  }
  if (
    rightLogo &&
    !rightLogo.startsWith('data:image/png;base64,') &&
    !rightLogo.startsWith('data:image/jpeg;base64,')
  ) {
    throw new Error('Format Logo Sekolah harus PNG atau JPEG.');
  }

  const borderStyle: LetterheadBorderStyle =
    payload.borderStyle === 'double' || payload.borderStyle === 'single'
      ? payload.borderStyle
      : 'thick_thin';

  const path = 'letterhead_config/default';
  try {
    await setDoc(doc(db, 'letterhead_config', 'default'), {
      portalCode: PORTAL_CONFIG.portalCode,
      enabled: Boolean(payload.enabled),
      headerLine1: payload.headerLine1.trim().slice(0, 150),
      headerLine2: payload.headerLine2.trim().slice(0, 150),
      headerLine3: payload.headerLine3.trim().slice(0, 150),
      headerLine4: payload.headerLine4.trim().slice(0, 240),
      headerLine5: payload.headerLine5.trim().slice(0, 200),
      headerLine6: payload.headerLine6.trim().slice(0, 200),
      leftLogoDataUrl: leftLogo,
      rightLogoDataUrl: rightLogo,
      showLeftLogo: Boolean(payload.showLeftLogo),
      showRightLogo: Boolean(payload.showRightLogo),
      borderStyle,
      updatedByEmail: (user.email || 'admin').slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeSupervisors(
  onData: (supervisors: SupervisorRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'supervisors';
  const q = query(
    collection(db, path),
    where('portalCode', '==', PORTAL_CONFIG.portalCode),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: SupervisorRecord[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SupervisorRecord, 'id'>),
      }));
      list.sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function createSupervisorRecord(payload: {
  fullName: string;
  nip: string;
  role: SupervisorRole;
  subject: string;
  email: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Pengguna belum masuk.');

  const id = makeSafeId('sup');
  const path = `supervisors/${id}`;
  const cleanEmail = payload.email.trim().toLowerCase().slice(0, 128);
  const cleanName = payload.fullName.trim().slice(0, 120);

  try {
    await setDoc(doc(db, 'supervisors', id), {
      portalCode: PORTAL_CONFIG.portalCode,
      fullName: cleanName,
      nip: payload.nip.trim().slice(0, 64),
      role: payload.role,
      subject: payload.subject.trim().slice(0, 120),
      email: cleanEmail,
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (cleanEmail.length >= 5 && cleanEmail.includes('@') && cleanEmail.includes('.')) {
      await setDoc(doc(db, 'authorized_teachers', cleanEmail), {
        email: cleanEmail,
        name: cleanName.slice(0, 100),
        addedByUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSupervisorRecord(
  supervisorId: string,
  payload: {
    fullName: string;
    nip: string;
    role: SupervisorRole;
    subject: string;
    email: string;
  },
  linkedStudents: StudentRecord[] = [],
  previousFullName?: string
): Promise<void> {
  const user = auth.currentUser;
  const path = `supervisors/${supervisorId}`;
  const cleanName = payload.fullName.trim().slice(0, 120);
  const cleanEmail = payload.email.trim().toLowerCase().slice(0, 128);
  try {
    await updateDoc(doc(db, 'supervisors', supervisorId), {
      fullName: cleanName,
      nip: payload.nip.trim().slice(0, 64),
      role: payload.role,
      subject: payload.subject.trim().slice(0, 120),
      email: cleanEmail,
      updatedAt: serverTimestamp(),
    });

    if (user && cleanEmail.length >= 5 && cleanEmail.includes('@') && cleanEmail.includes('.')) {
      await setDoc(doc(db, 'authorized_teachers', cleanEmail), {
        email: cleanEmail,
        name: cleanName.slice(0, 100),
        addedByUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }

    // Propagate updated supervisor name & ID to linked students
    const prevLower = previousFullName?.trim().toLowerCase() || '';
    const affected = linkedStudents.filter(
      (st) =>
        st.supervisorId === supervisorId ||
        (prevLower && st.supervisorName.trim().toLowerCase() === prevLower)
    );
    if (affected.length > 0) {
      const batch = writeBatch(db);
      for (const st of affected) {
        batch.update(doc(db, 'students', st.id), {
          supervisorId,
          supervisorName: cleanName.slice(0, 100),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSupervisorRecord(supervisorId: string): Promise<void> {
  const path = `supervisors/${supervisorId}`;
  try {
    await deleteDoc(doc(db, 'supervisors', supervisorId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listAuthorizedTeachers(): Promise<AuthorizedTeacherRecord[]> {
  const path = 'authorized_teachers';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AuthorizedTeacherRecord, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAuthorizedTeacher(email: string, name: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Pengguna belum masuk.');
  const cleanEmail = email.trim().toLowerCase().slice(0, 128);
  const path = `authorized_teachers/${cleanEmail}`;
  try {
    await setDoc(doc(db, 'authorized_teachers', cleanEmail), {
      email: cleanEmail,
      name: name.trim().slice(0, 100),
      addedByUid: user.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAuthorizedTeacher(email: string): Promise<void> {
  const path = `authorized_teachers/${email}`;
  try {
    await deleteDoc(doc(db, 'authorized_teachers', email));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Menghitung rekap penilaian akhir otomatis per mahasiswa berdasarkan
 * daftar aspek & bobot yang dikonfigurasi oleh Guru Pamong.
 */
export function computeGradeSummaries(
  students: StudentRecord[],
  attendances: AttendanceRecord[],
  journals: JournalRecord[],
  aspects: AssessmentAspect[] = DEFAULT_ASSESSMENT_ASPECTS
): StudentGradeSummary[] {
  return students.map((student) => {
    const studentAbsen = attendances.filter((a) => a.studentId === student.id);
    const checkIns = studentAbsen.filter((a) => a.type === 'Absen Masuk');
    const checkOuts = studentAbsen.filter((a) => a.type === 'Absen Pulang');

    const totalPresent = checkIns.length;
    const totalLate = checkIns.filter(
      (a) => a.punctualityStatus === 'TL' || a.punctualityStatus === 'Terlambat'
    ).length;
    const totalOnTime = totalPresent - totalLate;

    const disciplineScore =
      totalPresent === 0
        ? 0
        : Number((((totalOnTime * 100 + totalLate * 70) / totalPresent)).toFixed(1));

    const studentJournals = journals.filter((j) => j.studentId === student.id);
    const approvedJournals = studentJournals.filter(
      (j) => (j.status || '').trim() === 'Disetujui'
    );
    const pendingJournalCount = studentJournals.filter(
      (j) => (j.status || '').trim() === 'Menunggu'
    ).length;
    const revisionJournalCount = studentJournals.filter(
      (j) => (j.status || '').trim() === 'Revisi'
    ).length;
    const totalJournalCount = studentJournals.length;
    const approvedJournalCount = approvedJournals.length;
    const avgJournalScore =
      approvedJournalCount === 0
        ? 0
        : Number(
            (
              approvedJournals.reduce((sum, item) => sum + (Number(item.score) || 0), 0) /
              approvedJournalCount
            ).toFixed(1)
          );

    const teachingScore = Number(
      student.customScores?.teaching ?? student.teachingScore ?? 0
    );

    const aspectScores: Record<string, number> = {};
    let weightedTotal = 0;

    for (const aspect of aspects) {
      let score = 0;
      const stored = student.customScores?.[aspect.id];
      if (aspect.sourceType === 'auto_discipline') {
        score = disciplineScore;
      } else if (aspect.sourceType === 'auto_journal') {
        score = typeof stored === 'number' ? stored : avgJournalScore;
      } else {
        if (typeof stored === 'number') {
          score = stored;
        } else if (aspect.id === 'teaching') {
          score = Number(student.teachingScore || 0);
        } else {
          score = 0;
        }
      }
      aspectScores[aspect.id] = Number(score.toFixed(1));
      weightedTotal += score * (Number(aspect.weight || 0) / 100);
    }

    const finalScore = Number(weightedTotal.toFixed(1));

    let letterGrade: 'A' | 'B' | 'C' | 'D' = 'D';
    if (finalScore >= 85) letterGrade = 'A';
    else if (finalScore >= 75) letterGrade = 'B';
    else if (finalScore >= 60) letterGrade = 'C';

    return {
      student,
      totalPresent,
      totalLate,
      totalCheckout: checkOuts.length,
      disciplineScore,
      approvedJournalCount,
      totalJournalCount,
      pendingJournalCount,
      revisionJournalCount,
      avgJournalScore,
      teachingScore,
      aspectScores,
      finalScore,
      letterGrade,
    };
  });
}

export function computeAttendanceSummaries(
  students: StudentRecord[],
  attendances: AttendanceRecord[],
  dateFrom?: string,
  dateTo?: string,
  studentFilterId?: string
): StudentAttendanceSummary[] {
  const filteredAttendance = attendances.filter((a) => {
    if (dateFrom && a.dateKey < dateFrom) return false;
    if (dateTo && a.dateKey > dateTo) return false;
    if (studentFilterId && a.studentId !== studentFilterId) return false;
    return true;
  });

  const targetStudents = studentFilterId
    ? students.filter((s) => s.id === studentFilterId)
    : students;

  return targetStudents.map((student) => {
    const mine = filteredAttendance.filter((a) => a.studentId === student.id);
    const checkIns = mine.filter((a) => a.type === 'Absen Masuk');
    const checkOuts = mine.filter((a) => a.type === 'Absen Pulang');

    const lateCount = checkIns.filter(
      (a) => a.punctualityStatus === 'TL' || a.punctualityStatus === 'Terlambat'
    ).length;
    const onTimeCount = checkIns.length - lateCount;
    const pswCount = checkOuts.filter((a) => a.punctualityStatus === 'PSW').length;
    const normalCheckOutCount = checkOuts.length - pswCount;
    const onTimePercent =
      checkIns.length === 0
        ? 0
        : Number(((onTimeCount / checkIns.length) * 100).toFixed(1));

    return {
      student,
      totalCheckIn: checkIns.length,
      onTimeCount,
      lateCount,
      checkOutCount: checkOuts.length,
      normalCheckOutCount,
      pswCount,
      onTimePercent,
    };
  });
}
