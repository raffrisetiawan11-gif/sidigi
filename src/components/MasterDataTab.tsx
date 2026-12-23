import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Crosshair,
  Download,
  Edit3,
  FileJson,
  KeyRound,
  Link2,
  Mail,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  BackupRestoreDuotoneIcon,
  LetterheadDuotoneIcon,
  LoginDeviceDuotoneIcon,
  MappingDuotoneIcon,
  MasterDataDuotoneIcon,
  PamongUserDuotoneIcon,
  PrincipalDuotoneIcon,
  SchoolDuotoneIcon,
  StudentCapDuotoneIcon,
} from './ModernMenuIcons';
import { LetterheadEditorSection } from './LetterheadEditorSection';
import { PORTAL_CONFIG } from '../config/portalConfig';
import {
  exportPortalBackupJson,
  parseBackupFile,
  restorePortalBackup,
  type PortalBackupFile,
  type RestoreOptions,
  type RestoreReport,
} from '../lib/backupService';
import { formatGeolocationError, getCurrentPositionResilient } from '../lib/geo';
import {
  addAuthorizedTeacher,
  assignStudentSupervisor,
  createStudentRecord,
  createSupervisorRecord,
  deleteStudentRecord,
  deleteSupervisorRecord,
  findSupervisorForStudent,
  listAuthorizedTeachers,
  removeAuthorizedTeacher,
  saveSchoolProfile,
  seedDemoStudentsIfNeeded,
  updateStudentLoginEmail,
  updateStudentPin,
  updateStudentRecord,
  updateSupervisorRecord,
} from '../lib/portalService';
import {
  DEFAULT_SCHOOL_PROFILE,
  type AuthorizedTeacherRecord,
  type LetterheadConfigRecord,
  type SchoolProfileRecord,
  type StudentRecord,
  type SupervisorRecord,
  type SupervisorRole,
} from '../types/portal';

interface MasterDataTabProps {
  isAdmin: boolean;
  userEmail: string | null;
  schoolProfile: SchoolProfileRecord;
  letterheadConfig: LetterheadConfigRecord;
  supervisors: SupervisorRecord[];
  students: StudentRecord[];
  onBackToAttendance: () => void;
}

type MasterSection =
  | 'sekolah'
  | 'kop'
  | 'kepsek'
  | 'pamong'
  | 'mahasiswa'
  | 'mapping'
  | 'akses'
  | 'backup';

const SUPERVISOR_ROLES: SupervisorRole[] = [
  'Guru Pamong',
  'Guru Koordinator',
  'Guru Pamong & Koordinator',
];

export const MasterDataTab: React.FC<MasterDataTabProps> = ({
  isAdmin,
  userEmail,
  schoolProfile,
  letterheadConfig,
  supervisors,
  students,
  onBackToAttendance,
}) => {
  const [section, setSection] = useState<MasterSection>('sekolah');

  // --- School Profile & Principal State ---
  const [schoolName, setSchoolName] = useState(schoolProfile.schoolName);
  const [npsn, setNpsn] = useState(schoolProfile.npsn);
  const [address, setAddress] = useState(schoolProfile.address);
  const [city, setCity] = useState(schoolProfile.city);
  const [phoneEmail, setPhoneEmail] = useState(schoolProfile.phoneEmail);
  const [latitude, setLatitude] = useState(String(schoolProfile.latitude));
  const [longitude, setLongitude] = useState(String(schoolProfile.longitude));
  const [maxRadiusMeters, setMaxRadiusMeters] = useState(String(schoolProfile.maxRadiusMeters));
  const [onTimeValue, setOnTimeValue] = useState(
    `${String(schoolProfile.onTimeHour).padStart(2, '0')}:${String(schoolProfile.onTimeMinute).padStart(2, '0')}`
  );
  const [principalName, setPrincipalName] = useState(schoolProfile.principalName);
  const [principalNip, setPrincipalNip] = useState(schoolProfile.principalNip);
  const [principalTitle, setPrincipalTitle] = useState(schoolProfile.principalTitle || 'Kepala Sekolah');

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);

  // Sync local draft when Firestore updates
  useEffect(() => {
    setSchoolName(schoolProfile.schoolName);
    setNpsn(schoolProfile.npsn);
    setAddress(schoolProfile.address);
    setCity(schoolProfile.city);
    setPhoneEmail(schoolProfile.phoneEmail);
    setLatitude(String(schoolProfile.latitude));
    setLongitude(String(schoolProfile.longitude));
    setMaxRadiusMeters(String(schoolProfile.maxRadiusMeters));
    setOnTimeValue(
      `${String(schoolProfile.onTimeHour).padStart(2, '0')}:${String(schoolProfile.onTimeMinute).padStart(2, '0')}`
    );
    setPrincipalName(schoolProfile.principalName);
    setPrincipalNip(schoolProfile.principalNip);
    setPrincipalTitle(schoolProfile.principalTitle || 'Kepala Sekolah');
  }, [schoolProfile]);

  // --- Supervisors (Guru Pamong / Koordinator) State ---
  const [editingSupervisorId, setEditingSupervisorId] = useState<string | null>(null);
  const [editingSupervisorPrevName, setEditingSupervisorPrevName] = useState<string>('');
  const [supName, setSupName] = useState('');
  const [supNip, setSupNip] = useState('');
  const [supRole, setSupRole] = useState<SupervisorRole>('Guru Pamong');
  const [supSubject, setSupSubject] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [savingSupervisor, setSavingSupervisor] = useState(false);
  const [supervisorMsg, setSupervisorMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [confirmDeleteSupId, setConfirmDeleteSupId] = useState<string | null>(null);

  // --- Authorized Teachers (Google Admin Access) ---
  const [teachers, setTeachers] = useState<AuthorizedTeacherRecord[]>([]);
  const [teacherEmail, setTeacherEmail] = useState('');
  const [teacherName, setTeacherName] = useState('');
  const [teacherMsg, setTeacherMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savingTeacher, setSavingTeacher] = useState(false);

  useEffect(() => {
    if (isAdmin) {
      listAuthorizedTeachers()
        .then(setTeachers)
        .catch(() => {
          // handled silently
        });
    }
  }, [isAdmin]);

  // --- Students State ---
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [stuNim, setStuNim] = useState('');
  const [stuName, setStuName] = useState('');
  const [stuProdi, setStuProdi] = useState('');
  const [stuSupervisorId, setStuSupervisorId] = useState('');
  const [stuSupervisor, setStuSupervisor] = useState('');
  const [stuLoginEmail, setStuLoginEmail] = useState('');
  const [stuPin, setStuPin] = useState('');
  const [savingStudent, setSavingStudent] = useState(false);
  const [studentMsg, setStudentMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentSupervisorFilter, setStudentSupervisorFilter] = useState<string>('');
  const [confirmDeleteStuId, setConfirmDeleteStuId] = useState<string | null>(null);
  const [resetPinStuId, setResetPinStuId] = useState<string | null>(null);
  const [resetPinValue, setResetPinValue] = useState('');
  const [assigningStudentId, setAssigningStudentId] = useState<string | null>(null);
  const [mappingMsg, setMappingMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // --- Student Login Email Inline State (Akses Login Sub-Tab) ---
  const [studentEmailDrafts, setStudentEmailDrafts] = useState<Record<string, string>>({});
  const [savingStuEmailId, setSavingStuEmailId] = useState<string | null>(null);
  const [stuAccessMsg, setStuAccessMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // --- Backup & Restore State ---
  const [exportingBackup, setExportingBackup] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [parsedBackup, setParsedBackup] = useState<PortalBackupFile | null>(null);
  const [restoreFileName, setRestoreFileName] = useState('');
  const [restoreOptions, setRestoreOptions] = useState<RestoreOptions>({
    includeMaster: true,
    includeAccess: true,
    includeJournals: true,
    includeAttendances: true,
  });
  const [confirmingRestore, setConfirmingRestore] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState('');
  const [restoreReport, setRestoreReport] = useState<RestoreReport | null>(null);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      const matchedSup = findSupervisorForStudent(s, supervisors);
      if (studentSupervisorFilter === '__unlinked__') {
        if (matchedSup) return false;
      } else if (studentSupervisorFilter) {
        if (matchedSup?.id !== studentSupervisorFilter && s.supervisorId !== studentSupervisorFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.nim.toLowerCase().includes(q) ||
        s.prodiCampus.toLowerCase().includes(q) ||
        (matchedSup?.fullName || s.supervisorName).toLowerCase().includes(q)
      );
    });
  }, [students, supervisors, studentSearch, studentSupervisorFilter]);

  // Strict Admin Guard
  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto my-10 bg-white border border-sky-200 shadow-lg shadow-sky-900/5 rounded-2xl p-6 sm:p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-red-700 mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-slate-900">Akses Khusus Administrator</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Menu Master Data hanya dapat dibuka oleh akun Admin sekolah atau Guru Pamong yang telah diberi hak akses oleh Admin Utama.
          </p>
          {userEmail && (
            <p className="text-xs font-mono text-slate-500 pt-1">Akun aktif: {userEmail}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onBackToAttendance}
          className="min-h-[44px] inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white text-sm font-semibold transition-all"
        >
          Kembali ke Halaman Absensi
        </button>
      </div>
    );
  }

  // --- Handlers: School Profile & Principal ---
  const handleUseCurrentGps = async () => {
    setLocatingGps(true);
    setProfileMsg(null);
    try {
      const pos = await getCurrentPositionResilient();
      setLatitude(pos.coords.latitude.toFixed(8));
      setLongitude(pos.coords.longitude.toFixed(8));
      setProfileMsg({
        type: 'ok',
        text: `Koordinat lokasi saat ini berhasil diisikan (akurasi ±${Math.round(
          pos.coords.accuracy
        )} m). Klik Simpan untuk menerapkan.`,
      });
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: formatGeolocationError(err),
      });
    } finally {
      setLocatingGps(false);
    }
  };

  const handleSaveSchoolAndPrincipal = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);

    const parsedLat = Number(latitude);
    const parsedLng = Number(longitude);
    const parsedRadius = Number(maxRadiusMeters);
    const [hhRaw, mmRaw] = onTimeValue.split(':');
    const parsedHour = Number(hhRaw);
    const parsedMin = Number(mmRaw);

    if (schoolName.trim().length < 2) {
      setProfileMsg({ type: 'err', text: 'Nama sekolah wajib diisi minimal 2 karakter.' });
      return;
    }
    if (
      Number.isNaN(parsedLat) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      Number.isNaN(parsedLng) ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setProfileMsg({ type: 'err', text: 'Koordinat Latitude atau Longitude tidak valid.' });
      return;
    }
    if (Number.isNaN(parsedRadius) || parsedRadius < 10 || parsedRadius > 5000) {
      setProfileMsg({ type: 'err', text: 'Radius absensi harus antara 10 sampai 5000 meter.' });
      return;
    }
    if (Number.isNaN(parsedHour) || Number.isNaN(parsedMin)) {
      setProfileMsg({ type: 'err', text: 'Format jam masuk tepat waktu tidak valid.' });
      return;
    }

    setSavingProfile(true);
    try {
      await saveSchoolProfile({
        schoolName,
        npsn,
        address,
        city,
        phoneEmail,
        latitude: parsedLat,
        longitude: parsedLng,
        maxRadiusMeters: parsedRadius,
        onTimeHour: parsedHour,
        onTimeMinute: parsedMin,
        principalName,
        principalNip,
        principalTitle,
      });
      setProfileMsg({
        type: 'ok',
        text: 'Data profil sekolah dan kepala sekolah berhasil disimpan.',
      });
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan profil sekolah.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  // --- Handlers: Supervisors ---
  const resetSupervisorForm = () => {
    setEditingSupervisorId(null);
    setEditingSupervisorPrevName('');
    setSupName('');
    setSupNip('');
    setSupRole('Guru Pamong');
    setSupSubject('');
    setSupEmail('');
  };

  const handleStartEditSupervisor = (sup: SupervisorRecord) => {
    setEditingSupervisorId(sup.id);
    setEditingSupervisorPrevName(sup.fullName);
    setSupName(sup.fullName);
    setSupNip(sup.nip);
    setSupRole(sup.role);
    setSupSubject(sup.subject);
    setSupEmail(sup.email);
    setSupervisorMsg(null);
  };

  const handleSubmitSupervisor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupervisorMsg(null);
    if (supName.trim().length < 2) {
      setSupervisorMsg({ type: 'err', text: 'Nama Guru Pamong minimal 2 karakter.' });
      return;
    }
    setSavingSupervisor(true);
    try {
      if (editingSupervisorId) {
        await updateSupervisorRecord(
          editingSupervisorId,
          {
            fullName: supName,
            nip: supNip,
            role: supRole,
            subject: supSubject,
            email: supEmail,
          },
          students,
          editingSupervisorPrevName
        );
        setSupervisorMsg({
          type: 'ok',
          text: 'Data Guru Pamong & NIP berhasil diperbarui dan disinkronkan ke mahasiswa terkait.',
        });
      } else {
        await createSupervisorRecord({
          fullName: supName,
          nip: supNip,
          role: supRole,
          subject: supSubject,
          email: supEmail,
        });
        setSupervisorMsg({ type: 'ok', text: 'Data Guru Pamong baru berhasil ditambahkan.' });
      }
      if (supEmail.trim().includes('@')) {
        listAuthorizedTeachers()
          .then(setTeachers)
          .catch(() => {});
      }
      resetSupervisorForm();
    } catch (err) {
      setSupervisorMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data Guru Pamong.',
      });
    } finally {
      setSavingSupervisor(false);
    }
  };

  const handleDeleteSupervisor = async (id: string) => {
    setSupervisorMsg(null);
    try {
      await deleteSupervisorRecord(id);
      setConfirmDeleteSupId(null);
      if (editingSupervisorId === id) resetSupervisorForm();
      setSupervisorMsg({ type: 'ok', text: 'Data Guru Pamong telah dihapus.' });
    } catch (err) {
      setSupervisorMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus data Guru Pamong.',
      });
    }
  };

  const handleAddAuthorizedTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeacherMsg(null);
    if (!teacherEmail.includes('@') || teacherName.trim().length < 2) {
      setTeacherMsg({ type: 'err', text: 'Masukkan email Google dan nama pengguna yang valid.' });
      return;
    }
    setSavingTeacher(true);
    try {
      await addAuthorizedTeacher(teacherEmail, teacherName);
      const updated = await listAuthorizedTeachers();
      setTeachers(updated);
      setTeacherEmail('');
      setTeacherName('');
      setTeacherMsg({
        type: 'ok',
        text: 'Akun Google Admin / Guru Pamong berhasil didaftarkan untuk login dari perangkat berbeda.',
      });
    } catch (err) {
      setTeacherMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menambahkan akses akun.',
      });
    } finally {
      setSavingTeacher(false);
    }
  };

  // --- Handlers: Students ---
  const resetStudentForm = () => {
    setEditingStudentId(null);
    setStuNim('');
    setStuName('');
    setStuProdi('');
    setStuSupervisorId('');
    setStuSupervisor('');
    setStuLoginEmail('');
    setStuPin('');
  };

  const handleStartEditStudent = (s: StudentRecord) => {
    const matchedSup = findSupervisorForStudent(s, supervisors);
    setEditingStudentId(s.id);
    setStuNim(s.nim);
    setStuName(s.fullName);
    setStuProdi(s.prodiCampus);
    setStuSupervisorId(matchedSup?.id || s.supervisorId || '');
    setStuSupervisor(matchedSup?.fullName || s.supervisorName);
    setStuLoginEmail(s.loginEmail || '');
    setStuPin('');
    setStudentMsg(null);
  };

  const handleSubmitStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudentMsg(null);

    if (stuNim.trim().length < 3) {
      setStudentMsg({ type: 'err', text: 'NIM minimal 3 karakter.' });
      return;
    }
    if (stuName.trim().length < 2) {
      setStudentMsg({ type: 'err', text: 'Nama lengkap mahasiswa wajib diisi.' });
      return;
    }
    if (stuProdi.trim().length < 2 || stuSupervisor.trim().length < 2) {
      setStudentMsg({ type: 'err', text: 'Prodi/Kampus dan Guru Pamong wajib dipilih/diisi.' });
      return;
    }
    const cleanEmail = stuLoginEmail.trim().toLowerCase();
    if (cleanEmail && (!cleanEmail.includes('@') || !cleanEmail.includes('.'))) {
      setStudentMsg({ type: 'err', text: 'Format email Google mahasiswa tidak valid.' });
      return;
    }
    if (!editingStudentId && !/^\d{4}$/.test(stuPin.trim())) {
      setStudentMsg({ type: 'err', text: 'PIN mahasiswa wajib 4 digit angka.' });
      return;
    }
    if (editingStudentId && stuPin.trim().length > 0 && !/^\d{4}$/.test(stuPin.trim())) {
      setStudentMsg({ type: 'err', text: 'PIN baru harus 4 digit angka (atau kosongkan jika tetap).' });
      return;
    }

    const matchedByChoice =
      supervisors.find((sup) => sup.id === stuSupervisorId) ||
      supervisors.find(
        (sup) => sup.fullName.trim().toLowerCase() === stuSupervisor.trim().toLowerCase()
      );

    setSavingStudent(true);
    try {
      if (editingStudentId) {
        await updateStudentRecord(editingStudentId, {
          nim: stuNim,
          fullName: stuName,
          prodiCampus: stuProdi,
          supervisorId: matchedByChoice?.id || '',
          supervisorName: matchedByChoice?.fullName || stuSupervisor,
          loginEmail: cleanEmail,
          newPin: stuPin.trim() || undefined,
        });
        setStudentMsg({ type: 'ok', text: `Data mahasiswa ${stuName.trim()} berhasil diperbarui.` });
      } else {
        await createStudentRecord({
          nim: stuNim,
          fullName: stuName,
          prodiCampus: stuProdi,
          supervisorId: matchedByChoice?.id || undefined,
          supervisorName: matchedByChoice?.fullName || stuSupervisor,
          loginEmail: cleanEmail,
          pin: stuPin.trim(),
        });
        setStudentMsg({ type: 'ok', text: 'Mahasiswa baru berhasil ditambahkan ke Master Data.' });
      }
      resetStudentForm();
    } catch (err) {
      setStudentMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data mahasiswa.',
      });
    } finally {
      setSavingStudent(false);
    }
  };

  const handleSeedDemo = async () => {
    setStudentMsg(null);
    try {
      const count = await seedDemoStudentsIfNeeded(true);
      setStudentMsg({
        type: 'ok',
        text:
          count > 0
            ? `${count} data contoh mahasiswa berhasil ditambahkan (PIN: 1234 / 2345 / 3456 / 4567).`
            : 'Semua data contoh mahasiswa sudah tersedia.',
      });
    } catch (err) {
      setStudentMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat data contoh.',
      });
    }
  };

  const handleSaveNewPin = async (studentId: string) => {
    if (!/^\d{4}$/.test(resetPinValue.trim())) {
      setStudentMsg({ type: 'err', text: 'PIN baru harus 4 digit angka.' });
      return;
    }
    try {
      await updateStudentPin(studentId, resetPinValue.trim());
      setResetPinStuId(null);
      setResetPinValue('');
      setStudentMsg({ type: 'ok', text: 'PIN mahasiswa berhasil diperbarui.' });
    } catch (err) {
      setStudentMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui PIN.',
      });
    }
  };

  const handleDeleteStudent = async (studentId: string) => {
    try {
      await deleteStudentRecord(studentId);
      setConfirmDeleteStuId(null);
      if (editingStudentId === studentId) resetStudentForm();
      setStudentMsg({ type: 'ok', text: 'Data mahasiswa dihapus dari Master Data.' });
    } catch (err) {
      setStudentMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus mahasiswa.',
      });
    }
  };

  const handleQuickAssignSupervisor = async (student: StudentRecord, supervisorId: string) => {
    if (!supervisorId) return;
    const chosen = supervisors.find((sup) => sup.id === supervisorId) || null;
    if (!chosen) return;

    setAssigningStudentId(student.id);
    setMappingMsg(null);
    setStudentMsg(null);
    try {
      await assignStudentSupervisor(student.id, chosen);
      const okText = `${student.fullName} kini terhubung dengan Guru Pamong ${chosen.fullName}${
        chosen.nip ? ` (NIP ${chosen.nip})` : ''
      }.`;
      setMappingMsg({ type: 'ok', text: okText });
      setStudentMsg({ type: 'ok', text: okText });
    } catch (err) {
      const errText =
        err instanceof Error ? err.message : 'Gagal menetapkan Guru Pamong untuk mahasiswa.';
      setMappingMsg({ type: 'err', text: errText });
      setStudentMsg({ type: 'err', text: errText });
    } finally {
      setAssigningStudentId(null);
    }
  };

  const handleSaveStudentLoginEmail = async (student: StudentRecord) => {
    const draft = (studentEmailDrafts[student.id] ?? student.loginEmail ?? '').trim().toLowerCase();
    setSavingStuEmailId(student.id);
    setStuAccessMsg(null);
    try {
      await updateStudentLoginEmail(student.id, draft);
      setStuAccessMsg({
        type: 'ok',
        text: draft
          ? `Email login ${student.fullName} (${draft}) tersimpan.`
          : `Email login ${student.fullName} dikosongkan.`,
      });
    } catch (err) {
      setStuAccessMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan email login mahasiswa.',
      });
    } finally {
      setSavingStuEmailId(null);
    }
  };

  const handleExportBackup = async () => {
    setExportingBackup(true);
    setBackupNotice(null);
    try {
      const { fileName, backup } = await exportPortalBackupJson(userEmail);
      setBackupNotice({
        type: 'ok',
        text: `File backup "${fileName}" berhasil diunduh (${backup.counts.students} mahasiswa, ${backup.counts.supervisors} pamong, ${backup.counts.journals} jurnal, ${backup.counts.attendances} absensi).`,
      });
    } catch (err) {
      setBackupNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuat file backup data.',
      });
    } finally {
      setExportingBackup(false);
    }
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupNotice(null);
    setRestoreReport(null);
    setConfirmingRestore(false);
    try {
      const text = await file.text();
      const parsed = parseBackupFile(text);
      setParsedBackup(parsed);
      setRestoreFileName(file.name);
    } catch (err) {
      setParsedBackup(null);
      setRestoreFileName('');
      setBackupNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'File backup tidak valid.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleRunRestore = async () => {
    if (!parsedBackup) return;
    setRestoring(true);
    setBackupNotice(null);
    setRestoreReport(null);
    setRestoreProgress('Memulai proses restore...');
    try {
      const report = await restorePortalBackup(parsedBackup, restoreOptions, (msg) => {
        setRestoreProgress(msg);
      });
      const updatedTeachers = await listAuthorizedTeachers().catch(() => teachers);
      setTeachers(updatedTeachers);
      setRestoreReport(report);
      setConfirmingRestore(false);
      setBackupNotice({
        type: 'ok',
        text: 'Proses restore data dari file backup selesai dijalankan.',
      });
    } catch (err) {
      setBackupNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memulihkan data dari file backup.',
      });
    } finally {
      setRestoring(false);
      setRestoreProgress('');
    }
  };

  const subTabs: {
    id: MasterSection;
    label: string;
    caption: string;
    icon: React.ReactNode;
    idleTile: string;
    activeTile: string;
    activeCard: string;
  }[] = [
    {
      id: 'sekolah',
      label: 'Profil Sekolah',
      caption: 'GPS & Identitas',
      icon: <SchoolDuotoneIcon className="w-5 h-5" />,
      idleTile: 'bg-blue-50 text-blue-600',
      activeTile: 'bg-gradient-to-br from-blue-600 to-cyan-600 text-white shadow-sm',
      activeCard: 'bg-white border-blue-600/40 ring-2 ring-blue-600/15 shadow-sm text-slate-900',
    },
    {
      id: 'kop',
      label: 'Kop Surat Resmi',
      caption:
        letterheadConfig.leftLogoDataUrl || letterheadConfig.rightLogoDataUrl
          ? 'Logo Terpasang'
          : 'Teks & 2 Logo',
      icon: <LetterheadDuotoneIcon className="w-5 h-5" />,
      idleTile: 'bg-sky-50 text-sky-600',
      activeTile: 'bg-gradient-to-br from-sky-600 to-blue-600 text-white shadow-sm',
      activeCard: 'bg-white border-sky-600/40 ring-2 ring-sky-600/15 shadow-sm text-slate-900',
    },
    {
      id: 'kepsek',
      label: 'Kepala Sekolah',
      caption: 'Nama & NIP',
      icon: <PrincipalDuotoneIcon className="w-5 h-5" />,
      idleTile: 'bg-indigo-50 text-indigo-600',
      activeTile: 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm',
      activeCard: 'bg-white border-indigo-600/40 ring-2 ring-indigo-600/15 shadow-sm text-slate-900',
    },
    {
      id: 'pamong',
      label: 'Guru Pamong',
      caption: `${supervisors.length} Terdaftar`,
      icon: <PamongUserDuotoneIcon className="w-5 h-5" />,
      idleTile: 'bg-emerald-50 text-emerald-600',
      activeTile: 'bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm',
      activeCard: 'bg-white border-emerald-600/40 ring-2 ring-emerald-600/15 shadow-sm text-slate-900',
    },
    {
      id: 'mahasiswa',
      label: 'Data Mahasiswa',
      caption: `${students.length} Mahasiswa`,
      icon: <StudentCapDuotoneIcon className="w-5 h-5" />,
      idleTile: 'bg-violet-50 text-violet-600',
      activeTile: 'bg-gradient-to-br from-violet-600 to-purple-600 text-white shadow-sm',
      activeCard: 'bg-white border-violet-600/40 ring-2 ring-violet-600/15 shadow-sm text-slate-900',
    },
    {
      id: 'mapping',
      label: 'Pemetaan Pamong',
      caption: 'Atur Bimbingan',
      icon: <MappingDuotoneIcon className="w-5 h-5" />,
      idleTile: 'bg-amber-50 text-amber-600',
      activeTile: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm',
      activeCard: 'bg-white border-amber-600/40 ring-2 ring-amber-600/15 shadow-sm text-slate-900',
    },
    {
      id: 'akses',
      label: 'Akses Login',
      caption: `${teachers.length} Akun Guru`,
      icon: <LoginDeviceDuotoneIcon className="w-5 h-5" />,
      idleTile: 'bg-cyan-50 text-cyan-700',
      activeTile: 'bg-gradient-to-br from-cyan-600 to-blue-600 text-white shadow-sm',
      activeCard: 'bg-white border-cyan-600/40 ring-2 ring-cyan-600/15 shadow-sm text-slate-900',
    },
    {
      id: 'backup',
      label: 'Backup & Restore',
      caption: 'File JSON',
      icon: <BackupRestoreDuotoneIcon className="w-5 h-5" />,
      idleTile: 'bg-rose-50 text-rose-600',
      activeTile: 'bg-gradient-to-br from-rose-600 to-pink-600 text-white shadow-sm',
      activeCard: 'bg-white border-rose-600/40 ring-2 ring-rose-600/15 shadow-sm text-slate-900',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header & Summary Strip */}
      <div className="border-b border-sky-200 pb-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 mb-1">
              <MasterDataDuotoneIcon className="w-4 h-4" />
              <span>KHUSUS ADMIN · {userEmail}</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              Master Data Portal PLP Spatnova
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Kelola data profil sekolah, kepala sekolah, guru pamong/koordinator, dan daftar mahasiswa dalam satu tempat.
            </p>
          </div>
        </div>

        {/* Clean Unboxed Status Metrics */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 pt-1">
          <span>
            Sekolah: <strong className="text-slate-900">{schoolProfile.schoolName}</strong>
          </span>
          <span aria-hidden="true" className="text-sky-300">
            ·
          </span>
          <span>
            Kepala Sekolah:{' '}
            <strong className="text-slate-900">
              {schoolProfile.principalName || 'Belum diisi'}
            </strong>
          </span>
          <span aria-hidden="true" className="text-sky-300">
            ·
          </span>
          <span className="tabular-nums">
            Guru Pamong: <strong className="text-slate-900 font-mono">{supervisors.length}</strong>
          </span>
          <span aria-hidden="true" className="text-sky-300">
            ·
          </span>
          <span className="tabular-nums">
            Mahasiswa: <strong className="text-slate-900 font-mono">{students.length}</strong>
          </span>
        </div>

        {/* Sub-menu Switcher with Eye-Catching Duotone Icon Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-1">
          {subTabs.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`group min-h-[56px] p-2.5 rounded-xl border text-left flex items-center gap-3 transition-all duration-150 ${
                  active
                    ? item.activeCard
                    : 'bg-white border-sky-200/90 text-slate-700 hover:border-sky-300 hover:bg-sky-50/70'
                }`}
              >
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                    active ? item.activeTile : item.idleTile
                  }`}
                >
                  {item.icon}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs sm:text-sm font-semibold leading-tight truncate">
                    {item.label}
                  </span>
                  <span className="block text-[11px] font-mono tabular-nums text-slate-500 mt-0.5 truncate">
                    {item.caption}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: PROFIL SEKOLAH */}
      {section === 'sekolah' && (
        <form
          onSubmit={handleSaveSchoolAndPrincipal}
          className="bg-white border border-sky-200/90 shadow-sm shadow-sky-900/[0.04] rounded-2xl p-5 sm:p-6 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-4">
            <div className="flex items-center gap-2.5">
              <Building2 className="w-5 h-5 text-sky-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Data Profil Sekolah & Aturan Absensi
                </h2>
                <p className="text-xs text-slate-500">
                  Identitas ini otomatis tampil pada kop cetak jurnal dan menjadi acuan GPS & jam masuk absensi.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setLatitude(String(DEFAULT_SCHOOL_PROFILE.latitude));
                setLongitude(String(DEFAULT_SCHOOL_PROFILE.longitude));
                setMaxRadiusMeters(String(DEFAULT_SCHOOL_PROFILE.maxRadiusMeters));
                setOnTimeValue('07:15');
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Koordinat Default</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Nama Sekolah Mitra
              </label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="Contoh: SMP Negeri 1 Jember"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">NPSN</label>
              <input
                type="text"
                value={npsn}
                onChange={(e) => setNpsn(e.target.value)}
                placeholder="Contoh: 20523845"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Alamat Lengkap Sekolah
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Jl. Pendidikan No. 10, Kec. ..."
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Kota / Kabupaten (Untuk Titimangsa Cetak)
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Contoh: Jember"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Telepon / Email Sekolah
              </label>
              <input
                type="text"
                value={phoneEmail}
                onChange={(e) => setPhoneEmail(e.target.value)}
                placeholder="Contoh: (0331) 485123 · info@sekolah.sch.id"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* GPS & Punctuality Config */}
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Titik Koordinat GPS & Batas Jam Masuk
              </h3>
              <button
                type="button"
                onClick={handleUseCurrentGps}
                disabled={locatingGps}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 text-blue-800 text-xs font-semibold hover:bg-blue-100 disabled:opacity-60"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{locatingGps ? 'Membaca GPS...' : 'Gunakan Lokasi Perangkat Saat Ini'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Latitude</label>
                <input
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Longitude</label>
                <input
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Radius Maksimal (meter)
                </label>
                <input
                  type="number"
                  min={10}
                  max={5000}
                  value={maxRadiusMeters}
                  onChange={(e) => setMaxRadiusMeters(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Batas Jam Masuk Tepat Waktu
                </label>
                <input
                  type="time"
                  value={onTimeValue}
                  onChange={(e) => setOnTimeValue(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <p className="text-[11px] text-slate-500">
                  Masuk 05:00–batas (&gt; TL) · Pulang 14:00–17:00 (&lt; PSW)
                </p>
              </div>
            </div>
          </div>

          {profileMsg && (
            <div
              className={`p-3.5 rounded-xl border text-sm font-medium flex items-center gap-2 ${
                profileMsg.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {profileMsg.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{profileMsg.text}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="min-h-[46px] inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-sm font-semibold hover:from-blue-700 hover:to-sky-700 disabled:bg-slate-300 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{savingProfile ? 'Menyimpan...' : 'Simpan Profil Sekolah'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION: KOP SURAT RESMI & LOGO */}
      {section === 'kop' && (
        <LetterheadEditorSection
          letterheadConfig={letterheadConfig}
          schoolProfile={schoolProfile}
        />
      )}

      {/* SECTION 2: DATA KEPALA SEKOLAH */}
      {section === 'kepsek' && (
        <form
          onSubmit={handleSaveSchoolAndPrincipal}
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6 max-w-3xl"
        >
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <ShieldCheck className="w-5 h-5 text-blue-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Data Kepala Sekolah</h2>
              <p className="text-xs text-slate-500">
                Digunakan secara otomatis pada blok tanda tangan Kepala Sekolah saat mencetak laporan jurnal harian.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Nama Lengkap & Gelar Kepala Sekolah
              </label>
              <input
                type="text"
                value={principalName}
                onChange={(e) => setPrincipalName(e.target.value)}
                placeholder="Contoh: Drs. Ahmad Subarjo, M.Pd."
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                NIP Kepala Sekolah
              </label>
              <input
                type="text"
                value={principalNip}
                onChange={(e) => setPrincipalNip(e.target.value)}
                placeholder="Contoh: 19700512 199802 1 002"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Label Jabatan pada Tanda Tangan
              </label>
              <input
                type="text"
                value={principalTitle}
                onChange={(e) => setPrincipalTitle(e.target.value)}
                placeholder="Contoh: Kepala Sekolah"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Preview TTD Kepala Sekolah */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-1">
            <p className="font-semibold text-slate-700 mb-2">Pratinjau Blok Tanda Tangan:</p>
            <p className="text-slate-600">Mengetahui,</p>
            <p className="font-semibold text-slate-900">{principalTitle || 'Kepala Sekolah'}</p>
            <p className="pt-8 font-bold text-slate-900 underline underline-offset-4">
              {principalName.trim() || '............................................'}
            </p>
            <p className="font-mono text-[11px] text-slate-700">
              NIP. {principalNip.trim() || '......................................'}
            </p>
          </div>

          {profileMsg && (
            <div
              className={`p-3.5 rounded-xl border text-sm font-medium flex items-center gap-2 ${
                profileMsg.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {profileMsg.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{profileMsg.text}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="min-h-[46px] inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-sm font-semibold hover:from-blue-700 hover:to-sky-700 disabled:bg-slate-300 transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{savingProfile ? 'Menyimpan...' : 'Simpan Data Kepala Sekolah'}</span>
            </button>
          </div>
        </form>
      )}

      {/* SECTION 3: DATA GURU PAMONG & KOORDINATOR */}
      {section === 'pamong' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSubmitSupervisor}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-blue-700" />
                  <h2 className="text-base font-bold text-slate-900">
                    {editingSupervisorId ? 'Edit Data Guru Pamong' : 'Tambah Guru Pamong'}
                  </h2>
                </div>
                {editingSupervisorId && (
                  <button
                    type="button"
                    onClick={resetSupervisorForm}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Batal</span>
                  </button>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Lengkap & Gelar
                  </label>
                  <input
                    type="text"
                    value={supName}
                    onChange={(e) => setSupName(e.target.value)}
                    placeholder="Contoh: Hj. Siti Aminah, S.Pd."
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">NIP</label>
                  <input
                    type="text"
                    value={supNip}
                    onChange={(e) => setSupNip(e.target.value)}
                    placeholder="Contoh: 19780101 200501 2 003"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Peran</label>
                  <select
                    value={supRole}
                    onChange={(e) => setSupRole(e.target.value as SupervisorRole)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {SUPERVISOR_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mata Pelajaran / Bidang
                  </label>
                  <input
                    type="text"
                    value={supSubject}
                    onChange={(e) => setSupSubject(e.target.value)}
                    placeholder="Contoh: Matematika"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email (Opsional)
                  </label>
                  <input
                    type="email"
                    value={supEmail}
                    onChange={(e) => setSupEmail(e.target.value)}
                    placeholder="guru@sekolah.sch.id"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {supervisorMsg && (
                <div
                  className={`p-3 rounded-xl border text-xs font-medium ${
                    supervisorMsg.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {supervisorMsg.text}
                </div>
              )}

              <button
                type="submit"
                disabled={savingSupervisor}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-sm font-semibold hover:from-blue-700 hover:to-sky-700 disabled:bg-slate-300 transition-colors"
              >
                {editingSupervisorId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                <span>
                  {savingSupervisor
                    ? 'Menyimpan...'
                    : editingSupervisorId
                      ? 'Simpan Perubahan'
                      : 'Tambah Guru Pamong'}
                </span>
              </button>
            </form>

            {/* Daftar Guru Pamong */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-700" />
                  <h2 className="text-base font-bold text-slate-900">
                    Daftar Guru Pamong & Koordinator
                  </h2>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {supervisors.length} terdaftar
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {supervisors.length === 0 ? (
                  <div className="p-6 text-center text-sm text-slate-500">
                    Belum ada data Guru Pamong. Tambahkan melalui formulir di samping agar muncul sebagai pilihan pada data mahasiswa & cetak TTD.
                  </div>
                ) : (
                  supervisors.map((sup) => (
                    <div key={sup.id} className="p-4 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-bold text-slate-900">{sup.fullName}</p>
                        <p className="text-xs text-slate-600">
                          {sup.role}
                          {sup.subject ? ` · ${sup.subject}` : ''}
                        </p>
                        <p className="text-xs font-mono text-slate-500">
                          {sup.nip ? `NIP ${sup.nip}` : 'NIP belum diisi'}
                          {sup.email ? ` · ${sup.email}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditSupervisor(sup)}
                          className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        {confirmDeleteSupId === sup.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteSupervisor(sup.id)}
                              className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSupId(null)}
                              className="min-h-[38px] px-2 py-1.5 rounded-lg text-xs text-slate-600 hover:bg-slate-100"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSupId(sup.id)}
                            aria-label={`Hapus ${sup.fullName}`}
                            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Otorisasi Email Akun Google Admin / Guru Pamong */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Otorisasi Akun Google Admin & Guru Pamong (Perangkat Berbeda)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftarkan nama dan email Google (Gmail / belajar.id) agar dapat mengakses Master Data dan memvalidasi jurnal dari HP/laptop masing-masing.
              </p>
            </div>
            <form
              onSubmit={handleAddAuthorizedTeacher}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <input
                type="email"
                value={teacherEmail}
                onChange={(e) => setTeacherEmail(e.target.value)}
                placeholder="email.pamong@gmail.com"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                placeholder="Nama Guru Pamong / Admin"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                disabled={savingTeacher}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60"
              >
                {savingTeacher ? 'Menyimpan...' : 'Daftarkan Akun Login'}
              </button>
            </form>
            {teacherMsg && (
              <p
                className={`text-xs font-medium ${
                  teacherMsg.type === 'ok' ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {teacherMsg.text}
              </p>
            )}
            {teachers.length > 0 && (
              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {teachers.map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-semibold text-slate-900">{t.name}</span>
                      <span className="mx-2 text-slate-400">·</span>
                      <span className="font-mono text-slate-600">{t.email}</span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await removeAuthorizedTeacher(t.email);
                        setTeachers((prev) => prev.filter((item) => item.email !== t.email));
                      }}
                      className="text-red-700 hover:underline font-medium"
                    >
                      Cabut
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 4: DATA MAHASISWA */}
      {section === 'mahasiswa' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSubmitStudent}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-blue-700" />
                <h2 className="text-base font-bold text-slate-900">
                  {editingStudentId ? 'Edit Data Mahasiswa' : 'Tambah Mahasiswa'}
                </h2>
              </div>
              {editingStudentId ? (
                <button
                  type="button"
                  onClick={resetStudentForm}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Batal Edit</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSeedDemo}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Muat Data Contoh
                </button>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">NIM</label>
                <input
                  type="text"
                  value={stuNim}
                  onChange={(e) => setStuNim(e.target.value)}
                  placeholder="Contoh: 220101200"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  value={stuName}
                  onChange={(e) => setStuName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Prodi / Kampus
                </label>
                <input
                  type="text"
                  value={stuProdi}
                  onChange={(e) => setStuProdi(e.target.value)}
                  placeholder="Contoh: Pend. Matematika · Universitas Jember"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Guru Pamong Pembimbing (Terhubung NIP Master Data)
                  </label>
                  <button
                    type="button"
                    onClick={() => setSection('pamong')}
                    className="text-[11px] font-semibold text-blue-700 hover:underline"
                  >
                    Kelola Guru Pamong
                  </button>
                </div>
                {supervisors.length > 0 && (
                  <select
                    value={stuSupervisorId}
                    onChange={(e) => {
                      const chosen = supervisors.find((sup) => sup.id === e.target.value);
                      if (chosen) {
                        setStuSupervisorId(chosen.id);
                        setStuSupervisor(chosen.fullName);
                      } else {
                        setStuSupervisorId('');
                      }
                    }}
                    className="w-full min-h-[42px] px-3 py-2 mb-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">-- Pilih Guru Pamong dari Master Data --</option>
                    {supervisors.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.fullName} · {sup.role} {sup.nip ? `(NIP ${sup.nip})` : ''}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="text"
                  value={stuSupervisor}
                  onChange={(e) => {
                    setStuSupervisor(e.target.value);
                    setStuSupervisorId('');
                  }}
                  placeholder="Atau ketik nama Guru Pamong jika belum terdaftar"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Google Mahasiswa (Untuk Login di Perangkat Berbeda)
                </label>
                <input
                  type="email"
                  value={stuLoginEmail}
                  onChange={(e) => setStuLoginEmail(e.target.value)}
                  placeholder="Contoh: mahasiswa@gmail.com (opsional)"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {editingStudentId
                    ? 'PIN Baru 4 Digit (Kosongkan jika tidak diubah)'
                    : 'PIN Akses Mahasiswa (4 Digit)'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={stuPin}
                  onChange={(e) => setStuPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder={editingStudentId ? 'Opsional (4 digit)' : '4 digit angka, misal: 5678'}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {studentMsg && (
              <div
                className={`p-3 rounded-xl border text-xs font-medium ${
                  studentMsg.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {studentMsg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={savingStudent}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-sm font-semibold hover:from-blue-700 hover:to-sky-700 disabled:bg-slate-300 transition-colors"
            >
              {editingStudentId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>
                {savingStudent
                  ? 'Menyimpan...'
                  : editingStudentId
                    ? 'Simpan Perubahan Mahasiswa'
                    : 'Tambahkan Mahasiswa'}
              </span>
            </button>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              PIN bawaan data contoh: Siti Rahmawati (1234), Ahmad Fauzan (2345), Dewi Lestari (3456), Rizky Pratama (4567).
            </p>
          </form>

          {/* Daftar Master Mahasiswa */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-700" />
                  <h2 className="text-base font-bold text-slate-900">
                    Daftar Master Mahasiswa ({filteredStudents.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSection('mapping')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline w-fit"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Buka Tampilan Pemetaan Pamong</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Cari nama / NIM / pamong..."
                    className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <select
                  value={studentSupervisorFilter}
                  onChange={(e) => setStudentSupervisorFilter(e.target.value)}
                  aria-label="Filter berdasarkan Guru Pamong"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">Semua Guru Pamong</option>
                  {supervisors.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      Pamong: {sup.fullName}
                    </option>
                  ))}
                  <option value="__unlinked__">Belum Terhubung ke Master Pamong</option>
                </select>
              </div>
            </div>

            <div className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  {students.length === 0
                    ? 'Daftar mahasiswa masih kosong.'
                    : 'Tidak ada mahasiswa yang cocok dengan filter pencarian.'}
                </div>
              ) : (
                filteredStudents.map((s) => {
                  const matchedSup = findSupervisorForStudent(s, supervisors);
                  const isAssigning = assigningStudentId === s.id;
                  return (
                  <div key={s.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">{s.fullName}</p>
                        <p className="text-xs text-slate-500">
                          NIM <span className="font-mono">{s.nim}</span> · {s.prodiCampus}
                        </p>
                        {s.loginEmail && (
                          <p className="text-[11px] text-cyan-800 font-mono mt-0.5 truncate">
                            Email Login: {s.loginEmail}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditStudent(s)}
                          className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetPinStuId(resetPinStuId === s.id ? null : s.id);
                            setResetPinValue('');
                          }}
                          className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>PIN</span>
                        </button>
                        {confirmDeleteStuId === s.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteStudent(s.id)}
                              className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteStuId(null)}
                              className="min-h-[38px] px-2 py-1.5 rounded-lg text-xs text-slate-600 hover:bg-slate-100"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteStuId(s.id)}
                            aria-label={`Hapus ${s.fullName}`}
                            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Guru Pamong Assignment Picker */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                      <span className="text-[11px] font-semibold text-slate-600 shrink-0">
                        Guru Pamong:
                      </span>
                      {supervisors.length > 0 ? (
                        <select
                          value={matchedSup?.id || ''}
                          disabled={isAssigning}
                          onChange={(e) => handleQuickAssignSupervisor(s, e.target.value)}
                          aria-label={`Pilih Guru Pamong untuk ${s.fullName}`}
                          className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
                        >
                          {!matchedSup && (
                            <option value="">
                              {s.supervisorName
                                ? `${s.supervisorName} (Belum terhubung NIP — pilih di sini)`
                                : '-- Pilih Guru Pamong --'}
                            </option>
                          )}
                          {supervisors.map((sup) => (
                            <option key={sup.id} value={sup.id}>
                              {sup.fullName}
                              {sup.subject ? ` · ${sup.subject}` : ''}
                              {sup.nip ? ` (NIP ${sup.nip})` : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-slate-600">
                          {s.supervisorName || 'Belum diatur'}
                        </span>
                      )}
                      {isAssigning && (
                        <span className="text-[11px] text-blue-700 font-medium shrink-0">
                          Menyimpan...
                        </span>
                      )}
                    </div>

                    {resetPinStuId === s.id && (
                      <div className="flex items-center gap-2 pt-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          value={resetPinValue}
                          onChange={(e) =>
                            setResetPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))
                          }
                          placeholder="PIN baru 4 digit"
                          className="w-36 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono tracking-widest"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveNewPin(s.id)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-sky-600 text-white text-xs font-semibold hover:from-blue-700 hover:to-sky-700"
                        >
                          Simpan PIN
                        </button>
                      </div>
                    )}
                  </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: PEMETAAN MAHASISWA <-> GURU PAMONG */}
      {section === 'mapping' && (
        <div className="space-y-8">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-start gap-2.5">
                <Link2 className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Pemetaan Mahasiswa & Guru Pamong Pembimbing
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tetapkan Guru Pamong untuk masing-masing mahasiswa. Perubahan langsung tersinkronisasi ke absensi, jurnal, cetak laporan, dan rekap nilai.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSection('pamong')}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  + Kelola Guru Pamong
                </button>
                <button
                  type="button"
                  onClick={() => setSection('mahasiswa')}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  + Kelola Mahasiswa
                </button>
              </div>
            </div>

            {mappingMsg && (
              <div
                className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-2 ${
                  mappingMsg.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {mappingMsg.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{mappingMsg.text}</span>
              </div>
            )}

            {supervisors.length === 0 ? (
              <div className="p-6 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm space-y-2">
                <p className="font-semibold">Belum ada data Guru Pamong di Master Data</p>
                <p className="text-xs leading-relaxed">
                  Silakan tambahkan daftar Guru Pamong terlebih dahulu pada tab Guru Pamong agar dapat dipasangkan dengan masing-masing mahasiswa.
                </p>
              </div>
            ) : students.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
                Belum ada mahasiswa terdaftar. Tambahkan mahasiswa pada tab Data Mahasiswa.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4 w-12 text-center">No</th>
                      <th className="py-3 px-4">Mahasiswa</th>
                      <th className="py-3 px-4">Prodi / Kampus</th>
                      <th className="py-3 px-4">Guru Pamong Pembimbing</th>
                      <th className="py-3 px-4">NIP Guru Pamong</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {students.map((s, idx) => {
                      const matchedSup = findSupervisorForStudent(s, supervisors);
                      const isAssigning = assigningStudentId === s.id;
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 text-center font-mono tabular-nums text-xs text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900">{s.fullName}</p>
                            <p className="text-xs font-mono text-slate-500">{s.nim}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">{s.prodiCampus}</td>
                          <td className="py-3 px-4">
                            <select
                              value={matchedSup?.id || ''}
                              disabled={isAssigning}
                              onChange={(e) => handleQuickAssignSupervisor(s, e.target.value)}
                              aria-label={`Guru Pamong untuk ${s.fullName}`}
                              className="w-full min-w-[230px] min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
                            >
                              {!matchedSup && (
                                <option value="">
                                  {s.supervisorName
                                    ? `${s.supervisorName} (Pilih Pamong Master)`
                                    : '-- Pilih Guru Pamong --'}
                                </option>
                              )}
                              {supervisors.map((sup) => (
                                <option key={sup.id} value={sup.id}>
                                  {sup.fullName}
                                  {sup.subject ? ` — ${sup.subject}` : ''}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {isAssigning
                              ? 'Menyimpan...'
                              : matchedSup?.nip || (
                                  <span className="text-amber-700 font-sans font-medium">
                                    Belum terhubung NIP
                                  </span>
                                )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Ringkasan Kelompok Bimbingan per Guru Pamong */}
          {supervisors.length > 0 && (
            <section className="space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Daftar Mahasiswa Bimbingan per Guru Pamong
                </h3>
                <p className="text-xs text-slate-500">
                  Pantau sebaran mahasiswa bimbingan pada setiap Guru Pamong dan tambahkan mahasiswa langsung ke kelompok pembimbing.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {supervisors.map((sup) => {
                  const mentorees = students.filter(
                    (st) => findSupervisorForStudent(st, supervisors)?.id === sup.id
                  );
                  const otherStudents = students.filter(
                    (st) => findSupervisorForStudent(st, supervisors)?.id !== sup.id
                  );

                  return (
                    <div
                      key={sup.id}
                      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {sup.fullName}
                            </p>
                            <p className="text-xs text-slate-600">
                              {sup.role}
                              {sup.subject ? ` · ${sup.subject}` : ''}
                            </p>
                            <p className="text-xs font-mono text-slate-500 mt-0.5">
                              {sup.nip ? `NIP ${sup.nip}` : 'NIP belum diisi'}
                            </p>
                          </div>
                          <span className="text-xs font-mono font-bold tabular-nums text-blue-800 shrink-0">
                            {mentorees.length} mhs
                          </span>
                        </div>

                        {mentorees.length === 0 ? (
                          <p className="text-xs text-slate-400 italic py-2">
                            Belum ada mahasiswa yang dipetakan ke Guru Pamong ini.
                          </p>
                        ) : (
                          <ul className="divide-y divide-slate-100">
                            {mentorees.map((m) => (
                              <li
                                key={m.id}
                                className="py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-slate-900 truncate">
                                    {m.fullName}
                                  </p>
                                  <p className="font-mono text-slate-500">{m.nim}</p>
                                </div>
                                <span className="text-[11px] text-slate-500 truncate max-w-[160px]">
                                  {m.prodiCampus}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {otherStudents.length > 0 && (
                        <div className="pt-3 border-t border-slate-100">
                          <select
                            value=""
                            disabled={Boolean(assigningStudentId)}
                            onChange={(e) => {
                              const st = students.find((item) => item.id === e.target.value);
                              if (st) handleQuickAssignSupervisor(st, sup.id);
                            }}
                            aria-label={`Tambahkan mahasiswa ke ${sup.fullName}`}
                            className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                          >
                            <option value="">+ Tetapkan mahasiswa ke {sup.fullName}...</option>
                            {otherStudents.map((st) => (
                              <option key={st.id} value={st.id}>
                                {st.fullName} ({st.nim}) — saat ini: {st.supervisorName || '-'}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* SECTION 6: AKSES LOGIN PERANGKAT (EMAIL & NAMA) */}
      {section === 'akses' && (
        <div className="space-y-6">
          {/* Panel 1: Admin & Guru Pamong */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-2.5 border-b border-slate-100 pb-4">
              <Mail className="w-5 h-5 text-cyan-700 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Data Email & Nama Login Guru Pamong / Admin (Lintas Perangkat)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tambahkan nama dan email Google untuk setiap perangkat Guru Pamong/Admin agar bisa login langsung ke Panel Pamong & Master Data.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleAddAuthorizedTeacher}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3"
            >
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lengkap Pengguna
                </label>
                <input
                  type="text"
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  placeholder="Contoh: Ibu Siti Aminah, S.Pd."
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-600"
                />
              </div>
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Google (Gmail / belajar.id)
                </label>
                <input
                  type="email"
                  value={teacherEmail}
                  onChange={(e) => setTeacherEmail(e.target.value)}
                  placeholder="contoh: guru.pamong@gmail.com"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-cyan-600"
                />
              </div>
              <div className="sm:col-span-2 flex items-end">
                <button
                  type="submit"
                  disabled={savingTeacher}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-700 text-white text-xs sm:text-sm font-semibold hover:bg-cyan-800 disabled:opacity-60 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>{savingTeacher ? 'Menyimpan...' : 'Tambah'}</span>
                </button>
              </div>
            </form>

            {teacherMsg && (
              <div
                className={`p-3 rounded-xl border text-xs font-medium ${
                  teacherMsg.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {teacherMsg.text}
              </div>
            )}

            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
              <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                <div>
                  <p className="text-xs font-bold text-slate-900">Admin Utama Sistem</p>
                  <p className="text-xs font-mono text-slate-600">
                    {PORTAL_CONFIG.primaryAdminEmail}
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-cyan-800">Aktif Permanen</span>
              </div>
              {teachers.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">
                  Belum ada akun Guru Pamong/Admin tambahan yang didaftarkan.
                </p>
              ) : (
                teachers.map((t) => (
                  <div
                    key={t.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{t.name}</p>
                      <p className="font-mono text-slate-600 truncate">{t.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await removeAuthorizedTeacher(t.email);
                        setTeachers((prev) => prev.filter((item) => item.email !== t.email));
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 font-semibold hover:bg-red-100 shrink-0"
                    >
                      Hapus Akses
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Panel 2: Email Login Mahasiswa per Perangkat */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-2.5 border-b border-slate-100 pb-4">
              <Users className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Email & Nama Login Mahasiswa (Per HP / Perangkat Berbeda)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Isikan email Google milik masing-masing mahasiswa. Ketika mahasiswa login dari HP/perangkat berbeda memakai email tersebut, portal otomatis mengenali akunnya.
                </p>
              </div>
            </div>

            {stuAccessMsg && (
              <div
                className={`p-3 rounded-xl border text-xs font-medium ${
                  stuAccessMsg.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {stuAccessMsg.text}
              </div>
            )}

            {students.length === 0 ? (
              <p className="p-4 text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl text-center">
                Belum ada data mahasiswa di Master Data.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {students.map((s) => {
                  const val = studentEmailDrafts[s.id] ?? s.loginEmail ?? '';
                  const isSaving = savingStuEmailId === s.id;
                  return (
                    <div
                      key={s.id}
                      className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 sm:w-64 shrink-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{s.fullName}</p>
                        <p className="text-xs font-mono text-slate-500">NIM {s.nim}</p>
                      </div>
                      <div className="flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="email"
                          value={val}
                          onChange={(e) =>
                            setStudentEmailDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))
                          }
                          placeholder="email.mahasiswa@gmail.com"
                          aria-label={`Email login untuk ${s.fullName}`}
                          className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSaveStudentLoginEmail(s)}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-xs font-semibold hover:from-blue-700 hover:to-sky-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isSaving ? 'Menyimpan...' : 'Simpan Email'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SECTION 7: BACKUP & RESTORE DATA */}
      {section === 'backup' && (
        <div className="space-y-6">
          {backupNotice && (
            <div
              className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-start gap-2.5 ${
                backupNotice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {backupNotice.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{backupNotice.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Backup Card */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Backup Seluruh Data Aplikasi
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Unduh cadangan lengkap seluruh data portal ke dalam 1 file JSON aman di komputer/HP Anda.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700 space-y-1.5">
                <p className="font-semibold text-slate-900">Isi Paket Backup:</p>
                <p className="font-mono tabular-nums">
                  • Profil Sekolah, GPS & Kepala Sekolah ({schoolProfile.schoolName})
                </p>
                <p className="font-mono tabular-nums">
                  • Guru Pamong ({supervisors.length} data) & Mahasiswa ({students.length} data)
                </p>
                <p className="font-mono tabular-nums">
                  • Akun Login Guru/Admin ({teachers.length} akun) & Bobot Penilaian
                </p>
                <p>• Seluruh Jurnal Kegiatan Harian & Log Absensi Wajah/GPS</p>
              </div>

              <button
                type="button"
                disabled={exportingBackup}
                onClick={handleExportBackup}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-sm font-semibold hover:from-blue-700 hover:to-sky-700 disabled:bg-slate-300 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{exportingBackup ? 'Mengunduh Backup...' : 'Download File Backup (.json)'}</span>
              </button>
            </section>

            {/* Restore Card */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
                <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Restore Data dari File Backup
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pilih file <span className="font-mono">.json</span> hasil backup untuk memulihkan data ke database portal.
                  </p>
                </div>
              </div>

              <label className="block cursor-pointer border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-5 text-center bg-slate-50/70 hover:bg-blue-50/30 transition-colors">
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleSelectBackupFile}
                  className="hidden"
                />
                <FileJson className="w-7 h-7 text-slate-600 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-900">
                  {restoreFileName || 'Pilih File Backup (.json)'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ketuk di sini untuk memilih file cadangan dari penyimpanan perangkat
                </p>
              </label>

              {parsedBackup && (
                <div className="space-y-4 pt-1">
                  <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 text-xs space-y-1.5">
                    <p className="font-bold text-slate-900">Pratinjau Isi Backup:</p>
                    <p className="text-slate-700">
                      Dibuat: <span className="font-mono">{parsedBackup.exportedAt.slice(0, 19).replace('T', ' ')}</span> · Oleh: <span className="font-mono">{parsedBackup.exportedBy}</span>
                    </p>
                    <p className="font-mono tabular-nums text-slate-800">
                      {parsedBackup.counts.supervisors} Pamong · {parsedBackup.counts.students} Mahasiswa · {parsedBackup.counts.authorizedTeachers} Akun Guru · {parsedBackup.counts.journals} Jurnal · {parsedBackup.counts.attendances} Absensi
                    </p>
                  </div>

                  <div className="space-y-2 text-xs">
                    <p className="font-semibold text-slate-700">Pilih Data yang Dipulihkan:</p>
                    <label className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 bg-white">
                      <input
                        type="checkbox"
                        checked={restoreOptions.includeMaster}
                        onChange={(e) =>
                          setRestoreOptions((prev) => ({
                            ...prev,
                            includeMaster: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-blue-700"
                      />
                      <span>Master Data (Sekolah, Bobot Nilai, Guru Pamong, Mahasiswa)</span>
                    </label>
                    <label className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 bg-white">
                      <input
                        type="checkbox"
                        checked={restoreOptions.includeAccess}
                        onChange={(e) =>
                          setRestoreOptions((prev) => ({
                            ...prev,
                            includeAccess: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-blue-700"
                      />
                      <span>Daftar Akun Login Google Admin/Pamong</span>
                    </label>
                    <label className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 bg-white">
                      <input
                        type="checkbox"
                        checked={restoreOptions.includeJournals}
                        onChange={(e) =>
                          setRestoreOptions((prev) => ({
                            ...prev,
                            includeJournals: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-blue-700"
                      />
                      <span>Jurnal Kegiatan Harian</span>
                    </label>
                    <label className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 bg-white">
                      <input
                        type="checkbox"
                        checked={restoreOptions.includeAttendances}
                        onChange={(e) =>
                          setRestoreOptions((prev) => ({
                            ...prev,
                            includeAttendances: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-blue-700"
                      />
                      <span>Log Absensi Wajah & GPS (Hanya data baru)</span>
                    </label>
                  </div>

                  {!confirmingRestore ? (
                    <button
                      type="button"
                      disabled={
                        restoring ||
                        (!restoreOptions.includeMaster &&
                          !restoreOptions.includeAccess &&
                          !restoreOptions.includeJournals &&
                          !restoreOptions.includeAttendances)
                      }
                      onClick={() => setConfirmingRestore(true)}
                      className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rose-700 text-white text-sm font-semibold hover:bg-rose-800 disabled:bg-slate-300"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Pulihkan Data Sekarang</span>
                    </button>
                  ) : (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3">
                      <div className="flex items-start gap-2.5 text-amber-950 text-xs">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <p className="leading-relaxed">
                          Data dengan ID yang sama pada Master Data & Jurnal akan diperbarui sesuai file backup. Lanjutkan proses restore?
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={restoring}
                          onClick={() => setConfirmingRestore(false)}
                          className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={restoring}
                          onClick={handleRunRestore}
                          className="min-h-[42px] px-3 py-2 rounded-xl bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 disabled:opacity-60"
                        >
                          {restoring ? 'Memulihkan...' : 'Ya, Mulai Restore'}
                        </button>
                      </div>
                      {restoreProgress && (
                        <p className="text-[11px] font-medium text-amber-900">{restoreProgress}</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {restoreReport && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                  <p className="font-bold">Ringkasan Hasil Restore:</p>
                  <p className="font-mono tabular-nums">
                    • Master Data dipulihkan: {restoreReport.createdOrUpdatedMaster} item
                  </p>
                  <p className="font-mono tabular-nums">
                    • Akun Login Guru ditambahkan: {restoreReport.createdOrUpdatedAccess} (dilewati ada: {restoreReport.skippedExistingAccess})
                  </p>
                  <p className="font-mono tabular-nums">
                    • Jurnal dipulihkan: {restoreReport.createdOrUpdatedJournals} entri
                  </p>
                  <p className="font-mono tabular-nums">
                    • Log Absensi ditambahkan: {restoreReport.createdAttendances} (dilewati ada: {restoreReport.skippedExistingAttendances})
                  </p>
                  {restoreReport.warnings.length > 0 && (
                    <div className="pt-1.5 border-t border-emerald-200/80 text-amber-900 space-y-0.5">
                      <p className="font-semibold">Catatan ({restoreReport.warnings.length}):</p>
                      {restoreReport.warnings.slice(0, 5).map((w, i) => (
                        <p key={i}>- {w}</p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
