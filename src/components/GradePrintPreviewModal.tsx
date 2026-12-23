import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, FileSpreadsheet, Printer, X } from 'lucide-react';
import {
  exportGradeSummaryPdf,
  exportGradeSummaryXls,
  formatIndonesianDate,
  resolveDefaultSigner,
} from '../lib/gradeExport';
import { findSupervisorForStudent } from '../lib/portalService';
import type {
  AssessmentAspect,
  SchoolProfileRecord,
  StudentGradeSummary,
  SupervisorRecord,
} from '../types/portal';

interface GradePrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  summaries: StudentGradeSummary[];
  aspects: AssessmentAspect[];
  schoolProfile: SchoolProfileRecord;
  supervisors: SupervisorRecord[];
}

export const GradePrintPreviewModal: React.FC<GradePrintPreviewModalProps> = ({
  isOpen,
  onClose,
  summaries,
  aspects,
  schoolProfile,
  supervisors,
}) => {
  const [selectedSignerId, setSelectedSignerId] = useState<string>('');
  const [printDateText, setPrintDateText] = useState<string>(() => formatIndonesianDate());

  useEffect(() => {
    if (!isOpen) return;
    const defaultSigner = resolveDefaultSigner(supervisors);
    setSelectedSignerId(defaultSigner?.id || '');
  }, [isOpen, supervisors]);

  const activeSigner = useMemo(() => {
    if (selectedSignerId) {
      const found = supervisors.find((s) => s.id === selectedSignerId);
      if (found) return found;
    }
    return resolveDefaultSigner(supervisors);
  }, [selectedSignerId, supervisors]);

  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('printing-grade');
    return () => {
      document.body.classList.remove('printing-grade');
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const schoolName = schoolProfile.schoolName || 'Sekolah Mitra PLP Spatnova';
  const schoolCity = schoolProfile.city || 'Jember';
  const principalTitle = schoolProfile.principalTitle || 'Kepala Sekolah';
  const principalName = schoolProfile.principalName || '';
  const principalNip = schoolProfile.principalNip || '';

  const signerRoleLabel = activeSigner?.role || 'Guru Koordinator / Guru Pamong';
  const signerName = activeSigner?.fullName || '';
  const signerNip = activeSigner?.nip || '';

  const modalContent = (
    <div
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm overflow-y-auto print:static print:inset-auto print:bg-white print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Cetak Rekap Penilaian"
    >
      {/* Top Preview Toolbar (Hidden when printing) */}
      <div className="sticky top-0 z-10 bg-white border-b border-sky-200 px-4 sm:px-6 py-3 print:hidden">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold text-slate-900">
              Pratinjau Sebelum Cetak — Rekap Penilaian Akhir
            </h2>
            <span className="text-xs font-mono tabular-nums text-sky-700">
              {summaries.length} mahasiswa
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportGradeSummaryPdf(
                  summaries,
                  aspects,
                  supervisors,
                  schoolProfile,
                  activeSigner,
                  printDateText
                )
              }
              disabled={summaries.length === 0}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 bg-white text-slate-800 text-xs font-semibold hover:bg-sky-50 disabled:opacity-40"
            >
              <FileDown className="w-4 h-4 text-red-700" />
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportGradeSummaryXls(
                  summaries,
                  aspects,
                  supervisors,
                  schoolProfile,
                  activeSigner,
                  printDateText
                )
              }
              disabled={summaries.length === 0}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 bg-white text-slate-800 text-xs font-semibold hover:bg-sky-50 disabled:opacity-40"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Download XLS</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={summaries.length === 0}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white text-xs font-semibold disabled:from-slate-300 disabled:to-slate-300 disabled:text-slate-500"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Rekap</span>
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

        {/* Master Data Signature Selector Bar */}
        <div className="max-w-6xl mx-auto mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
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
                  <option value="">Belum ada data Guru Pamong di Master Data</option>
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
          id="grade-print-sheet"
          className="max-w-[265mm] mx-auto bg-white text-slate-900 rounded-xl shadow-xl border border-slate-200 p-6 sm:p-10 print:shadow-none print:border-none print:rounded-none print:p-0 print:max-w-none"
        >
          {/* Formal Header */}
          <header className="text-center border-b-2 border-slate-900 pb-4 mb-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {schoolName}
              {schoolProfile.npsn ? ` · NPSN ${schoolProfile.npsn}` : ''}
            </p>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
              REKAPITULASI PENILAIAN AKHIR PLP
            </h1>
            {(schoolProfile.address || schoolProfile.phoneEmail) && (
              <p className="text-[11px] text-slate-600 mt-0.5">
                {[schoolProfile.address, schoolProfile.phoneEmail].filter(Boolean).join(' · ')}
              </p>
            )}
          </header>

          {/* Assessment Weight Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 mb-4 pb-3 border-b border-slate-200">
            <p>
              <span className="font-semibold text-slate-900">Komponen & Bobot:</span>{' '}
              {aspects.map((a) => `${a.name} (${a.weight}%)`).join(' + ')}
            </p>
            <p className="font-mono tabular-nums text-slate-600">
              Total Mahasiswa: {summaries.length}
            </p>
          </div>

          {/* Grade Summary Table */}
          {summaries.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-300 rounded-lg text-sm text-slate-500">
              Belum ada data penilaian mahasiswa untuk dicetak.
            </div>
          ) : (
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full border-collapse border border-slate-400 text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-900">
                    <th className="border border-slate-400 py-2 px-2 text-center w-9">No</th>
                    <th className="border border-slate-400 py-2 px-2.5 text-left">NIM</th>
                    <th className="border border-slate-400 py-2 px-2.5 text-left">
                      Mahasiswa & Prodi
                    </th>
                    <th className="border border-slate-400 py-2 px-2.5 text-left">
                      Guru Pamong & NIP
                    </th>
                    <th className="border border-slate-400 py-2 px-2 text-right">Hadir</th>
                    <th className="border border-slate-400 py-2 px-2 text-right">Telat</th>
                    <th className="border border-slate-400 py-2 px-2 text-right">
                      Jurnal Disetujui
                    </th>
                    {aspects.map((asp) => (
                      <th key={asp.id} className="border border-slate-400 py-2 px-2 text-right">
                        {asp.name} ({asp.weight}%)
                      </th>
                    ))}
                    <th className="border border-slate-400 py-2 px-2 text-right">Nilai Akhir</th>
                    <th className="border border-slate-400 py-2 px-2 text-center">Predikat</th>
                  </tr>
                </thead>
                <tbody>
                  {summaries.map((row, index) => {
                    const matchedSup = findSupervisorForStudent(row.student, supervisors);
                    return (
                      <tr key={row.student.id} className="break-inside-avoid align-top">
                        <td className="border border-slate-400 py-2 px-2 text-center font-mono tabular-nums">
                          {index + 1}
                        </td>
                        <td className="border border-slate-400 py-2 px-2.5 font-mono tabular-nums whitespace-nowrap">
                          {row.student.nim}
                        </td>
                        <td className="border border-slate-400 py-2 px-2.5">
                          <p className="font-semibold text-slate-900">{row.student.fullName}</p>
                          <p className="text-[11px] text-slate-600">{row.student.prodiCampus}</p>
                        </td>
                        <td className="border border-slate-400 py-2 px-2.5">
                          <p className="text-slate-900">
                            {matchedSup?.fullName || row.student.supervisorName}
                          </p>
                          {matchedSup?.nip && (
                            <p className="text-[11px] font-mono text-slate-600">
                              NIP. {matchedSup.nip}
                            </p>
                          )}
                        </td>
                        <td className="border border-slate-400 py-2 px-2 text-right font-mono tabular-nums">
                          {row.totalPresent}
                        </td>
                        <td className="border border-slate-400 py-2 px-2 text-right font-mono tabular-nums">
                          {row.totalLate}
                        </td>
                        <td className="border border-slate-400 py-2 px-2 text-right font-mono tabular-nums">
                          {row.approvedJournalCount}
                        </td>
                        {aspects.map((asp) => (
                          <td
                            key={asp.id}
                            className="border border-slate-400 py-2 px-2 text-right font-mono tabular-nums"
                          >
                            {(row.aspectScores[asp.id] ?? 0).toFixed(1)}
                          </td>
                        ))}
                        <td className="border border-slate-400 py-2 px-2 text-right font-mono tabular-nums font-bold">
                          {row.finalScore.toFixed(1)}
                        </td>
                        <td className="border border-slate-400 py-2 px-2 text-center font-bold">
                          {row.letterGrade}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Formal Signature Block: Kepala Sekolah & Guru Koordinator / Guru Pamong */}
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
