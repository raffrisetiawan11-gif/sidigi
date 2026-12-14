import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { findSupervisorForStudent } from '../lib/portalService';
import type {
  JournalRecord,
  SchoolProfileRecord,
  StudentRecord,
  SupervisorRecord,
} from '../types/portal';

interface JournalPrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  journals: JournalRecord[];
  selectedStudent: StudentRecord | null;
  schoolProfile?: SchoolProfileRecord;
  supervisors?: SupervisorRecord[];
}

function formatIndonesianDate(date: Date = new Date()): string {
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

export const JournalPrintPreviewModal: React.FC<JournalPrintPreviewModalProps> = ({
  isOpen,
  onClose,
  journals,
  selectedStudent,
  schoolProfile,
  supervisors = [],
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved'>('all');
  const [selectedSignerId, setSelectedSignerId] = useState<string>('');
  const [printDateText, setPrintDateText] = useState<string>(() => formatIndonesianDate());

  const studentSupervisor = useMemo(
    () => findSupervisorForStudent(selectedStudent, supervisors),
    [selectedStudent, supervisors]
  );

  // Pick default signer from Master Data supervisors
  useEffect(() => {
    if (!isOpen) return;
    if (studentSupervisor) {
      setSelectedSignerId(studentSupervisor.id);
      return;
    }
    const coordinator =
      supervisors.find((s) => s.role.includes('Koordinator')) || supervisors[0];
    setSelectedSignerId(coordinator?.id || '');
  }, [isOpen, studentSupervisor, supervisors]);

  const activeSigner = useMemo(() => {
    if (selectedSignerId) {
      const found = supervisors.find((s) => s.id === selectedSignerId);
      if (found) return found;
    }
    return studentSupervisor || supervisors.find((s) => s.role.includes('Koordinator')) || supervisors[0] || null;
  }, [selectedSignerId, supervisors, studentSupervisor]);

  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('printing-journal');
    return () => {
      document.body.classList.remove('printing-journal');
    };
  }, [isOpen]);

  const printableJournals = useMemo(() => {
    const list =
      statusFilter === 'approved'
        ? journals.filter((j) => j.status === 'Disetujui')
        : journals;
    return [...list].sort((a, b) => a.activityDate.localeCompare(b.activityDate));
  }, [journals, statusFilter]);

  if (!isOpen) return null;

  const schoolName = schoolProfile?.schoolName || 'Sekolah Mitra PLP Spatnova';
  const schoolCity = schoolProfile?.city || 'Jember';
  const principalTitle = schoolProfile?.principalTitle || 'Kepala Sekolah';
  const principalName = schoolProfile?.principalName || '';
  const principalNip = schoolProfile?.principalNip || '';

  const signerName = activeSigner?.fullName || selectedStudent?.supervisorName || '';
  const signerNip = activeSigner?.nip || '';
  const signerRoleLabel = activeSigner?.role || 'Guru Koordinator / Guru Pamong';

  const modalContent = (
    <div
      className="fixed inset-0 z-50 bg-sky-950/70 backdrop-blur-sm overflow-y-auto print:static print:inset-auto print:bg-white print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Cetak Jurnal Harian"
    >
      {/* Top Preview Toolbar (Hidden when printing) */}
      <div className="sticky top-0 z-10 bg-white border-b border-sky-200 px-4 sm:px-6 py-3 print:hidden">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold text-slate-900">
              Pratinjau Sebelum Cetak — Jurnal Harian
            </h2>
            <span className="text-xs font-mono tabular-nums text-sky-700">
              {printableJournals.length} entri
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-sky-100/80 border border-sky-200/80 rounded-xl">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  statusFilter === 'all'
                    ? 'bg-white text-blue-800 shadow-sm'
                    : 'text-sky-900/80 hover:text-sky-950'
                }`}
              >
                Semua ({journals.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('approved')}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  statusFilter === 'approved'
                    ? 'bg-white text-blue-800 shadow-sm'
                    : 'text-sky-900/80 hover:text-sky-950'
                }`}
              >
                Disetujui ({journals.filter((j) => j.status === 'Disetujui').length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={printableJournals.length === 0}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white text-xs font-semibold disabled:from-slate-300 disabled:to-slate-300 disabled:text-slate-500"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Jurnal</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
              aria-label="Tutup pratinjau cetak"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Master Data Signature Selector Bar (Hidden when printing) */}
        <div className="max-w-5xl mx-auto mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Penandatangan Guru Koordinator / Pamong (Master Data)
              </label>
              <select
                value={activeSigner?.id || ''}
                onChange={(e) => setSelectedSignerId(e.target.value)}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
              >
                {supervisors.length === 0 ? (
                  <option value="">
                    {selectedStudent?.supervisorName || 'Belum ada data Guru Pamong di Master Data'}
                  </option>
                ) : (
                  supervisors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} — {s.role} {s.nip ? `(NIP ${s.nip})` : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Tanggal Cetak ({schoolCity})
              </label>
              <input
                type="text"
                value={printDateText}
                onChange={(e) => setPrintDateText(e.target.value)}
                className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>

          <p className="text-[11px] text-slate-500 sm:text-right shrink-0">
            Kop sekolah, Kepala Sekolah, Guru Pamong, & NIP terintegrasi langsung dari Master Data.
          </p>
        </div>
      </div>

      {/* Printable A4 Preview Sheet */}
      <div className="p-4 sm:p-8 print:p-0">
        <div
          id="journal-print-sheet"
          className="max-w-[210mm] mx-auto bg-white text-slate-900 rounded-xl shadow-xl border border-slate-200 p-6 sm:p-10 print:shadow-none print:border-none print:rounded-none print:p-0 print:max-w-none"
        >
          {/* Formal Header */}
          <header className="text-center border-b-2 border-slate-900 pb-4 mb-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {schoolName}
              {schoolProfile?.npsn ? ` · NPSN ${schoolProfile.npsn}` : ''}
            </p>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
              LAPORAN JURNAL KEGIATAN HARIAN PLP
            </h1>
            {(schoolProfile?.address || schoolProfile?.phoneEmail) && (
              <p className="text-[11px] text-slate-600 mt-0.5">
                {[schoolProfile?.address, schoolProfile?.phoneEmail].filter(Boolean).join(' · ')}
              </p>
            )}
          </header>

          {/* Student Identity Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-xs mb-5 pb-4 border-b border-slate-200">
            {selectedStudent ? (
              <>
                <div className="flex gap-2">
                  <span className="w-28 text-slate-600 shrink-0">Nama Mahasiswa</span>
                  <span className="font-semibold text-slate-900">: {selectedStudent.fullName}</span>
                </div>
                <div className="flex gap-2">
                  <span className="w-28 text-slate-600 shrink-0">NIM</span>
                  <span className="font-mono text-slate-900">: {selectedStudent.nim}</span>
                </div>
                <div className="flex gap-2">
                  <span className="w-28 text-slate-600 shrink-0">Prodi / Kampus</span>
                  <span className="text-slate-900">: {selectedStudent.prodiCampus}</span>
                </div>
                <div className="flex gap-2">
                  <span className="w-28 text-slate-600 shrink-0">Guru Pamong</span>
                  <span className="text-slate-900">
                    : {studentSupervisor?.fullName || selectedStudent.supervisorName}
                    {studentSupervisor?.nip ? ` (NIP ${studentSupervisor.nip})` : ''}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="flex gap-2">
                  <span className="w-28 text-slate-600 shrink-0">Cakupan Data</span>
                  <span className="font-semibold text-slate-900">: Seluruh Mahasiswa Terdaftar</span>
                </div>
                <div className="flex gap-2">
                  <span className="w-28 text-slate-600 shrink-0">Jumlah Entri</span>
                  <span className="font-mono text-slate-900">: {printableJournals.length} kegiatan</span>
                </div>
              </>
            )}
          </div>

          {/* Journal Table */}
          {printableJournals.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-300 rounded-lg text-sm text-slate-500">
              Tidak ada data jurnal untuk dicetak pada filter ini.
            </div>
          ) : (
            <table className="w-full border-collapse border border-slate-400 text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-900">
                  <th className="border border-slate-400 py-2 px-2 text-center w-9">No</th>
                  <th className="border border-slate-400 py-2 px-2.5 text-left w-24">Tanggal</th>
                  <th className="border border-slate-400 py-2 px-2.5 text-left w-36">
                    Kategori{!selectedStudent ? ' / Mahasiswa' : ''}
                  </th>
                  <th className="border border-slate-400 py-2 px-2.5 text-left">Uraian Kegiatan</th>
                  <th className="border border-slate-400 py-2 px-2 text-center w-24">Dokumentasi</th>
                  <th className="border border-slate-400 py-2 px-2 text-center w-24">Status</th>
                </tr>
              </thead>
              <tbody>
                {printableJournals.map((item, index) => (
                  <tr key={item.id} className="break-inside-avoid align-top">
                    <td className="border border-slate-400 py-2 px-2 text-center font-mono tabular-nums">
                      {index + 1}
                    </td>
                    <td className="border border-slate-400 py-2 px-2.5 font-mono tabular-nums whitespace-nowrap">
                      {item.activityDate}
                    </td>
                    <td className="border border-slate-400 py-2 px-2.5">
                      <p className="font-semibold text-slate-900">
                        {item.categories && item.categories.length > 0
                          ? item.categories.join(', ')
                          : item.category}
                      </p>
                      {!selectedStudent && (
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {item.studentName} ({item.studentNim})
                        </p>
                      )}
                    </td>
                    <td className="border border-slate-400 py-2 px-2.5 leading-relaxed whitespace-pre-line">
                      <p>{item.description}</p>
                      {item.feedbackNote && (
                        <p className="mt-1.5 pt-1 border-t border-slate-200 text-[11px] text-slate-600">
                          <span className="font-semibold">Catatan Pamong:</span> {item.feedbackNote}
                        </p>
                      )}
                    </td>
                    <td className="border border-slate-400 py-2 px-2 text-center">
                      <img
                        src={item.photoDataUrl}
                        alt={`Foto ${item.categories && item.categories.length > 0 ? item.categories.join(', ') : item.category}`}
                        referrerPolicy="no-referrer"
                        className="w-20 h-16 object-cover rounded border border-slate-300 mx-auto"
                      />
                    </td>
                    <td className="border border-slate-400 py-2 px-2 text-center">
                      <p className="font-semibold">{item.status}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* Formal Signature Block: Kepala Sekolah & Guru Koordinator / Guru Pamong (100% dari Master Data) */}
          <div className="mt-10 pt-4 grid grid-cols-2 gap-8 text-xs break-inside-avoid">
            {/* Kiri: Kepala Sekolah */}
            <div className="text-center flex flex-col justify-between min-h-[140px]">
              <div>
                <p className="text-slate-700">Mengetahui,</p>
                <p className="font-semibold text-slate-900 mt-0.5">{principalTitle}</p>
              </div>
              <div className="pt-14">
                <p className="font-bold text-slate-900 underline underline-offset-4">
                  {principalName.trim() || '............................................'}
                </p>
                <p className="font-mono text-[11px] text-slate-700 mt-1">
                  NIP. {principalNip.trim() || '......................................'}
                </p>
              </div>
            </div>

            {/* Kanan: Guru Koordinator / Guru Pamong */}
            <div className="text-center flex flex-col justify-between min-h-[140px]">
              <div>
                <p className="text-slate-700">
                  {schoolCity}, {printDateText || formatIndonesianDate()}
                </p>
                <p className="font-semibold text-slate-900 mt-0.5">{signerRoleLabel}</p>
              </div>
              <div className="pt-14">
                <p className="font-bold text-slate-900 underline underline-offset-4">
                  {signerName.trim() || '............................................'}
                </p>
                <p className="font-mono text-[11px] text-slate-700 mt-1">
                  NIP. {signerNip.trim() || '......................................'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
