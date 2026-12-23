import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Database,
  Download,
  Edit3,
  FileDown,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import {
  AbsensiDuotoneIcon,
  GradeChartDuotoneIcon,
  JurnalDuotoneIcon,
} from './ModernMenuIcons';
import { AttendancePrintPreviewModal } from './AttendancePrintPreviewModal';
import { GradePrintPreviewModal } from './GradePrintPreviewModal';
import { JournalPrintPreviewModal } from './JournalPrintPreviewModal';
import { JOURNAL_CATEGORIES, PORTAL_CONFIG, type JournalCategory } from '../config/portalConfig';
import { exportAttendanceRecapPdf } from '../lib/attendanceExport';
import { exportAttendanceLogCsv, exportGradeSummaryCsv } from '../lib/csvExport';
import { exportGradeSummaryPdf, exportGradeSummaryXls } from '../lib/gradeExport';
import {
  computeAttendanceSummaries,
  computeGradeSummaries,
  deleteAttendanceByAdmin,
  deleteStudentJournal,
  findSupervisorForStudent,
  reviewJournalRecord,
  saveGradingConfig,
  updateAttendanceByAdmin,
  updateJournalByAdmin,
  updateStudentAspectScore,
} from '../lib/portalService';
import {
  DEFAULT_ASSESSMENT_ASPECTS,
  type AspectSourceType,
  type AssessmentAspect,
  type AttendanceRecord,
  type AttendanceType,
  type JournalRecord,
  type JournalStatus,
  type LetterheadConfigRecord,
  type PunctualityStatus,
  type SchoolProfileRecord,
  type StudentRecord,
  type SupervisorRecord,
} from '../types/portal';

interface SupervisorTabProps {
  isAdmin: boolean;
  userEmail: string | null;
  students: StudentRecord[];
  attendances: AttendanceRecord[];
  journals: JournalRecord[];
  gradingAspects: AssessmentAspect[];
  schoolProfile: SchoolProfileRecord;
  letterheadConfig?: LetterheadConfigRecord;
  supervisors: SupervisorRecord[];
  onNavigateToMaster: () => void;
}

const SESSION_UNLOCK_KEY = 'ppl_kkn_pamong_unlocked';

export const SupervisorTab: React.FC<SupervisorTabProps> = ({
  isAdmin,
  userEmail,
  students,
  attendances,
  journals,
  gradingAspects,
  schoolProfile,
  letterheadConfig,
  supervisors,
  onNavigateToMaster,
}) => {
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(SESSION_UNLOCK_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [subTab, setSubTab] = useState<'validasi' | 'absensi' | 'rekap'>('validasi');
  const [statusFilter, setStatusFilter] = useState<'Semua' | JournalStatus>('Semua');
  const [studentFilter, setStudentFilter] = useState<string>('');
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; title: string } | null>(null);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [gradePrintOpen, setGradePrintOpen] = useState(false);

  // Attendance Recap & Admin Attendance CRUD state
  const [absenStudentFilter, setAbsenStudentFilter] = useState<string>('');
  const [absenDateFrom, setAbsenDateFrom] = useState<string>('');
  const [absenDateTo, setAbsenDateTo] = useState<string>('');
  const [absenTypeFilter, setAbsenTypeFilter] = useState<'Semua' | AttendanceType>('Semua');
  const [attendancePrintOpen, setAttendancePrintOpen] = useState(false);
  const [attendanceNotice, setAttendanceNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [editingAttendanceTarget, setEditingAttendanceTarget] = useState<AttendanceRecord | null>(
    null
  );
  const [editAbsenStudentId, setEditAbsenStudentId] = useState<string>('');
  const [editAbsenDate, setEditAbsenDate] = useState<string>('');
  const [editAbsenTime, setEditAbsenTime] = useState<string>('');
  const [editAbsenType, setEditAbsenType] = useState<AttendanceType>('Absen Masuk');
  const [editAbsenStatus, setEditAbsenStatus] = useState<PunctualityStatus>('Tepat Waktu');
  const [editAbsenDistance, setEditAbsenDistance] = useState<string>('0');
  const [savingAttendanceEdit, setSavingAttendanceEdit] = useState(false);
  const [attendanceModalError, setAttendanceModalError] = useState<string | null>(null);

  const [deleteAttendanceTarget, setDeleteAttendanceTarget] = useState<AttendanceRecord | null>(
    null
  );
  const [deletingAttendance, setDeletingAttendance] = useState(false);

  // Per-journal draft state for review (status & feedback only; grading done once in Rekap)
  const [reviewDrafts, setReviewDrafts] = useState<
    Record<string, { status: 'Disetujui' | 'Revisi'; feedbackNote: string }>
  >({});
  const [savingJournalId, setSavingJournalId] = useState<string | null>(null);
  const [savedJournalNotice, setSavedJournalNotice] = useState<string | null>(null);

  // Admin Edit & Delete Journal state (including approved journals)
  const [editingJournalTarget, setEditingJournalTarget] = useState<JournalRecord | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editCategories, setEditCategories] = useState<JournalCategory[]>([JOURNAL_CATEGORIES[0]]);
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState<JournalStatus>('Disetujui');
  const [editFeedback, setEditFeedback] = useState('');
  const [savingAdminEdit, setSavingAdminEdit] = useState(false);

  const [deleteJournalTarget, setDeleteJournalTarget] = useState<JournalRecord | null>(null);
  const [deletingAdminJournal, setDeletingAdminJournal] = useState(false);

  // Student score message
  const [studentFormMsg, setStudentFormMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Dynamic aspect score drafts keyed by `${studentId}::${aspectId}`
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [savingScoreKey, setSavingScoreKey] = useState<string | null>(null);

  // Dynamic grading rubric config editor state
  const [showRubricEditor, setShowRubricEditor] = useState(false);
  const [aspectDrafts, setAspectDrafts] = useState<AssessmentAspect[]>(gradingAspects);
  const [newAspectName, setNewAspectName] = useState('');
  const [newAspectWeight, setNewAspectWeight] = useState('10');
  const [newAspectSource, setNewAspectSource] = useState<AspectSourceType>('manual');
  const [savingRubric, setSavingRubric] = useState(false);
  const [rubricMsg, setRubricMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setAspectDrafts(gradingAspects);
  }, [gradingAspects]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === PORTAL_CONFIG.defaultSupervisorPin) {
      setUnlocked(true);
      setPinError('');
      setPinInput('');
      try {
        window.sessionStorage.setItem(SESSION_UNLOCK_KEY, 'true');
      } catch {
        // ignore
      }
    } else {
      setPinError('PIN Guru Pamong tidak sesuai. Periksa kembali kode akses Anda.');
    }
  };

  const handleLock = () => {
    setUnlocked(false);
    try {
      window.sessionStorage.removeItem(SESSION_UNLOCK_KEY);
    } catch {
      // ignore
    }
  };

  const filteredJournals = useMemo(() => {
    return journals.filter((j) => {
      if (statusFilter !== 'Semua' && j.status !== statusFilter) return false;
      if (studentFilter && j.studentId !== studentFilter) return false;
      return true;
    });
  }, [journals, statusFilter, studentFilter]);

  const gradeSummaries = useMemo(
    () => computeGradeSummaries(students, attendances, journals, gradingAspects),
    [students, attendances, journals, gradingAspects]
  );

  const journalRecapTotals = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let revision = 0;
    let total = 0;
    for (const j of journals) {
      total += 1;
      const st = (j.status || '').trim();
      if (st === 'Disetujui') approved += 1;
      else if (st === 'Menunggu') pending += 1;
      else if (st === 'Revisi') revision += 1;
    }
    return { approved, pending, revision, total };
  }, [journals]);

  const handleInspectStudentJournals = (
    targetStudentId: string,
    status: 'Semua' | JournalStatus
  ) => {
    setStudentFilter(targetStudentId);
    setStatusFilter(status);
    setSubTab('validasi');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filteredAttendances = useMemo(() => {
    return attendances.filter((a) => {
      if (absenStudentFilter && a.studentId !== absenStudentFilter) return false;
      if (absenDateFrom && a.dateKey < absenDateFrom) return false;
      if (absenDateTo && a.dateKey > absenDateTo) return false;
      if (absenTypeFilter !== 'Semua' && a.type !== absenTypeFilter) return false;
      return true;
    });
  }, [attendances, absenStudentFilter, absenDateFrom, absenDateTo, absenTypeFilter]);

  const attendanceSummaries = useMemo(
    () =>
      computeAttendanceSummaries(
        students,
        attendances,
        absenDateFrom || undefined,
        absenDateTo || undefined,
        absenStudentFilter || undefined
      ),
    [students, attendances, absenDateFrom, absenDateTo, absenStudentFilter]
  );

  const attendancePeriodLabel = useMemo(() => {
    if (absenDateFrom && absenDateTo) return `${absenDateFrom} s.d. ${absenDateTo}`;
    if (absenDateFrom) return `Mulai ${absenDateFrom}`;
    if (absenDateTo) return `Sampai ${absenDateTo}`;
    return 'Semua Tanggal';
  }, [absenDateFrom, absenDateTo]);

  const attendanceStudentScopeLabel = useMemo(() => {
    if (!absenStudentFilter) return 'Semua Mahasiswa';
    const found = students.find((s) => s.id === absenStudentFilter);
    return found ? `${found.fullName} (${found.nim})` : 'Mahasiswa Terpilih';
  }, [absenStudentFilter, students]);

  const totalDraftWeight = useMemo(
    () =>
      Number(
        aspectDrafts.reduce((sum, item) => sum + (Number(item.weight) || 0), 0).toFixed(1)
      ),
    [aspectDrafts]
  );

  const getDraftForJournal = (j: JournalRecord) => {
    if (reviewDrafts[j.id]) return reviewDrafts[j.id];
    return {
      status: j.status === 'Revisi' ? ('Revisi' as const) : ('Disetujui' as const),
      feedbackNote: j.feedbackNote || '',
    };
  };

  const updateJournalDraft = (
    journalId: string,
    patch: Partial<{ status: 'Disetujui' | 'Revisi'; feedbackNote: string }>,
    base: JournalRecord
  ) => {
    const current = getDraftForJournal(base);
    setReviewDrafts((prev) => ({
      ...prev,
      [journalId]: { ...current, ...patch },
    }));
  };

  const handleSaveJournalReview = async (journal: JournalRecord) => {
    const draft = getDraftForJournal(journal);
    setSavingJournalId(journal.id);
    setSavedJournalNotice(null);
    try {
      await reviewJournalRecord(journal.id, {
        status: draft.status,
        feedbackNote: draft.feedbackNote,
      });
      setSavedJournalNotice(`Validasi jurnal ${journal.studentName} (${journal.activityDate}) berhasil disimpan.`);
    } catch (err) {
      setSavedJournalNotice(
        err instanceof Error ? err.message : 'Gagal menyimpan validasi jurnal.'
      );
    } finally {
      setSavingJournalId(null);
    }
  };

  const handleOpenAdminEdit = (j: JournalRecord) => {
    setEditingJournalTarget(j);
    setEditDate(j.activityDate);
    setEditCategories(
      j.categories && j.categories.length > 0 ? j.categories : [j.category]
    );
    setEditDescription(j.description);
    setEditStatus(j.status);
    setEditFeedback(j.feedbackNote || '');
    setSavedJournalNotice(null);
  };

  const toggleEditCategory = (cat: JournalCategory) => {
    setEditCategories((prev) => {
      if (prev.includes(cat)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== cat);
      }
      return [...prev, cat];
    });
  };

  const handleSaveAdminEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJournalTarget) return;
    if (!editDate || editCategories.length === 0 || editDescription.trim().length < 5) {
      setSavedJournalNotice('Tanggal wajib diisi, minimal 1 kategori, dan uraian minimal 5 karakter.');
      return;
    }
    setSavingAdminEdit(true);
    setSavedJournalNotice(null);
    try {
      await updateJournalByAdmin(editingJournalTarget.id, {
        activityDate: editDate,
        category: editCategories[0],
        categories: editCategories,
        description: editDescription,
        status: editStatus,
        feedbackNote: editFeedback,
      });
      setSavedJournalNotice(
        `Perubahan jurnal ${editingJournalTarget.studentName} (${editDate}) berhasil disimpan.`
      );
      setEditingJournalTarget(null);
    } catch (err) {
      setSavedJournalNotice(
        err instanceof Error ? err.message : 'Gagal memperbarui jurnal.'
      );
    } finally {
      setSavingAdminEdit(false);
    }
  };

  const handleConfirmAdminDelete = async () => {
    if (!deleteJournalTarget) return;
    setDeletingAdminJournal(true);
    setSavedJournalNotice(null);
    try {
      await deleteStudentJournal(deleteJournalTarget.id);
      setSavedJournalNotice(
        `Jurnal ${deleteJournalTarget.studentName} (${deleteJournalTarget.activityDate}) berhasil dihapus.`
      );
      setDeleteJournalTarget(null);
    } catch (err) {
      setSavedJournalNotice(err instanceof Error ? err.message : 'Gagal menghapus jurnal.');
      setDeleteJournalTarget(null);
    } finally {
      setDeletingAdminJournal(false);
    }
  };

  const handleOpenEditAttendance = (record: AttendanceRecord) => {
    setEditingAttendanceTarget(record);
    setEditAbsenStudentId(record.studentId);
    setEditAbsenDate(record.dateKey);
    setEditAbsenTime(record.timeLabel);
    setEditAbsenType(record.type);
    setEditAbsenStatus(record.punctualityStatus);
    setEditAbsenDistance(String(record.distanceMeters));
    setAttendanceModalError(null);
    setAttendanceNotice(null);
  };

  const handleSaveAttendanceEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAttendanceTarget) return;
    const targetStudent = students.find((s) => s.id === editAbsenStudentId);
    if (!targetStudent) {
      setAttendanceModalError('Pilih mahasiswa yang valid dari daftar Master Data.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editAbsenDate.trim())) {
      setAttendanceModalError('Tanggal wajib berformat YYYY-MM-DD.');
      return;
    }
    const cleanTime = editAbsenTime.trim();
    if (cleanTime.length < 5 || cleanTime.length > 16) {
      setAttendanceModalError('Jam absen harus antara 5 sampai 16 karakter (mis. 06:55:00).');
      return;
    }
    const dist = Number(editAbsenDistance);
    if (Number.isNaN(dist) || dist < 0 || dist > 5000) {
      setAttendanceModalError('Jarak GPS harus berupa angka antara 0 sampai 5000 meter.');
      return;
    }

    setSavingAttendanceEdit(true);
    setAttendanceModalError(null);
    try {
      await updateAttendanceByAdmin(editingAttendanceTarget.id, {
        student: targetStudent,
        type: editAbsenType,
        punctualityStatus: editAbsenStatus,
        dateKey: editAbsenDate.trim(),
        timeLabel: cleanTime,
        distanceMeters: dist,
      });
      setAttendanceNotice({
        type: 'ok',
        text: `Data absensi ${targetStudent.fullName} (${editAbsenDate} · ${cleanTime}) berhasil diperbarui.`,
      });
      setEditingAttendanceTarget(null);
    } catch (err) {
      setAttendanceModalError(
        err instanceof Error ? err.message : 'Gagal memperbarui data absensi.'
      );
    } finally {
      setSavingAttendanceEdit(false);
    }
  };

  const handleConfirmDeleteAttendance = async () => {
    if (!deleteAttendanceTarget) return;
    setDeletingAttendance(true);
    setAttendanceNotice(null);
    try {
      await deleteAttendanceByAdmin(deleteAttendanceTarget.id);
      setAttendanceNotice({
        type: 'ok',
        text: `Catatan absensi ${deleteAttendanceTarget.studentName} (${deleteAttendanceTarget.dateKey} · ${deleteAttendanceTarget.timeLabel}) berhasil dihapus.`,
      });
      setDeleteAttendanceTarget(null);
    } catch (err) {
      setAttendanceNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus catatan absensi.',
      });
      setDeleteAttendanceTarget(null);
    } finally {
      setDeletingAttendance(false);
    }
  };

  const handleSaveAspectScore = async (
    student: StudentRecord,
    aspect: AssessmentAspect,
    fallbackScore: number
  ) => {
    const key = `${student.id}::${aspect.id}`;
    const raw = scoreDrafts[key] ?? String(fallbackScore);
    const parsed = Number(raw);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 100) {
      setStudentFormMsg({
        type: 'err',
        text: `Nilai ${aspect.name} harus antara 0–100.`,
      });
      return;
    }
    setSavingScoreKey(key);
    try {
      await updateStudentAspectScore(student.id, aspect.id, parsed, student.customScores || {});
      setStudentFormMsg({
        type: 'ok',
        text: `Nilai ${aspect.name} untuk ${student.fullName} berhasil diperbarui.`,
      });
    } catch (err) {
      setStudentFormMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan nilai aspek.',
      });
    } finally {
      setSavingScoreKey(null);
    }
  };

  const handleAddAspect = () => {
    setRubricMsg(null);
    if (aspectDrafts.length >= 15) {
      setRubricMsg({ type: 'err', text: 'Maksimal 15 aspek penilaian.' });
      return;
    }
    const cleanName = newAspectName.trim();
    if (cleanName.length < 2) {
      setRubricMsg({ type: 'err', text: 'Nama aspek penilaian minimal 2 karakter.' });
      return;
    }
    const weightNum = Number(newAspectWeight);
    if (Number.isNaN(weightNum) || weightNum < 0 || weightNum > 100) {
      setRubricMsg({ type: 'err', text: 'Bobot aspek harus antara 0 sampai 100%.' });
      return;
    }

    const slug =
      'asp_' +
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 24) +
      '_' +
      Math.random().toString(36).slice(2, 6);

    setAspectDrafts((prev) => [
      ...prev,
      {
        id: slug,
        name: cleanName.slice(0, 100),
        weight: weightNum,
        sourceType: newAspectSource,
      },
    ]);
    setNewAspectName('');
    setNewAspectWeight('10');
    setNewAspectSource('manual');
  };

  const handleRemoveAspect = (aspectId: string) => {
    if (aspectDrafts.length <= 1) {
      setRubricMsg({ type: 'err', text: 'Minimal harus ada 1 aspek penilaian.' });
      return;
    }
    setRubricMsg(null);
    setAspectDrafts((prev) => prev.filter((a) => a.id !== aspectId));
  };

  const handleNormalizeWeights = () => {
    setRubricMsg(null);
    if (aspectDrafts.length === 0) return;
    const sum = aspectDrafts.reduce((acc, a) => acc + Math.max(0, Number(a.weight) || 0), 0);
    if (sum <= 0) {
      const equal = Number((100 / aspectDrafts.length).toFixed(1));
      const updated = aspectDrafts.map((a, idx) => ({
        ...a,
        weight:
          idx === aspectDrafts.length - 1
            ? Number((100 - equal * (aspectDrafts.length - 1)).toFixed(1))
            : equal,
      }));
      setAspectDrafts(updated);
      return;
    }

    let running = 0;
    const normalized = aspectDrafts.map((a, idx) => {
      if (idx === aspectDrafts.length - 1) {
        return { ...a, weight: Number(Math.max(0, 100 - running).toFixed(1)) };
      }
      const scaled = Number(((Math.max(0, Number(a.weight) || 0) / sum) * 100).toFixed(1));
      running += scaled;
      return { ...a, weight: scaled };
    });
    setAspectDrafts(normalized);
  };

  const handleSaveRubric = async () => {
    setRubricMsg(null);
    if (aspectDrafts.some((a) => a.name.trim().length < 2)) {
      setRubricMsg({ type: 'err', text: 'Semua nama aspek minimal harus 2 karakter.' });
      return;
    }
    if (Math.round(totalDraftWeight * 10) / 10 !== 100) {
      setRubricMsg({
        type: 'err',
        text: `Total bobot saat ini ${totalDraftWeight}%. Sesuaikan agar tepat 100% atau klik "Sesuaikan ke 100%".`,
      });
      return;
    }
    setSavingRubric(true);
    try {
      await saveGradingConfig(aspectDrafts);
      setRubricMsg({
        type: 'ok',
        text: 'Konfigurasi aspek dan bobot penilaian berhasil disimpan.',
      });
    } catch (err) {
      setRubricMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan bobot penilaian.',
      });
    } finally {
      setSavingRubric(false);
    }
  };

  // --- Locked PIN Screen ---
  if (!unlocked) {
    return (
      <div className="max-w-md mx-auto my-8 bg-white border border-sky-200 shadow-lg shadow-sky-900/5 rounded-2xl p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/25 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Panel Guru Pamong</h1>
            <p className="text-xs text-slate-500">Dilindungi PIN akses khusus pembimbing</p>
          </div>
        </div>

        <form onSubmit={handleUnlock} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="pamong-pin" className="block text-sm font-medium text-slate-700">
              PIN Guru Pamong
            </label>
            <input
              id="pamong-pin"
              type="password"
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value);
                setPinError('');
              }}
              placeholder="Masukkan PIN Guru Pamong"
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-sky-200 bg-white text-slate-900 font-mono tracking-wider text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          {pinError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-center gap-2">
              <XCircle className="w-4 h-4 shrink-0" />
              <span>{pinError}</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white text-sm font-semibold shadow-sm shadow-sky-600/20 transition-all"
          >
            <Unlock className="w-4 h-4" />
            <span>Buka Panel Guru Pamong</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header + Sub-menu Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-sky-200 pb-5">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            Panel Guru Pamong & Rekap Penilaian
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Validasi jurnal harian, kelola daftar mahasiswa, nilai praktik, dan ekspor laporan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-sky-100/80 rounded-2xl border border-sky-200/80">
            <button
              type="button"
              onClick={() => setSubTab('validasi')}
              className={`group min-h-[44px] inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-150 whitespace-nowrap ${
                subTab === 'validasi'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                  subTab === 'validasi'
                    ? 'bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm'
                    : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                <JurnalDuotoneIcon className="w-4 h-4" />
              </span>
              <span>Validasi Jurnal ({journals.filter((j) => j.status === 'Menunggu').length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('absensi')}
              className={`group min-h-[44px] inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-150 whitespace-nowrap ${
                subTab === 'absensi'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                  subTab === 'absensi'
                    ? 'bg-gradient-to-br from-blue-600 to-cyan-600 text-white shadow-sm'
                    : 'bg-blue-50 text-blue-600'
                }`}
              >
                <AbsensiDuotoneIcon className="w-4 h-4" />
              </span>
              <span>Rekap Absensi ({attendances.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('rekap')}
              className={`group min-h-[44px] inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-150 whitespace-nowrap ${
                subTab === 'rekap'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                  subTab === 'rekap'
                    ? 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm'
                    : 'bg-indigo-50 text-indigo-600'
                }`}
              >
                <GradeChartDuotoneIcon className="w-4 h-4" />
              </span>
              <span>Rekap Penilaian ({students.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleLock}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Kunci Panel</span>
          </button>
        </div>
      </div>

      {/* Warning if signed-in Google email is not authorized as Admin in Firestore rules */}
      {!isAdmin && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Akses Baca Terbatas (Akun Google Belum Terdaftar sebagai Guru Pamong)</p>
            <p className="text-xs leading-relaxed text-amber-800">
              Anda saat ini masuk dengan akun <span className="font-mono">{userEmail}</span>. Untuk
              memvalidasi jurnal seluruh mahasiswa, mengelola daftar mahasiswa, dan mengubah nilai praktik,
              silakan masuk menggunakan akun admin utama ({PORTAL_CONFIG.primaryAdminEmail}) atau minta
              admin utama mendaftarkan email Anda pada daftar Guru Pamong.
            </p>
          </div>
        </div>
      )}

      {/* SUB-MENU A: VALIDASI JURNAL */}
      {subTab === 'validasi' && (
        <section className="space-y-5">
          {/* Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-sky-100/80 border border-sky-200/80 rounded-xl w-fit">
              {(
                [
                  { id: 'Semua', icon: <Layers className="w-3.5 h-3.5" />, activeTone: 'text-slate-900' },
                  { id: 'Menunggu', icon: <Clock className="w-3.5 h-3.5 text-amber-600" />, activeTone: 'text-amber-800' },
                  { id: 'Disetujui', icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />, activeTone: 'text-emerald-800' },
                  { id: 'Revisi', icon: <RotateCcw className="w-3.5 h-3.5 text-rose-600" />, activeTone: 'text-rose-800' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    statusFilter === st.id
                      ? `bg-white ${st.activeTone} shadow-sm`
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st.icon}
                  <span>{st.id}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={studentFilter}
                onChange={(e) => setStudentFilter(e.target.value)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                aria-label="Filter mahasiswa"
              >
                <option value="">Semua Mahasiswa</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setPrintPreviewOpen(true)}
                disabled={filteredJournals.length === 0}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <Printer className="w-4 h-4 text-blue-700" />
                <span>Pratinjau & Cetak</span>
              </button>
            </div>
          </div>

          {savedJournalNotice && (
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-sm font-medium">
              {savedJournalNotice}
            </div>
          )}

          {filteredJournals.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              Tidak ada jurnal kegiatan pada filter yang dipilih.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5">
              {filteredJournals.map((j) => {
                const draft = getDraftForJournal(j);
                const isSaving = savingJournalId === j.id;
                return (
                  <article
                    key={j.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex flex-col md:flex-row gap-4">
                      {/* Photo preview */}
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxPhoto({
                            url: j.photoDataUrl,
                            title: `${j.studentName} — ${j.activityDate}`,
                          })
                        }
                        className="md:w-48 h-44 md:h-36 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0"
                      >
                        <img
                          src={j.photoDataUrl}
                          alt={`Dokumentasi ${j.studentName}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover hover:scale-105 transition-transform"
                        />
                      </button>

                      {/* Content */}
                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-base font-bold text-slate-900">{j.studentName}</h3>
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              NIM {j.studentNim} · {j.activityDate} ·{' '}
                              {j.categories && j.categories.length > 0
                                ? j.categories.join(', ')
                                : j.category}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                                j.status === 'Disetujui'
                                  ? 'text-emerald-700'
                                  : j.status === 'Revisi'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {j.status === 'Disetujui' ? (
                                <CheckCircle2 className="w-4 h-4" />
                              ) : j.status === 'Revisi' ? (
                                <XCircle className="w-4 h-4" />
                              ) : (
                                <Clock className="w-4 h-4" />
                              )}
                              <span>{j.status}</span>
                            </span>

                            {isAdmin && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenAdminEdit(j)}
                                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                                >
                                  <Edit3 className="w-3.5 h-3.5 text-blue-700" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteJournalTarget(j)}
                                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                          {j.description}
                        </p>
                      </div>
                    </div>

                    {/* Validation Controls (No daily score required) */}
                    <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                      <div className="md:col-span-3 space-y-1">
                        <label className="block text-xs font-semibold text-slate-600">
                          Status Validasi
                        </label>
                        <select
                          value={draft.status}
                          disabled={!isAdmin}
                          onChange={(e) =>
                            updateJournalDraft(
                              j.id,
                              { status: e.target.value as 'Disetujui' | 'Revisi' },
                              j
                            )
                          }
                          className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
                        >
                          <option value="Disetujui">Disetujui</option>
                          <option value="Revisi">Revisi</option>
                        </select>
                      </div>

                      <div className="md:col-span-7 space-y-1">
                        <label className="block text-xs font-semibold text-slate-600">
                          Catatan Umpan Balik
                        </label>
                        <input
                          type="text"
                          disabled={!isAdmin}
                          value={draft.feedbackNote}
                          onChange={(e) =>
                            updateJournalDraft(j.id, { feedbackNote: e.target.value }, j)
                          }
                          placeholder="Tulis apresiasi atau arahan perbaikan..."
                          className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <button
                          type="button"
                          disabled={!isAdmin || isSaving}
                          onClick={() => handleSaveJournalReview(j)}
                          className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-sm font-semibold hover:from-blue-700 hover:to-sky-700 disabled:from-slate-300 disabled:to-slate-300 disabled:text-slate-500 transition-colors"
                        >
                          <Save className="w-4 h-4" />
                          <span>{isSaving ? 'Menyimpan...' : 'Simpan'}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUB-MENU B: KELOLA MAHASISWA & REKAP NILAI */}
      {subTab === 'rekap' && (
        <div className="space-y-8">
          {/* Rekap Penilaian Otomatis */}
          <section className="space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Rekap Penilaian Akhir Otomatis</h2>
                <p className="text-xs text-slate-500">
                  Rumus aktif:{' '}
                  {gradingAspects.map((a) => `${a.name} (${a.weight}%)`).join(' + ')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowRubricEditor((v) => !v)}
                  className={`min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                    showRubricEditor
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4 text-blue-700" />
                  <span>{showRubricEditor ? 'Tutup Bobot' : 'Atur Aspek & Bobot'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGradePrintOpen(true)}
                  className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-xs font-semibold hover:from-blue-700 hover:to-sky-700 transition-colors whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  <span>Pratinjau & Cetak</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportGradeSummaryPdf(
                      gradeSummaries,
                      gradingAspects,
                      supervisors,
                      schoolProfile,
                      undefined,
                      undefined,
                      letterheadConfig
                    )
                  }
                  className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs font-semibold hover:bg-rose-100 transition-colors whitespace-nowrap"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportGradeSummaryXls(
                      gradeSummaries,
                      gradingAspects,
                      supervisors,
                      schoolProfile,
                      undefined,
                      undefined,
                      letterheadConfig
                    )
                  }
                  className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Download XLS</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportGradeSummaryCsv(gradeSummaries, gradingAspects, supervisors, schoolProfile)
                  }
                  className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-blue-700" />
                  <span>Ekspor CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportAttendanceLogCsv(attendances)}
                  className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-blue-700" />
                  <span>Log Absensi CSV</span>
                </button>
              </div>
            </div>

            {/* Editor Aspek & Bobot Penilaian */}
            {showRubricEditor && (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Pengaturan Aspek & Bobot Penilaian
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Ubah persentase bobot, ganti nama aspek, tambah aspek penilaian baru, atau hapus aspek yang tidak digunakan.
                    </p>
                  </div>
                  <div
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-mono font-bold tabular-nums shrink-0 ${
                      Math.round(totalDraftWeight * 10) / 10 === 100
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <span>Total Bobot: {totalDraftWeight}%</span>
                  </div>
                </div>

                {/* List of Current Aspects */}
                <div className="space-y-2.5">
                  {aspectDrafts.map((asp, idx) => (
                    <div
                      key={asp.id}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center p-3 rounded-xl bg-slate-50 border border-slate-200/80"
                    >
                      <div className="md:col-span-5">
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Nama Aspek #{idx + 1}
                        </label>
                        <input
                          type="text"
                          disabled={!isAdmin}
                          value={asp.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAspectDrafts((prev) =>
                              prev.map((item) =>
                                item.id === asp.id ? { ...item, name: val } : item
                              )
                            );
                          }}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
                        />
                      </div>

                      <div className="md:col-span-4">
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Sumber Perhitungan
                        </label>
                        <select
                          disabled={!isAdmin}
                          value={asp.sourceType}
                          onChange={(e) => {
                            const src = e.target.value as AspectSourceType;
                            setAspectDrafts((prev) =>
                              prev.map((item) =>
                                item.id === asp.id ? { ...item, sourceType: src } : item
                              )
                            );
                          }}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
                        >
                          <option value="manual">Input Nilai Manual (0–100)</option>
                          <option value="auto_discipline">Otomatis: Kedisiplinan Absensi</option>
                          <option value="auto_journal">Penilaian Akhir Jurnal (Input di Rekap)</option>
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Bobot (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          disabled={!isAdmin}
                          value={asp.weight}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setAspectDrafts((prev) =>
                              prev.map((item) =>
                                item.id === asp.id
                                  ? { ...item, weight: Number.isNaN(val) ? 0 : val }
                                  : item
                              )
                            );
                          }}
                          className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums text-right text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
                        />
                      </div>

                      <div className="md:col-span-1 flex justify-end md:pt-5">
                        <button
                          type="button"
                          disabled={!isAdmin || aspectDrafts.length <= 1}
                          onClick={() => handleRemoveAspect(asp.id)}
                          title="Hapus aspek penilaian"
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-red-700 hover:bg-red-50 disabled:opacity-30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add New Aspect Form */}
                {isAdmin && (
                  <div className="pt-3 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-700 mb-2">
                      Tambah Aspek Penilaian Baru
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                      <div className="md:col-span-5">
                        <input
                          type="text"
                          value={newAspectName}
                          onChange={(e) => setNewAspectName(e.target.value)}
                          placeholder="Contoh: Sikap & Etika / Perangkat Ajar"
                          className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <select
                          value={newAspectSource}
                          onChange={(e) => setNewAspectSource(e.target.value as AspectSourceType)}
                          className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        >
                          <option value="manual">Input Nilai Manual</option>
                          <option value="auto_discipline">Otomatis: Kedisiplinan</option>
                          <option value="auto_journal">Penilaian Akhir Jurnal</option>
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={newAspectWeight}
                          onChange={(e) => setNewAspectWeight(e.target.value)}
                          placeholder="Bobot %"
                          className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tabular-nums text-right focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <button
                          type="button"
                          onClick={handleAddAspect}
                          className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-blue-700 text-blue-700 text-xs font-semibold hover:bg-blue-50 transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Tambah Aspek</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {rubricMsg && (
                  <div
                    className={`p-3 rounded-xl border text-xs font-medium ${
                      rubricMsg.type === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {rubricMsg.text}
                  </div>
                )}

                {/* Action Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!isAdmin}
                      onClick={handleNormalizeWeights}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Sesuaikan Otomatis ke 100%
                    </button>
                    <button
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => {
                        setAspectDrafts(DEFAULT_ASSESSMENT_ASPECTS);
                        setRubricMsg(null);
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Default (30/40/30)</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!isAdmin || savingRubric}
                    onClick={handleSaveRubric}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-xs font-semibold hover:from-blue-700 hover:to-sky-700 disabled:bg-slate-300 disabled:text-slate-500 transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    <span>{savingRubric ? 'Menyimpan...' : 'Simpan Bobot & Aspek'}</span>
                  </button>
                </div>
              </div>
            )}

            {studentFormMsg && (
              <div
                className={`p-3.5 rounded-xl border text-sm font-medium ${
                  studentFormMsg.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {studentFormMsg.text}
              </div>
            )}

            {/* Ringkasan Rekap Jurnal Otomatis */}
            <div className="bg-white border border-sky-200/90 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-3 flex-1">
                <div>
                  <p className="text-xs text-slate-500">Jurnal Disetujui</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                    {journalRecapTotals.approved}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Menunggu Validasi</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-0.5">
                    {journalRecapTotals.pending}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Perlu Revisi</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-rose-700 mt-0.5">
                    {journalRecapTotals.revision}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Total Jurnal Masuk</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-sky-900 mt-0.5">
                    {journalRecapTotals.total}
                  </p>
                </div>
              </div>
              {journalRecapTotals.pending > 0 && (
                <button
                  type="button"
                  onClick={() => handleInspectStudentJournals('', 'Menunggu')}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Validasi {journalRecapTotals.pending} Menunggu</span>
                </button>
              )}
            </div>

            <div className="bg-white border border-sky-200/90 shadow-sm shadow-sky-900/[0.03] rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[880px]">
                  <thead>
                    <tr className="border-b border-sky-200 bg-sky-50/70 text-xs font-semibold text-slate-700">
                      <th className="py-3.5 px-4">Mahasiswa</th>
                      <th className="py-3.5 px-3 text-right">Hadir</th>
                      <th className="py-3.5 px-3 text-right">Terlambat</th>
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">Jurnal Disetujui</th>
                      {gradingAspects.map((asp) => (
                        <th key={asp.id} className="py-3.5 px-3 text-right whitespace-nowrap">
                          {asp.name} ({asp.weight}%)
                        </th>
                      ))}
                      <th className="py-3.5 px-3 text-right">Nilai Akhir</th>
                      <th className="py-3.5 px-4 text-center">Predikat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {gradeSummaries.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6 + gradingAspects.length}
                          className="py-8 text-center text-slate-500 text-sm"
                        >
                          Belum ada data mahasiswa. Silakan tambahkan melalui menu Master Data.
                        </td>
                      </tr>
                    ) : (
                      gradeSummaries.map((row) => {
                        const matchedSup = findSupervisorForStudent(row.student, supervisors);
                        return (
                        <tr key={row.student.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-900">{row.student.fullName}</p>
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              {row.student.nim} · {matchedSup?.fullName || row.student.supervisorName}
                              {matchedSup?.nip ? ` (NIP ${matchedSup.nip})` : ''}
                            </p>
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-800">
                            {row.totalPresent}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-amber-700">
                            {row.totalLate}
                          </td>
                          <td className="py-3.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                handleInspectStudentJournals(
                                  row.student.id,
                                  row.approvedJournalCount > 0 ? 'Disetujui' : 'Semua'
                                )
                              }
                              title={`Lihat rekap jurnal ${row.student.fullName}`}
                              className="group inline-flex flex-col items-end focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-md px-1 -mx-1"
                            >
                              <span
                                className={`font-mono tabular-nums font-bold text-sm underline-offset-2 group-hover:underline ${
                                  row.approvedJournalCount > 0
                                    ? 'text-emerald-700'
                                    : 'text-slate-500'
                                }`}
                              >
                                {row.approvedJournalCount}
                              </span>
                              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                                {row.totalJournalCount > 0
                                  ? `dari ${row.totalJournalCount}${
                                      row.pendingJournalCount > 0
                                        ? ` · ${row.pendingJournalCount} menunggu`
                                        : row.revisionJournalCount > 0
                                          ? ` · ${row.revisionJournalCount} revisi`
                                          : ''
                                    }`
                                  : '0 jurnal'}
                              </span>
                            </button>
                          </td>

                          {gradingAspects.map((asp) => {
                            const currentVal = row.aspectScores[asp.id] ?? 0;
                            if (asp.sourceType === 'auto_discipline') {
                              return (
                                <td
                                  key={asp.id}
                                  className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-800"
                                >
                                  {currentVal.toFixed(1)}
                                </td>
                              );
                            }

                            const key = `${row.student.id}::${asp.id}`;
                            const draftVal = scoreDrafts[key] ?? String(currentVal);
                            const isSavingCell = savingScoreKey === key;
                            const hasSavedCustom =
                              typeof row.student.customScores?.[asp.id] === 'number';
                            return (
                              <td key={asp.id} className="py-3.5 px-3">
                                <div className="flex flex-col items-end gap-1">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <input
                                      type="number"
                                      min={0}
                                      max={100}
                                      disabled={!isAdmin}
                                      value={draftVal}
                                      onChange={(e) =>
                                        setScoreDrafts((prev) => ({
                                          ...prev,
                                          [key]: e.target.value,
                                        }))
                                      }
                                      aria-label={`Nilai ${asp.name} ${row.student.fullName}`}
                                      className="w-20 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-right font-mono tabular-nums text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
                                    />
                                    <button
                                      type="button"
                                      disabled={!isAdmin || isSavingCell}
                                      onClick={() =>
                                        handleSaveAspectScore(row.student, asp, currentVal)
                                      }
                                      title={`Simpan nilai ${asp.name}`}
                                      className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg bg-slate-100 text-blue-700 hover:bg-blue-100 disabled:opacity-40"
                                    >
                                      <Save className="w-4 h-4" />
                                    </button>
                                  </div>
                                  {asp.sourceType === 'auto_journal' && (
                                    <span
                                      className={`text-[11px] font-mono tabular-nums ${
                                        !hasSavedCustom && row.approvedJournalCount > 0
                                          ? 'text-sky-700 font-medium'
                                          : 'text-slate-500'
                                      }`}
                                    >
                                      {row.approvedJournalCount}/{row.totalJournalCount} disetujui
                                      {!hasSavedCustom && row.avgJournalScore === 0
                                        ? row.approvedJournalCount > 0
                                          ? ' · siap dinilai'
                                          : ' · belum ada'
                                        : ''}
                                    </span>
                                  )}
                                </div>
                              </td>
                            );
                          })}

                          <td className="py-3.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                            {row.finalScore.toFixed(1)}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`inline-block font-display font-bold text-base ${
                                row.letterGrade === 'A'
                                  ? 'text-emerald-700'
                                  : row.letterGrade === 'B'
                                    ? 'text-blue-700'
                                    : row.letterGrade === 'C'
                                      ? 'text-amber-700'
                                      : 'text-red-700'
                              }`}
                            >
                              {row.letterGrade}
                            </span>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Tautan ke Menu Master Data untuk Kelola Mahasiswa, Guru Pamong, Kepala Sekolah & Profil Sekolah */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-blue-700" />
                <h3 className="text-base font-bold text-slate-900">
                  Pengelolaan Data Mahasiswa & Guru Pamong
                </h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Seluruh pengelolaan daftar mahasiswa ({students.length} terdaftar), guru pamong ({supervisors.length}), kepala sekolah, dan profil sekolah kini terpusat pada menu Master Data khusus Admin.
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={onNavigateToMaster}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-xs font-semibold hover:from-blue-700 hover:to-sky-700 transition-colors shrink-0 whitespace-nowrap"
              >
                <Database className="w-4 h-4" />
                <span>Buka Menu Master Data</span>
              </button>
            )}
          </section>

          {/* Log Absensi Terbaru */}
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h3 className="text-base font-bold text-slate-900">Log Absensi Wajah & GPS</h3>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {attendances.length} total catatan
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAttendancePrintOpen(true)}
                  disabled={attendances.length === 0 && students.length === 0}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-xs font-semibold hover:from-blue-700 hover:to-sky-700 disabled:bg-slate-200 disabled:text-slate-400 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Pratinjau & Cetak Absen</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportAttendanceRecapPdf({
                      summaries: attendanceSummaries,
                      records: filteredAttendances,
                      supervisors,
                      schoolProfile,
                      letterheadConfig,
                      periodLabel: attendancePeriodLabel,
                      studentScopeLabel: attendanceStudentScopeLabel,
                    })
                  }
                  disabled={attendances.length === 0 && students.length === 0}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5 text-red-700" />
                  <span>PDF Absen</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('absensi')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 text-xs font-semibold hover:bg-blue-100 whitespace-nowrap"
                >
                  <span>Kelola & Filter Lengkap</span>
                </button>
              </div>
            </div>

            {attendanceNotice && (
              <div
                className={`p-3 rounded-xl border text-xs font-medium ${
                  attendanceNotice.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {attendanceNotice.text}
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[780px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Selfie</th>
                      <th className="py-3 px-4">Mahasiswa</th>
                      <th className="py-3 px-4">Waktu</th>
                      <th className="py-3 px-4">Jenis & Status</th>
                      <th className="py-3 px-4 text-right">Jarak GPS</th>
                      <th className="py-3 px-4">ID Perangkat</th>
                      {isAdmin && <th className="py-3 px-4 text-right">Aksi Admin</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {attendances.length === 0 ? (
                      <tr>
                        <td colSpan={isAdmin ? 7 : 6} className="py-6 text-center text-slate-500">
                          Belum ada log absensi.
                        </td>
                      </tr>
                    ) : (
                      attendances.slice(0, 30).map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4">
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxPhoto({
                                  url: a.selfieDataUrl,
                                  title: `${a.studentName} · ${a.dateKey} ${a.timeLabel}`,
                                })
                              }
                            >
                              <img
                                src={a.selfieDataUrl}
                                alt={a.studentName}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                              />
                            </button>
                          </td>
                          <td className="py-2.5 px-4">
                            <p className="font-semibold text-slate-900">{a.studentName}</p>
                            <p className="text-slate-500 font-mono">{a.studentNim}</p>
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">
                            {a.dateKey} · {a.timeLabel}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="font-semibold text-slate-800">{a.type}</span>
                            <span className="mx-1 text-slate-400">·</span>
                            <span
                              className={
                                a.punctualityStatus === 'TL' ||
                                a.punctualityStatus === 'Terlambat' ||
                                a.punctualityStatus === 'PSW'
                                  ? 'text-amber-700 font-semibold'
                                  : a.punctualityStatus === 'Tepat Waktu'
                                    ? 'text-emerald-700 font-semibold'
                                    : 'text-blue-700 font-semibold'
                              }
                            >
                              {a.punctualityStatus === 'TL'
                                ? 'TL (Terlambat)'
                                : a.punctualityStatus === 'PSW'
                                  ? 'PSW (Pulang Sebelum Waktu)'
                                  : a.punctualityStatus}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                            {a.distanceMeters.toFixed(1)} m
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-500">{a.deviceId}</td>
                          {isAdmin && (
                            <td className="py-2.5 px-4 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditAttendance(a)}
                                  className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 font-semibold whitespace-nowrap"
                                >
                                  <Edit3 className="w-3.5 h-3.5 text-blue-700" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteAttendanceTarget(a)}
                                  className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 font-semibold whitespace-nowrap"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* SUB-MENU B: REKAP & KELOLA ABSENSI ADMIN */}
      {subTab === 'absensi' && (
        <div className="space-y-8">
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Rekapitulasi & Pengelolaan Absensi Mahasiswa
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pantau ketepatan kehadiran, ubah atau hapus catatan absensi, pratinjau cetak, dan unduh laporan PDF.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAttendancePrintOpen(true)}
                  disabled={filteredAttendances.length === 0 && attendanceSummaries.length === 0}
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-xs font-semibold hover:from-blue-700 hover:to-sky-700 disabled:bg-slate-200 disabled:text-slate-400 transition-colors whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  <span>Pratinjau & Cetak</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportAttendanceRecapPdf({
                      summaries: attendanceSummaries,
                      records: filteredAttendances,
                      supervisors,
                      schoolProfile,
                      letterheadConfig,
                      periodLabel: attendancePeriodLabel,
                      studentScopeLabel: attendanceStudentScopeLabel,
                    })
                  }
                  disabled={filteredAttendances.length === 0 && attendanceSummaries.length === 0}
                  className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  <FileDown className="w-4 h-4 text-red-700" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportAttendanceLogCsv(filteredAttendances)}
                  disabled={filteredAttendances.length === 0}
                  className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4 text-slate-600" />
                  <span>Ekspor CSV</span>
                </button>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Filter Mahasiswa
                </label>
                <select
                  value={absenStudentFilter}
                  onChange={(e) => setAbsenStudentFilter(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                >
                  <option value="">Semua Mahasiswa ({students.length})</option>
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.fullName} ({st.nim})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Dari Tanggal
                </label>
                <input
                  type="date"
                  value={absenDateFrom}
                  onChange={(e) => setAbsenDateFrom(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Sampai Tanggal
                </label>
                <input
                  type="date"
                  value={absenDateTo}
                  onChange={(e) => setAbsenDateTo(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Jenis Absensi
                </label>
                <select
                  value={absenTypeFilter}
                  onChange={(e) => setAbsenTypeFilter(e.target.value as 'Semua' | AttendanceType)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                >
                  <option value="Semua">Semua Jenis</option>
                  <option value="Absen Masuk">Absen Masuk</option>
                  <option value="Absen Pulang">Absen Pulang</option>
                </select>
              </div>

              <div className="flex items-center justify-between lg:justify-end gap-2">
                <span className="text-xs font-mono tabular-nums text-slate-500 lg:hidden">
                  {filteredAttendances.length} catatan
                </span>
                {(absenStudentFilter || absenDateFrom || absenDateTo || absenTypeFilter !== 'Semua') && (
                  <button
                    type="button"
                    onClick={() => {
                      setAbsenStudentFilter('');
                      setAbsenDateFrom('');
                      setAbsenDateTo('');
                      setAbsenTypeFilter('Semua');
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-xs font-semibold hover:bg-slate-100 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Filter</span>
                  </button>
                )}
              </div>
            </div>

            {attendanceNotice && (
              <div
                className={`p-3 rounded-xl border text-xs font-medium ${
                  attendanceNotice.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {attendanceNotice.text}
              </div>
            )}

            {/* Table A: Rekapitulasi Kehadiran Mahasiswa */}
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  Ringkasan Kehadiran per Mahasiswa
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {attendancePeriodLabel}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[740px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Mahasiswa</th>
                      <th className="py-3 px-3">Guru Pamong</th>
                      <th className="py-3 px-3 text-right">Masuk</th>
                      <th className="py-3 px-3 text-right">Tepat Waktu</th>
                      <th className="py-3 px-3 text-right">TL (Terlambat)</th>
                      <th className="py-3 px-3 text-right">Pulang</th>
                      <th className="py-3 px-3 text-right">PSW</th>
                      <th className="py-3 px-4 text-right">Ketepatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {attendanceSummaries.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-6 text-center text-slate-500">
                          Belum ada data mahasiswa.
                        </td>
                      </tr>
                    ) : (
                      attendanceSummaries.map((row) => {
                        const matchedSup = findSupervisorForStudent(row.student, supervisors);
                        return (
                          <tr key={row.student.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-900">{row.student.fullName}</p>
                              <p className="font-mono text-slate-500">NIM {row.student.nim}</p>
                            </td>
                            <td className="py-3 px-3 text-slate-700">
                              <p className="font-medium">{matchedSup?.fullName || row.student.supervisorName}</p>
                              {matchedSup?.nip && (
                                <p className="font-mono text-[11px] text-slate-500">NIP. {matchedSup.nip}</p>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                              {row.totalCheckIn}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                              {row.onTimeCount}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-amber-700">
                              {row.lateCount}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                              {row.checkOutCount}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-amber-700">
                              {row.pswCount}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                              {row.onTimePercent.toFixed(1)}%
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Table B: Log Absensi Harian (Editable/Deletable by Admin) */}
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  Log Absensi Harian Wajah & GPS
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {filteredAttendances.length} catatan ditampilkan
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[780px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Selfie</th>
                      <th className="py-3 px-4">Mahasiswa</th>
                      <th className="py-3 px-4">Tanggal & Jam</th>
                      <th className="py-3 px-4">Jenis & Status</th>
                      <th className="py-3 px-4 text-right">Jarak GPS</th>
                      <th className="py-3 px-4">ID Perangkat</th>
                      {isAdmin && <th className="py-3 px-4 text-right">Aksi Admin</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredAttendances.length === 0 ? (
                      <tr>
                        <td colSpan={isAdmin ? 7 : 6} className="py-8 text-center text-slate-500">
                          Tidak ada catatan absensi pada filter yang dipilih.
                        </td>
                      </tr>
                    ) : (
                      filteredAttendances.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4">
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxPhoto({
                                  url: a.selfieDataUrl,
                                  title: `${a.studentName} · ${a.dateKey} ${a.timeLabel}`,
                                })
                              }
                            >
                              <img
                                src={a.selfieDataUrl}
                                alt={a.studentName}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                              />
                            </button>
                          </td>
                          <td className="py-2.5 px-4">
                            <p className="font-semibold text-slate-900">{a.studentName}</p>
                            <p className="text-slate-500 font-mono">{a.studentNim}</p>
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {a.dateKey} · {a.timeLabel}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="font-semibold text-slate-800">{a.type}</span>
                            <span className="mx-1 text-slate-400">·</span>
                            <span
                              className={
                                a.punctualityStatus === 'TL' ||
                                a.punctualityStatus === 'Terlambat' ||
                                a.punctualityStatus === 'PSW'
                                  ? 'text-amber-700 font-semibold'
                                  : a.punctualityStatus === 'Tepat Waktu'
                                    ? 'text-emerald-700 font-semibold'
                                    : 'text-blue-700 font-semibold'
                              }
                            >
                              {a.punctualityStatus === 'TL'
                                ? 'TL (Terlambat)'
                                : a.punctualityStatus === 'PSW'
                                  ? 'PSW (Pulang Sebelum Waktu)'
                                  : a.punctualityStatus}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                            {a.distanceMeters.toFixed(1)} m
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-500">{a.deviceId}</td>
                          {isAdmin && (
                            <td className="py-2.5 px-4 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditAttendance(a)}
                                  className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 font-semibold whitespace-nowrap"
                                >
                                  <Edit3 className="w-3.5 h-3.5 text-blue-700" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteAttendanceTarget(a)}
                                  className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 font-semibold whitespace-nowrap"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Photo Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="max-w-2xl w-full bg-white rounded-2xl overflow-hidden border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <p className="text-sm font-semibold text-slate-900 truncate">{lightboxPhoto.title}</p>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Tutup pratinjau"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={lightboxPhoto.url}
              alt={lightboxPhoto.title}
              referrerPolicy="no-referrer"
              className="w-full max-h-[75vh] object-contain bg-slate-900"
            />
          </div>
        </div>
      )}

      {/* Admin Edit Journal Modal (including Approved Journals) */}
      {editingJournalTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !savingAdminEdit && setEditingJournalTarget(null)}
        >
          <form
            onSubmit={handleSaveAdminEdit}
            onClick={(e) => e.stopPropagation()}
            className="max-w-xl w-full bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Edit Jurnal · {editingJournalTarget.studentName}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  NIM {editingJournalTarget.studentNim}
                </p>
              </div>
              <button
                type="button"
                disabled={savingAdminEdit}
                onClick={() => setEditingJournalTarget(null)}
                className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Tanggal Kegiatan
                </label>
                <input
                  type="date"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Status Jurnal
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as JournalStatus)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="Menunggu">Menunggu</option>
                  <option value="Disetujui">Disetujui</option>
                  <option value="Revisi">Revisi</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Kategori Kegiatan (Bisa Pilih Lebih dari 1)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {JOURNAL_CATEGORIES.map((cat) => {
                  const active = editCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleEditCategory(cat)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-left text-xs font-medium flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? 'border-blue-700 bg-gradient-to-r from-blue-600 to-sky-600 text-white font-semibold'
                          : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">{cat}</span>
                      {active && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Uraian Kegiatan
              </label>
              <textarea
                rows={4}
                required
                maxLength={3000}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm leading-relaxed"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Catatan Umpan Balik
              </label>
              <input
                type="text"
                maxLength={1500}
                value={editFeedback}
                onChange={(e) => setEditFeedback(e.target.value)}
                placeholder="Catatan dari Guru Pamong..."
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={savingAdminEdit}
                onClick={() => setEditingJournalTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingAdminEdit}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-xs font-semibold hover:from-blue-700 hover:to-sky-700 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{savingAdminEdit ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Delete Journal Confirmation Modal */}
      {deleteJournalTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !deletingAdminJournal && setDeleteJournalTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-red-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Hapus Jurnal Mahasiswa?</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Jurnal milik <span className="font-semibold">{deleteJournalTarget.studentName}</span> tanggal{' '}
                  <span className="font-mono font-semibold">{deleteJournalTarget.activityDate}</span> (status: {deleteJournalTarget.status}) akan dihapus permanen.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingAdminJournal}
                onClick={() => setDeleteJournalTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingAdminJournal}
                onClick={handleConfirmAdminDelete}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-red-700 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-60"
              >
                {deletingAdminJournal ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Edit Attendance Modal */}
      {editingAttendanceTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !savingAttendanceEdit && setEditingAttendanceTarget(null)}
        >
          <form
            onSubmit={handleSaveAttendanceEdit}
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Edit Catatan Absensi
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {editingAttendanceTarget.studentName} · {editingAttendanceTarget.dateKey}
                </p>
              </div>
              <button
                type="button"
                disabled={savingAttendanceEdit}
                onClick={() => setEditingAttendanceTarget(null)}
                className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {attendanceModalError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium">
                {attendanceModalError}
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Mahasiswa</label>
              <select
                required
                value={editAbsenStudentId}
                onChange={(e) => setEditAbsenStudentId(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
              >
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.fullName} — NIM {st.nim}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Tanggal Absen</label>
                <input
                  type="date"
                  required
                  value={editAbsenDate}
                  onChange={(e) => setEditAbsenDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Jam Absen (HH:mm:ss)
                </label>
                <input
                  type="text"
                  required
                  minLength={5}
                  maxLength={16}
                  placeholder="06:55:00"
                  value={editAbsenTime}
                  onChange={(e) => setEditAbsenTime(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Jenis Absen</label>
                <select
                  value={editAbsenType}
                  onChange={(e) => {
                    const nextType = e.target.value as AttendanceType;
                    setEditAbsenType(nextType);
                    if (nextType === 'Absen Masuk' && (editAbsenStatus === 'Absen Pulang' || editAbsenStatus === 'PSW')) {
                      setEditAbsenStatus('Tepat Waktu');
                    } else if (nextType === 'Absen Pulang' && (editAbsenStatus === 'Tepat Waktu' || editAbsenStatus === 'TL' || editAbsenStatus === 'Terlambat')) {
                      setEditAbsenStatus('Absen Pulang');
                    }
                  }}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="Absen Masuk">Absen Masuk</option>
                  <option value="Absen Pulang">Absen Pulang</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Status Kedisiplinan
                </label>
                <select
                  value={editAbsenStatus}
                  onChange={(e) => setEditAbsenStatus(e.target.value as PunctualityStatus)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="Tepat Waktu">Tepat Waktu</option>
                  <option value="TL">TL (Terlambat)</option>
                  <option value="Absen Pulang">Absen Pulang (Normal)</option>
                  <option value="PSW">PSW (Pulang Sebelum Waktu)</option>
                  <option value="Terlambat">Terlambat (Lama)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Jarak GPS dari Sekolah (meter)
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={5000}
                required
                value={editAbsenDistance}
                onChange={(e) => setEditAbsenDistance(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={savingAttendanceEdit}
                onClick={() => setEditingAttendanceTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingAttendanceEdit}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-xs font-semibold hover:from-blue-700 hover:to-sky-700 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{savingAttendanceEdit ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Delete Attendance Confirmation Modal */}
      {deleteAttendanceTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !deletingAttendance && setDeleteAttendanceTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-red-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Hapus Catatan Absensi?</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Absensi <span className="font-semibold">{deleteAttendanceTarget.type}</span> milik{' '}
                  <span className="font-semibold">{deleteAttendanceTarget.studentName}</span> tanggal{' '}
                  <span className="font-mono font-semibold">{deleteAttendanceTarget.dateKey}</span> pukul{' '}
                  <span className="font-mono font-semibold">{deleteAttendanceTarget.timeLabel}</span> akan dihapus permanen.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingAttendance}
                onClick={() => setDeleteAttendanceTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingAttendance}
                onClick={handleConfirmDeleteAttendance}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-red-700 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-60"
              >
                {deletingAttendance ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      <JournalPrintPreviewModal
        isOpen={printPreviewOpen}
        onClose={() => setPrintPreviewOpen(false)}
        journals={filteredJournals}
        selectedStudent={students.find((s) => s.id === studentFilter) || null}
        schoolProfile={schoolProfile}
        letterheadConfig={letterheadConfig}
        supervisors={supervisors}
      />

      <GradePrintPreviewModal
        isOpen={gradePrintOpen}
        onClose={() => setGradePrintOpen(false)}
        summaries={gradeSummaries}
        aspects={gradingAspects}
        schoolProfile={schoolProfile}
        letterheadConfig={letterheadConfig}
        supervisors={supervisors}
      />

      <AttendancePrintPreviewModal
        isOpen={attendancePrintOpen}
        onClose={() => setAttendancePrintOpen(false)}
        summaries={attendanceSummaries}
        records={filteredAttendances}
        schoolProfile={schoolProfile}
        letterheadConfig={letterheadConfig}
        supervisors={supervisors}
        periodLabel={attendancePeriodLabel}
        studentScopeLabel={attendanceStudentScopeLabel}
      />
    </div>
  );
};
