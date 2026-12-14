import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, Printer, X } from 'lucide-react';
import {
  exportAttendanceRecapPdf,
  formatPunctualityLabel,
} from '../lib/attendanceExport';
import { formatIndonesianDate, resolveDefaultSigner } from '../lib/gradeExport';
import { findSupervisorForStudent } from '../lib/portalService';
import type {
  AttendanceRecord,
  SchoolProfileRecord,
  StudentAttendanceSummary,
  SupervisorRecord,
} from '../types/portal';

interface AttendancePrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  summaries: StudentAttendanceSummary[];
  records: AttendanceRecord[];
  schoolProfile: SchoolProfileRecord;
  supervisors: SupervisorRecord[];
  periodLabel: string;
  studentScopeLabel: string;
}

export const AttendancePrintPreviewModal: React.FC<AttendancePrintPreviewModalProps> = ({
  isOpen,
  onClose,
  summaries,
  records,
  schoolProfile,
  supervisors,
  periodLabel,
  studentScopeLabel,
}) => {
  const [selectedSignerId, setSelectedSignerId] = useState<string>('');
  const [printDateText, setPrintDateText] = useState<string>(() => formatIndonesianDate());
  const [includeDetailLog, setIncludeDetailLog] = useState<boolean>(true);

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
    document.body.classList.add('printing-attendance');
    return () => {
      document.body.classList.remove('printing-attendance');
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

  const hasPrintableData = summaries.length > 0 || records.length > 0;

  const modalContent = (
    <div
      className="fixed inset-0 z-50 bg-sky-950/70 backdrop-blur-sm overflow-y-auto print:static print:inset-auto print:bg-white print:overflow-visible"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Cetak Rekap Absensi"
    >
      {/* Top Preview Toolbar (Hidden when printing) */}
      <div className="sticky top-0 z-10 bg-white border-b border-sky-200 px-4 sm:px-6 py-3 print:hidden">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-bold text-slate-900">
              Pratinjau Sebelum Cetak — Rekapitulasi Absensi
            </h2>
            <span className="text-xs font-mono tabular-nums text-sky-700">
              {summaries.length} mahasiswa · {records.length} catatan
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportAttendanceRecapPdf({
                  summaries,
                  records,
                  supervisors,
                  schoolProfile,
                  signer: activeSigner,
                  printDateText,
                  periodLabel,
                  studentScopeLabel,
                  includeDetailLog,
                })
              }
              disabled={!hasPrintableData}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 bg-white text-slate-800 text-xs font-semibold hover:bg-sky-50 disabled:opacity-40 whitespace-nowrap"
            >
              <FileDown className="w-4 h-4 text-red-700" />
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={!hasPrintableData}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white text-xs font-semibold disabled:from-slate-300 disabled:to-slate-300 disabled:text-slate-500 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Absensi</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
              aria-label="Tutup pratinjau cetak absensi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Signer + Display Mode Controls */}
        <div className="max-w-6xl mx-auto mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Penandatangan Guru Koordinator / Pamong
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

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Cakupan Laporan
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setIncludeDetailLog(true)}
                className={`min-h-[30px] px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  includeDetailLog
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Rekap + Rincian Log
              </button>
              <button
                type="button"
                onClick={() => setIncludeDetailLog(false)}
                className={`min-h-[30px] px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  !includeDetailLog
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Rekap Ringkas Saja
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Printable A4 Sheet */}
      <div className="p-4 sm:p-8 print:p-0">
        <div
          id="attendance-print-sheet"
          className="max-w-[265mm] mx-auto bg-white text-slate-900 rounded-xl shadow-xl border border-slate-200 p-6 sm:p-10 print:shadow-none print:border-none print:rounded-none print:p-0 print:max-w-none"
        >
          {/* Formal Header */}
          <header className="text-center border-b-2 border-slate-900 pb-4 mb-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {schoolName}
              {schoolProfile.npsn ? ` · NPSN ${schoolProfile.npsn}` : ''}
            </p>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
              REKAPITULASI ABSENSI MAHASISWA PLP
            </h1>
            {(schoolProfile.address || schoolProfile.phoneEmail) && (
              <p className="text-[11px] text-slate-600 mt-0.5">
                {[schoolProfile.address, schoolProfile.phoneEmail].filter(Boolean).join(' · ')}
              </p>
            )}
          </header>

          {/* Filter Metadata */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 mb-5 pb-3 border-b border-slate-200">
            <div className="flex flex-wrap items-center gap-4">
              <p>
                <span className="font-semibold text-slate-900">Periode:</span> {periodLabel}
              </p>
              <p>
                <span className="font-semibold text-slate-900">Mahasiswa:</span> {studentScopeLabel}
              </p>
            </div>
            <p className="font-mono tabular-nums text-slate-600">
              Total Catatan: {records.length}
            </p>
          </div>

          {!hasPrintableData ? (
            <div className="py-12 text-center border border-dashed border-slate-300 rounded-lg text-sm text-slate-500">
              Belum ada data absensi untuk dicetak pada rentang filter ini.
            </div>
          ) : (
            <div className="space-y-6">
              {/* Section A: Summary Per Student */}
              <section className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                  A. Rekapitulasi Kehadiran Mahasiswa
                </h2>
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
                        <th className="border border-slate-400 py-2 px-2 text-right">Masuk</th>
                        <th className="border border-slate-400 py-2 px-2 text-right">Tepat Waktu</th>
                        <th className="border border-slate-400 py-2 px-2 text-right">TL / Telat</th>
                        <th className="border border-slate-400 py-2 px-2 text-right">Pulang</th>
                        <th className="border border-slate-400 py-2 px-2 text-right">PSW</th>
                        <th className="border border-slate-400 py-2 px-2 text-right">Ketepatan</th>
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
                              {row.totalCheckIn}
                            </td>
                            <td className="border border-slate-400 py-2 px-2 text-right font-mono tabular-nums">
                              {row.onTimeCount}
                            </td>
                            <td className="border border-slate-400 py-2 px-2 text-right font-mono tabular-nums">
                              {row.lateCount}
                            </td>
                            <td className="border border-slate-400 py-2 px-2 text-right font-mono tabular-nums">
                              {row.checkOutCount}
                            </td>
                            <td className="border border-slate-400 py-2 px-2 text-right font-mono tabular-nums">
                              {row.pswCount}
                            </td>
                            <td className="border border-slate-400 py-2 px-2 text-right font-mono tabular-nums font-bold">
                              {row.onTimePercent.toFixed(1)}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Section B: Detailed Daily Log */}
              {includeDetailLog && records.length > 0 && (
                <section className="space-y-2">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-900">
                    B. Rincian Log Absensi Harian ({records.length} catatan)
                  </h2>
                  <div className="overflow-x-auto print:overflow-visible">
                    <table className="w-full border-collapse border border-slate-400 text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-900">
                          <th className="border border-slate-400 py-1.5 px-2 text-center w-9">No</th>
                          <th className="border border-slate-400 py-1.5 px-2.5 text-center">Tanggal</th>
                          <th className="border border-slate-400 py-1.5 px-2.5 text-center">Jam</th>
                          <th className="border border-slate-400 py-1.5 px-2.5 text-left">NIM</th>
                          <th className="border border-slate-400 py-1.5 px-2.5 text-left">Nama Mahasiswa</th>
                          <th className="border border-slate-400 py-1.5 px-2.5 text-left">Jenis Absen</th>
                          <th className="border border-slate-400 py-1.5 px-2.5 text-left">Status Kedisiplinan</th>
                          <th className="border border-slate-400 py-1.5 px-2.5 text-right">Jarak GPS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {records.map((rec, idx) => (
                          <tr key={rec.id} className="break-inside-avoid">
                            <td className="border border-slate-400 py-1.5 px-2 text-center font-mono tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="border border-slate-400 py-1.5 px-2.5 text-center font-mono tabular-nums whitespace-nowrap">
                              {rec.dateKey}
                            </td>
                            <td className="border border-slate-400 py-1.5 px-2.5 text-center font-mono tabular-nums whitespace-nowrap">
                              {rec.timeLabel}
                            </td>
                            <td className="border border-slate-400 py-1.5 px-2.5 font-mono tabular-nums whitespace-nowrap">
                              {rec.studentNim}
                            </td>
                            <td className="border border-slate-400 py-1.5 px-2.5 font-medium text-slate-900">
                              {rec.studentName}
                            </td>
                            <td className="border border-slate-400 py-1.5 px-2.5 whitespace-nowrap">
                              {rec.type}
                            </td>
                            <td className="border border-slate-400 py-1.5 px-2.5">
                              {formatPunctualityLabel(rec.punctualityStatus)}
                            </td>
                            <td className="border border-slate-400 py-1.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                              {rec.distanceMeters.toFixed(1)} m
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
          )}

          {/* Formal Signature Block */}
          <div className="mt-10 pt-4 grid grid-cols-2 gap-8 text-xs break-inside-avoid">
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
