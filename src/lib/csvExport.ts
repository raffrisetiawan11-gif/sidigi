import {
  DEFAULT_ASSESSMENT_ASPECTS,
  type AssessmentAspect,
  type AttendanceRecord,
  type SchoolProfileRecord,
  type StudentGradeSummary,
  type SupervisorRecord,
} from '../types/portal';
import { findSupervisorForStudent } from './portalService';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  // UTF-8 BOM ensures Microsoft Excel opens Indonesian characters cleanly
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportGradeSummaryCsv(
  summaries: StudentGradeSummary[],
  aspects: AssessmentAspect[] = DEFAULT_ASSESSMENT_ASPECTS,
  supervisors: SupervisorRecord[] = [],
  schoolProfile?: SchoolProfileRecord
): void {
  const today = new Date().toISOString().slice(0, 10);
  const headers = [
    'Sekolah Mitra',
    'Kepala Sekolah',
    'NIP Kepala Sekolah',
    'NIM',
    'Nama Mahasiswa',
    'Prodi / Kampus',
    'Guru Pamong',
    'NIP Guru Pamong',
    'Total Hadir',
    'Total Terlambat',
    'Jurnal Disetujui',
    ...aspects.map((a) => `${a.name} (${a.weight}%)`),
    'Nilai Akhir',
    'Predikat',
  ];

  const rows = summaries.map((s) => {
    const sup = findSupervisorForStudent(s.student, supervisors);
    return [
      schoolProfile?.schoolName || 'Sekolah Mitra PLP Spatnova',
      schoolProfile?.principalName || '-',
      schoolProfile?.principalNip || '-',
      s.student.nim,
      s.student.fullName,
      s.student.prodiCampus,
      sup?.fullName || s.student.supervisorName,
      sup?.nip || '-',
      s.totalPresent,
      s.totalLate,
      s.approvedJournalCount,
      ...aspects.map((a) => (s.aspectScores[a.id] ?? 0).toFixed(1)),
      s.finalScore.toFixed(1),
      s.letterGrade,
    ];
  });

  downloadCsvFile(`rekap-nilai-plp-spatnova-${today}.csv`, headers, rows);
}

export function exportAttendanceLogCsv(attendances: AttendanceRecord[]): void {
  const today = new Date().toISOString().slice(0, 10);
  const headers = [
    'Tanggal',
    'Waktu',
    'NIM',
    'Nama Mahasiswa',
    'Jenis Absen',
    'Status Ketepatan',
    'Jarak GPS (m)',
    'Latitude',
    'Longitude',
    'ID Perangkat',
  ];

  const rows = attendances.map((a) => [
    a.dateKey,
    a.timeLabel,
    a.studentNim,
    a.studentName,
    a.type,
    a.punctualityStatus,
    a.distanceMeters.toFixed(1),
    a.latitude.toFixed(6),
    a.longitude.toFixed(6),
    a.deviceId,
  ]);

  downloadCsvFile(`log-absensi-ppl-kkn-${today}.csv`, headers, rows);
}
