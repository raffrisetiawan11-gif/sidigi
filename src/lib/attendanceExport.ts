import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AttendanceRecord,
  SchoolProfileRecord,
  StudentAttendanceSummary,
  SupervisorRecord,
} from '../types/portal';
import { formatIndonesianDate, resolveDefaultSigner } from './gradeExport';
import { findSupervisorForStudent } from './portalService';

export interface AttendanceExportOptions {
  summaries: StudentAttendanceSummary[];
  records: AttendanceRecord[];
  supervisors?: SupervisorRecord[];
  schoolProfile?: SchoolProfileRecord;
  signer?: SupervisorRecord | null;
  printDateText?: string;
  periodLabel?: string;
  studentScopeLabel?: string;
  includeDetailLog?: boolean;
}

export function formatPunctualityLabel(status: AttendanceRecord['punctualityStatus']): string {
  if (status === 'TL') return 'TL (Terlambat)';
  if (status === 'PSW') return 'PSW (Pulang Sebelum Waktu)';
  return status;
}

export function exportAttendanceRecapPdf({
  summaries,
  records,
  supervisors = [],
  schoolProfile,
  signer,
  printDateText = formatIndonesianDate(),
  periodLabel = 'Semua Tanggal',
  studentScopeLabel = 'Semua Mahasiswa',
  includeDetailLog = true,
}: AttendanceExportOptions): void {
  const today = new Date().toISOString().slice(0, 10);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const centerX = pageWidth / 2;

  const schoolName = schoolProfile?.schoolName || 'Sekolah Mitra PLP Spatnova';
  const city = schoolProfile?.city || 'Jember';
  const principalTitle = schoolProfile?.principalTitle || 'Kepala Sekolah';
  const principalName = schoolProfile?.principalName?.trim() || '............................................';
  const principalNip = schoolProfile?.principalNip?.trim() || '......................................';

  const activeSigner = signer ?? resolveDefaultSigner(supervisors);
  const signerRole = activeSigner?.role || 'Guru Koordinator / Guru Pamong';
  const signerName = activeSigner?.fullName?.trim() || '............................................';
  const signerNip = activeSigner?.nip?.trim() || '......................................';

  // Formal Header / Kop Surat
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(
    (schoolName + (schoolProfile?.npsn ? ` · NPSN ${schoolProfile.npsn}` : '')).toUpperCase(),
    centerX,
    14,
    { align: 'center' }
  );

  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text('REKAPITULASI ABSENSI MAHASISWA PLP', centerX, 20.5, { align: 'center' });

  const subLine = [schoolProfile?.address, schoolProfile?.phoneEmail].filter(Boolean).join(' · ');
  if (subLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(subLine, centerX, 25.5, { align: 'center' });
  }

  const lineY = subLine ? 28.5 : 24.5;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.6);
  doc.line(14, lineY, pageWidth - 14, lineY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Periode: ${periodLabel}   |   Mahasiswa: ${studentScopeLabel}   |   Total Catatan: ${records.length}`,
    14,
    lineY + 5.5
  );

  // Table 1: Rekapitulasi Kehadiran per Mahasiswa
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('A. Rekapitulasi Kehadiran Mahasiswa', 14, lineY + 11.5);

  const summaryHead = [
    [
      'No',
      'NIM',
      'Nama Mahasiswa',
      'Guru Pamong & NIP',
      'Absen Masuk',
      'Tepat Waktu',
      'TL / Telat',
      'Absen Pulang',
      'PSW',
      'Ketepatan (%)',
    ],
  ];

  const summaryBody = summaries.map((row, idx) => {
    const sup = findSupervisorForStudent(row.student, supervisors);
    const pamongLabel = `${sup?.fullName || row.student.supervisorName}${
      sup?.nip ? `\nNIP. ${sup.nip}` : ''
    }`;
    return [
      String(idx + 1),
      row.student.nim,
      `${row.student.fullName}\n${row.student.prodiCampus}`,
      pamongLabel,
      String(row.totalCheckIn),
      String(row.onTimeCount),
      String(row.lateCount),
      String(row.checkOutCount),
      String(row.pswCount),
      `${row.onTimePercent.toFixed(1)}%`,
    ];
  });

  autoTable(doc, {
    startY: lineY + 13.5,
    head: summaryHead,
    body: summaryBody,
    theme: 'grid',
    margin: { left: 14, right: 14 },
    styles: {
      fontSize: 8,
      cellPadding: 2.3,
      textColor: [15, 23, 42],
      lineColor: [148, 163, 184],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 9 },
      1: { halign: 'left', cellWidth: 23 },
      4: { halign: 'right', cellWidth: 18 },
      5: { halign: 'right', cellWidth: 18 },
      6: { halign: 'right', cellWidth: 16 },
      7: { halign: 'right', cellWidth: 19 },
      8: { halign: 'right', cellWidth: 14 },
      9: { halign: 'right', cellWidth: 21 },
    },
  });

  let currentEndY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? lineY + 35;

  // Table 2: Rincian Log Absensi Harian (Optional)
  if (includeDetailLog && records.length > 0) {
    let detailTitleY = currentEndY + 9;
    if (detailTitleY + 24 > pageHeight - 12) {
      doc.addPage();
      detailTitleY = 18;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('B. Rincian Log Absensi Harian', 14, detailTitleY);

    const detailHead = [
      ['No', 'Tanggal', 'Jam', 'NIM', 'Nama Mahasiswa', 'Jenis Absen', 'Status Kedisiplinan', 'Jarak GPS'],
    ];

    const detailBody = records.map((r, idx) => [
      String(idx + 1),
      r.dateKey,
      r.timeLabel,
      r.studentNim,
      r.studentName,
      r.type,
      formatPunctualityLabel(r.punctualityStatus),
      `${r.distanceMeters.toFixed(1)} m`,
    ]);

    autoTable(doc, {
      startY: detailTitleY + 2.5,
      head: detailHead,
      body: detailBody,
      theme: 'grid',
      margin: { left: 14, right: 14 },
      styles: {
        fontSize: 7.8,
        cellPadding: 2,
        textColor: [15, 23, 42],
        lineColor: [148, 163, 184],
        lineWidth: 0.2,
        valign: 'middle',
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        halign: 'center',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        1: { halign: 'center', cellWidth: 24 },
        2: { halign: 'center', cellWidth: 20 },
        3: { halign: 'left', cellWidth: 25 },
        5: { halign: 'left', cellWidth: 27 },
        7: { halign: 'right', cellWidth: 22 },
      },
    });

    currentEndY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? detailTitleY + 25;
  }

  let signY = currentEndY + 10;
  if (signY + 38 > pageHeight - 10) {
    doc.addPage();
    signY = 20;
  }

  const leftSignX = pageWidth * 0.25;
  const rightSignX = pageWidth * 0.75;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text('Mengetahui,', leftSignX, signY, { align: 'center' });
  doc.text(`${city}, ${printDateText}`, rightSignX, signY, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.text(principalTitle, leftSignX, signY + 5, { align: 'center' });
  doc.text(signerRole, rightSignX, signY + 5, { align: 'center' });

  const nameY = signY + 24;
  doc.text(principalName, leftSignX, nameY, { align: 'center' });
  doc.text(signerName, rightSignX, nameY, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`NIP. ${principalNip}`, leftSignX, nameY + 4.5, { align: 'center' });
  doc.text(`NIP. ${signerNip}`, rightSignX, nameY + 4.5, { align: 'center' });

  doc.save(`rekap-absensi-plp-spatnova-${today}.pdf`);
}
