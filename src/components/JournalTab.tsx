import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Edit3,
  ImagePlus,
  Lock,
  Printer,
  Send,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { ComposeDuotoneIcon, HistoryDuotoneIcon } from './ModernMenuIcons';
import { JOURNAL_CATEGORIES, type JournalCategory } from '../config/portalConfig';
import { getTodayDateKey } from '../lib/geo';
import { compressImageFile, formatBytes } from '../lib/imageUtils';
import {
  createJournalRecord,
  deleteStudentJournal,
  findSupervisorForStudent,
  updateStudentJournal,
} from '../lib/portalService';
import type {
  JournalRecord,
  LetterheadConfigRecord,
  SchoolProfileRecord,
  StudentRecord,
  SupervisorRecord,
} from '../types/portal';
import { JournalPrintPreviewModal } from './JournalPrintPreviewModal';

interface JournalTabProps {
  isAdmin: boolean;
  students: StudentRecord[];
  journals: JournalRecord[];
  schoolProfile: SchoolProfileRecord;
  letterheadConfig?: LetterheadConfigRecord;
  supervisors: SupervisorRecord[];
  selectedStudentId: string;
  onSelectStudentId: (id: string) => void;
  onSwitchStudent?: () => void;
}

function getYesterdayDateKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getTodayDateKey(d);
}

export const JournalTab: React.FC<JournalTabProps> = ({
  isAdmin,
  students,
  journals,
  schoolProfile,
  letterheadConfig,
  supervisors,
  selectedStudentId,
  onSelectStudentId,
  onSwitchStudent,
}) => {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [mobilePane, setMobilePane] = useState<'compose' | 'history'>('compose');
  const [activityDate, setActivityDate] = useState<string>(() => getTodayDateKey());
  const [selectedCategories, setSelectedCategories] = useState<JournalCategory[]>([
    JOURNAL_CATEGORIES[0],
  ]);
  const [description, setDescription] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [compressionInfo, setCompressionInfo] = useState<string>('');
  const [compressing, setCompressing] = useState(false);

  const [editingJournal, setEditingJournal] = useState<JournalRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JournalRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [historyNotice, setHistoryNotice] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; title: string } | null>(null);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);

  const todayKey = getTodayDateKey();
  const yesterdayKey = getYesterdayDateKey();

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId]
  );

  const selectedSupervisor = useMemo(
    () => findSupervisorForStudent(selectedStudent, supervisors),
    [selectedStudent, supervisors]
  );

  const studentJournals = useMemo(() => {
    if (!selectedStudentId) return journals;
    return journals.filter((j) => j.studentId === selectedStudentId);
  }, [journals, selectedStudentId]);

  const sameDayJournals = useMemo(() => {
    if (!activityDate) return [];
    return studentJournals.filter((j) => j.activityDate === activityDate);
  }, [studentJournals, activityDate]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFormError(null);
    setCompressing(true);
    try {
      const result = await compressImageFile(file, 1024, 0.75);
      setPhotoDataUrl(result.dataUrl);
      setCompressionInfo(
        `Siap disimpan (${formatBytes(result.originalBytes)} → ${formatBytes(result.compressedBytes)})`
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses foto dokumentasi.');
    } finally {
      setCompressing(false);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const toggleCategory = (cat: JournalCategory) => {
    setSelectedCategories((prev) => {
      if (prev.includes(cat)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== cat);
      }
      return [...prev, cat];
    });
  };

  const resetForm = (preserveDate = false) => {
    setDescription('');
    setPhotoDataUrl('');
    setCompressionInfo('');
    setEditingJournal(null);
    if (!preserveDate) {
      setActivityDate(getTodayDateKey());
    }
    setSelectedCategories([JOURNAL_CATEGORIES[0]]);
  };

  const handleStartEdit = (journal: JournalRecord) => {
    if (journal.status === 'Disetujui') return;
    if (isAdmin) {
      onSelectStudentId(journal.studentId);
    }
    setEditingJournal(journal);
    setActivityDate(journal.activityDate);
    setSelectedCategories(
      journal.categories && journal.categories.length > 0
        ? journal.categories
        : [journal.category]
    );
    setDescription(journal.description);
    setPhotoDataUrl(journal.photoDataUrl);
    setCompressionInfo('Menggunakan foto tersimpan (ketuk untuk ganti jika diperlukan)');
    setFormError(null);
    setFormSuccess(null);
    setHistoryNotice(null);
    setMobilePane('compose');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setHistoryNotice(null);
    setFormError(null);
    try {
      await deleteStudentJournal(deleteTarget.id);
      if (editingJournal?.id === deleteTarget.id) {
        resetForm();
      }
      setHistoryNotice(`Jurnal tanggal ${deleteTarget.activityDate} berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menghapus jurnal.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setHistoryNotice(null);

    if (!selectedStudent) {
      setFormError('Silakan pilih nama mahasiswa terlebih dahulu.');
      return;
    }
    if (!activityDate) {
      setFormError('Pilih tanggal kegiatan terlebih dahulu.');
      return;
    }
    if (selectedCategories.length === 0) {
      setFormError('Pilih minimal 1 kategori kegiatan.');
      return;
    }
    if (description.trim().length < 5) {
      setFormError('Uraian kegiatan minimal 5 karakter.');
      return;
    }
    if (!photoDataUrl) {
      setFormError('Ambil atau unggah 1 foto dokumentasi kegiatan terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingJournal) {
        await updateStudentJournal(editingJournal.id, {
          activityDate,
          category: selectedCategories[0],
          categories: selectedCategories,
          description,
          photoDataUrl,
        });
        setFormSuccess(
          editingJournal.status === 'Revisi'
            ? 'Revisi jurnal berhasil dikirim ulang untuk ditinjau Guru Pamong.'
            : 'Perubahan jurnal kegiatan berhasil disimpan.'
        );
        resetForm(false);
      } else {
        await createJournalRecord({
          student: selectedStudent,
          activityDate,
          category: selectedCategories[0],
          categories: selectedCategories,
          description,
          photoDataUrl,
        });
        setFormSuccess(
          `Jurnal kegiatan (${selectedCategories.join(', ')}) tanggal ${activityDate} tersimpan. Anda dapat langsung menambah kegiatan kategori lain di tanggal yang sama.`
        );
        resetForm(true);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan jurnal kegiatan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-7">
      {/* Header & Identitas Mahasiswa Aktif */}
      <div className="border-b border-sky-200 pb-4 flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            Jurnal Mengajar Harian
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Tulis, edit, dan kelola kegiatan PLP Spatnova langsung dari HP tanpa input PIN ulang
          </p>
        </div>

        {/* Active Student Identity Strip (No PIN needed here) */}
        {isAdmin ? (
          <div className="w-full md:w-80 space-y-1">
            <label htmlFor="journal-admin-student" className="block text-xs font-medium text-slate-600">
              Filter / Tulis untuk Mahasiswa (Mode Admin)
            </label>
            <select
              id="journal-admin-student"
              value={selectedStudentId}
              disabled={Boolean(editingJournal)}
              onChange={(e) => {
                onSelectStudentId(e.target.value);
                setFormError(null);
              }}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
            >
              <option value="">-- Semua / Pilih Mahasiswa --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} — {s.nim}
                </option>
              ))}
            </select>
          </div>
        ) : (
          selectedStudent && (
            <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {selectedStudent.fullName}
                  </p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
                    {selectedStudent.nim} · Pamong:{' '}
                    {selectedSupervisor?.fullName || selectedStudent.supervisorName}
                  </p>
                </div>
              </div>
              {onSwitchStudent && (
                <button
                  type="button"
                  onClick={onSwitchStudent}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0 whitespace-nowrap"
                >
                  Ganti
                </button>
              )}
            </div>
          )
        )}
      </div>

      {/* Mobile View Switcher (< lg): Tulis Jurnal vs Riwayat */}
      <div className="lg:hidden grid grid-cols-2 gap-1.5 p-1 bg-sky-100/80 border border-sky-200/80 rounded-xl">
        <button
          type="button"
          onClick={() => setMobilePane('compose')}
          className={`min-h-[46px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap ${
            mobilePane === 'compose'
              ? 'bg-white text-blue-800 shadow-sm'
              : 'text-sky-900/80 hover:text-sky-950'
          }`}
        >
          <ComposeDuotoneIcon className="w-4 h-4 shrink-0" />
          <span>{editingJournal ? 'Edit Jurnal' : 'Tulis Jurnal'}</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('history')}
          className={`min-h-[46px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap ${
            mobilePane === 'history'
              ? 'bg-white text-blue-800 shadow-sm'
              : 'text-sky-900/80 hover:text-sky-950'
          }`}
        >
          <HistoryDuotoneIcon className="w-4 h-4 shrink-0" />
          <span>Riwayat ({studentJournals.length})</span>
        </button>
      </div>

      {/* Desktop 2-Column Layout / Mobile Pane View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Compose / Edit Jurnal */}
        <form
          onSubmit={handleSubmit}
          className={`${
            mobilePane === 'compose' ? 'block' : 'hidden lg:block'
          } lg:col-span-5 bg-white border border-sky-200/90 shadow-sm shadow-sky-900/[0.04] rounded-2xl p-4 sm:p-6 space-y-5`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-sky-100 pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <BookOpen className="w-5 h-5 text-sky-600 shrink-0" />
              <h2 className="text-base font-bold text-slate-900 truncate">
                {editingJournal
                  ? editingJournal.status === 'Revisi'
                    ? 'Perbaiki Jurnal (Revisi)'
                    : 'Edit Jurnal Harian'
                  : 'Tulis Jurnal Baru'}
              </h2>
            </div>
              {editingJournal && (
              <button
                type="button"
                onClick={() => resetForm(false)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0 whitespace-nowrap"
              >
                Batal Edit
              </button>
            )}
          </div>

          {/* Revision / Edit Note Context */}
          {editingJournal && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-1">
              <p className="font-semibold">
                {editingJournal.status === 'Revisi'
                  ? 'Catatan Revisi Guru Pamong:'
                  : `Mengedit entri tanggal ${editingJournal.activityDate}`}
              </p>
              <p className="leading-relaxed text-amber-900">
                {editingJournal.feedbackNote ||
                  'Anda dapat mengubah tanggal, kategori, uraian, atau foto dokumentasi sebelum jurnal disetujui.'}
              </p>
            </div>
          )}

          {/* Tanggal Kegiatan + Quick Tap Presets */}
          <div className="space-y-2">
            <label htmlFor="journal-date" className="block text-sm font-medium text-slate-700">
              Tanggal Kegiatan
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="journal-date"
                type="date"
                value={activityDate}
                onChange={(e) => setActivityDate(e.target.value)}
                className="flex-1 min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-base font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="grid grid-cols-2 gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActivityDate(todayKey)}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                    activityDate === todayKey
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Hari Ini
                </button>
                <button
                  type="button"
                  onClick={() => setActivityDate(yesterdayKey)}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                    activityDate === yesterdayKey
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Kemarin
                </button>
              </div>
            </div>
            {sameDayJournals.length > 0 && (
              <p className="text-xs text-blue-800 bg-blue-50/80 border border-blue-200/80 rounded-lg px-3 py-1.5">
                Tercatat pada <span className="font-mono font-semibold">{activityDate}</span>:{' '}
                <strong className="font-mono tabular-nums">{sameDayJournals.length}</strong> entri (
                {sameDayJournals
                  .map((j) =>
                    j.categories && j.categories.length > 0
                      ? j.categories.join(', ')
                      : j.category
                  )
                  .join(' · ')}
                ). Anda bisa menambahkan kategori kegiatan lain di tanggal yang sama.
              </p>
            )}
          </div>

          {/* Kategori Kegiatan (Multi-Select Touch-Friendly Grid) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-sm font-medium text-slate-700">
                Kategori Kegiatan (Bisa Pilih Lebih dari 1)
              </label>
              <span className="text-xs font-mono tabular-nums text-blue-700 font-semibold">
                {selectedCategories.length} dipilih
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {JOURNAL_CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs sm:text-sm font-medium transition-colors flex items-center justify-between gap-2 ${
                      active
                        ? 'border-blue-600 bg-gradient-to-r from-blue-600 to-sky-600 text-white font-semibold shadow-xs'
                        : 'border-sky-200/80 bg-sky-50/50 text-slate-800 hover:bg-sky-100/70'
                    }`}
                  >
                    <span className="leading-snug">{cat}</span>
                    {active && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Uraian Kegiatan */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="journal-description" className="block text-sm font-medium text-slate-700">
                Uraian Kegiatan Mengajar / PLP
              </label>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {description.length}/3000
              </span>
            </div>
            <textarea
              id="journal-description"
              rows={5}
              maxLength={3000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tuliskan materi yang diajarkan, kelas/sasaran, metode pembelajaran, serta catatan hasil kegiatan..."
              className="w-full min-h-[140px] px-3.5 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Upload 1 Foto Dokumentasi (HP Camera + Galeri friendly) */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">
              Foto Dokumentasi Kegiatan (1 Foto)
            </label>
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoChange}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />

            {!photoDataUrl ? (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={compressing}
                  className="min-h-[96px] border-2 border-dashed border-sky-300 rounded-2xl bg-sky-50/70 hover:bg-sky-100/70 transition-colors flex flex-col items-center justify-center gap-1.5 p-3 text-center"
                >
                  <Camera className="w-6 h-6 text-sky-600" />
                  <span className="text-xs sm:text-sm font-semibold text-sky-900">
                    {compressing ? 'Memproses...' : 'Kamera HP'}
                  </span>
                  <span className="text-[11px] text-slate-500">Foto langsung</span>
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  disabled={compressing}
                  className="min-h-[96px] border-2 border-dashed border-slate-300 rounded-2xl bg-slate-50 hover:bg-slate-100 transition-colors flex flex-col items-center justify-center gap-1.5 p-3 text-center"
                >
                  <ImagePlus className="w-6 h-6 text-slate-700" />
                  <span className="text-xs sm:text-sm font-semibold text-slate-900">
                    {compressing ? 'Memproses...' : 'Pilih Galeri'}
                  </span>
                  <span className="text-[11px] text-slate-500">Kompres otomatis</span>
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex items-start gap-3">
                  <img
                    src={photoDataUrl}
                    alt="Pratinjau foto dokumentasi"
                    referrerPolicy="no-referrer"
                    className="w-24 h-20 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-slate-900">Foto Siap Disimpan</p>
                    <p className="text-xs text-emerald-700 font-mono leading-snug">
                      {compressionInfo}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Kamera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Galeri</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoDataUrl('');
                      setCompressionInfo('');
                    }}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {formError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {formSuccess && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm space-y-2">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formSuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobilePane('history')}
                className="lg:hidden min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold"
              >
                Lihat di Riwayat Jurnal
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || compressing || !selectedStudent}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white text-sm font-semibold shadow-sm shadow-sky-600/20 active:scale-[0.99] disabled:from-slate-300 disabled:to-slate-300 disabled:text-slate-500 disabled:shadow-none transition-all"
          >
            <Send className="w-4 h-4" />
            <span>
              {submitting
                ? 'Menyimpan...'
                : editingJournal
                  ? editingJournal.status === 'Revisi'
                    ? 'Kirim Ulang Revisi'
                    : 'Simpan Perubahan Jurnal'
                  : 'Simpan Jurnal Kegiatan'}
            </span>
          </button>
        </form>

        {/* Riwayat Jurnal Mahasiswa */}
        <section
          className={`${
            mobilePane === 'history' ? 'block' : 'hidden lg:block'
          } lg:col-span-7 space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Riwayat Jurnal {selectedStudent ? `· ${selectedStudent.fullName}` : ''}
              </h2>
              <p className="text-xs text-slate-500">
                Jurnal berstatus Menunggu atau Revisi dapat diedit maupun dihapus sebelum disetujui Pamong
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {studentJournals.length} entri
              </span>
              <button
                type="button"
                onClick={() => setPrintPreviewOpen(true)}
                disabled={studentJournals.length === 0}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                <Printer className="w-4 h-4 text-blue-700" />
                <span>Pratinjau & Cetak</span>
              </button>
            </div>
          </div>

          {historyNotice && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{historyNotice}</span>
            </div>
          )}

          {studentJournals.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-800">Belum ada jurnal tercatat</p>
              <p className="text-xs text-slate-500">
                {selectedStudent
                  ? `Jurnal yang dikirim oleh ${selectedStudent.fullName} akan tampil di sini.`
                  : 'Pilih nama mahasiswa untuk melihat atau menulis riwayat jurnal.'}
              </p>
              <button
                type="button"
                onClick={() => setMobilePane('compose')}
                className="lg:hidden min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 text-white text-xs font-semibold"
              >
                <BookOpen className="w-4 h-4" />
                <span>Tulis Jurnal Pertama</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {studentJournals.map((item) => {
                const isApproved = item.status === 'Disetujui';
                const canModify = !isApproved;
                const statusColor = isApproved
                  ? 'text-emerald-700'
                  : item.status === 'Revisi'
                    ? 'text-red-700'
                    : 'text-amber-700';

                return (
                  <article
                    key={item.id}
                    className={`bg-white border rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 ${
                      editingJournal?.id === item.id ? 'border-blue-600 ring-1 ring-blue-600' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row gap-4">
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxPhoto({
                            url: item.photoDataUrl,
                            title: `${item.studentName} — ${item.activityDate}`,
                          })
                        }
                        className="w-full sm:w-32 h-44 sm:h-28 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <img
                          src={item.photoDataUrl}
                          alt={`Dokumentasi ${item.categories?.length ? item.categories.join(', ') : item.category}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover hover:scale-105 transition-transform"
                        />
                      </button>

                      <div className="flex-1 min-w-0 space-y-2">
                        {/* Zero-pill metadata line */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700 font-medium">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              {item.activityDate}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-700">
                              {item.categories && item.categories.length > 0
                                ? item.categories.join(', ')
                                : item.category}
                            </span>
                            {!selectedStudentId && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.studentName}</span>
                              </>
                            )}
                          </div>

                          <div className={`inline-flex items-center gap-1.5 text-xs font-bold ${statusColor}`}>
                            {isApproved ? (
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                            ) : item.status === 'Revisi' ? (
                              <XCircle className="w-4 h-4 shrink-0" />
                            ) : (
                              <Clock className="w-4 h-4 shrink-0" />
                            )}
                            <span>{item.status}</span>
                          </div>
                        </div>

                        <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                          {item.description}
                        </p>

                        {(item.feedbackNote || item.status === 'Revisi') && (
                          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700">
                            <span className="font-semibold text-slate-900">Catatan Guru Pamong: </span>
                            <span>
                              {item.feedbackNote ||
                                'Silakan perbaiki uraian atau dokumentasi kegiatan.'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Bar: Edit & Hapus sebelum disetujui */}
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      {canModify ? (
                        <>
                          <span className="text-xs text-slate-500">
                            {item.status === 'Revisi'
                              ? 'Perlu perbaikan mahasiswa'
                              : 'Menunggu persetujuan Pamong'}
                          </span>
                          <div className="flex items-center gap-2 w-full sm:w-auto">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(item)}
                              className="flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 text-xs font-semibold hover:bg-blue-100 transition-colors whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>
                                {item.status === 'Revisi' ? 'Perbaiki & Kirim Ulang' : 'Edit Jurnal'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>Jurnal sudah disetujui Guru Pamong (tidak dapat diubah atau dihapus)</span>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Delete Confirmation Modal (Mobile-friendly bottom sheet / dialog) */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 space-y-4 border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-red-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Hapus Jurnal Harian?</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Jurnal tanggal <span className="font-mono font-semibold">{deleteTarget.activityDate}</span> (
                  {deleteTarget.categories && deleteTarget.categories.length > 0
                    ? deleteTarget.categories.join(', ')
                    : deleteTarget.category}
                  ) akan dihapus permanen.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-red-700 text-white text-sm font-semibold hover:bg-red-800 disabled:opacity-60"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Photo Preview Modal */}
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

      <JournalPrintPreviewModal
        isOpen={printPreviewOpen}
        onClose={() => setPrintPreviewOpen(false)}
        journals={studentJournals}
        selectedStudent={selectedStudent}
        schoolProfile={schoolProfile}
        letterheadConfig={letterheadConfig}
        supervisors={supervisors}
      />
    </div>
  );
};
