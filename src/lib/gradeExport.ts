import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  DEFAULT_ASSESSMENT_ASPECTS,
  type AssessmentAspect,
  type LetterheadConfigRecord,
  type SchoolProfileRecord,
  type StudentGradeSummary,
  type SupervisorRecord,
} from '../types/portal';
import { drawPdfLetterhead, resolveLetterheadDisplay } from './letterheadUtils';
import { findSupervisorForStudent } from './portalService';

export function formatIndonesianDate(date: Date = new Date()): string {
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

export function resolveDefaultSigner(supervisors: SupervisorRecord[]): SupervisorRecord | null {
  return (
    supervisors.find((s) => s.role.includes('Koordinator')) ||
    supervisors[0] ||
    null
  );
}

export function exportGradeSummaryXls(
  summaries: StudentGradeSummary[],
  aspects: AssessmentAspect[] = DEFAULT_ASSESSMENT_ASPECTS,
  supervisors: SupervisorRecord[] = [],
  schoolProfile?: SchoolProfileRecord,
  signer?: SupervisorRecord | null,
  printDateText: string = formatIndonesianDate(),
  letterheadConfig?: LetterheadConfigRecord
): void {
  const today = new Date().toISOString().slice(0, 10);
  const kop = resolveLetterheadDisplay(letterheadConfig, schoolProfile);
  const city = schoolProfile?.city || 'Jember';
  const principalTitle = schoolProfile?.principalTitle || 'Kepala Sekolah';
  const principalName = schoolProfile?.principalName || '............................................';
  const principalNip = schoolProfile?.principalNip || '......................................';

  const activeSigner = signer ?? resolveDefaultSigner(supervisors);
  const signerRole = activeSigner?.role || 'Guru Koordinator / Guru Pamong';
  const signerName = activeSigner?.fullName || '............................................';
  const signerNip = activeSigner?.nip || '......................................';

  const formulaText = aspects.map((a) => `${a.name} (${a.weight}%)`).join(' + ');

  const tableHeaders = [
    'No',
    'NIM',
    'Nama Mahasiswa',
    'Prodi / Kampus',
    'Guru Pamong',
    'NIP Guru Pamong',
    'Hadir',
    'Terlambat',
    'Jurnal Disetujui',
    ...aspects.map((a) => `${a.name} (${a.weight}%)`),
    'Nilai Akhir',
    'Predikat',
  ];

  const dataRows = summaries.map((s, idx) => {
    const sup = findSupervisorForStudent(s.student, supervisors);
    return [
      idx + 1,
      s.student.nim,
      s.student.fullName,
      s.student.prodiCampus,
      sup?.fullName || s.student.supervisorName,
      sup?.nip || '-',
      s.totalPresent,
      s.totalLate,
      s.approvedJournalCount,
      ...aspects.map((a) => Number((s.aspectScores[a.id] ?? 0).toFixed(1))),
      Number(s.finalScore.toFixed(1)),
      s.letterGrade,
    ];
  });

  const rightSignCol = Math.max(4, tableHeaders.length - 3);
  const makeSparseRow = (leftVal: string, rightVal: string): string[] => {
    const row = new Array(tableHeaders.length).fill('') as string[];
    row[1] = leftVal;
    row[rightSignCol] = rightVal;
    return row;
  };

  const kopHeaderRows: (string | number)[][] = kop.useOfficialKop
    ? [
        ...(kop.line1 ? [[kop.line1.toUpperCase()]] : []),
        ...(kop.line2 ? [[kop.line2.toUpperCase()]] : []),
        [kop.schoolLine.toUpperCase()],
        ...(kop.addressLine ? [[kop.addressLine]] : []),
        ...([kop.contactLine, kop.extraLine].filter(Boolean).length > 0
          ? [[[kop.contactLine, kop.extraLine].filter(Boolean).join(' · ')]]
          : []),
        [],
        ['REKAPITULASI PENILAIAN AKHIR PLP'],
      ]
    : [
        [kop.schoolLine + (schoolProfile?.npsn ? ` · NPSN ${schoolProfile.npsn}` : '')],
        ['REKAPITULASI PENILAIAN AKHIR PLP'],
        [
          [kop.addressLine, kop.contactLine].filter(Boolean).join(' · ') ||
            'Portal Digital PLP Spatnova',
        ],
      ];

  const aoa: (string | number)[][] = [
    ...kopHeaderRows,
    [`Komponen & Bobot: ${formulaText}`],
    [],
    tableHeaders,
    ...dataRows,
    [],
    makeSparseRow('Mengetahui,', `${city}, ${printDateText}`),
    makeSparseRow(principalTitle, signerRole),
    [],
    [],
    makeSparseRow(principalName, signerName),
    makeSparseRow(`NIP. ${principalNip}`, `NIP. ${signerNip}`),
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = tableHeaders.map((header, idx) => {
    if (idx === 0) return { wch: 5 };
    if (idx === 1) return { wch: 15 };
    if (idx === 2) return { wch: 24 };
    if (idx === 3) return { wch: 30 };
    if (idx === 4) return { wch: 24 };
    if (idx === 5) return { wch: 22 };
    return { wch: Math.max(12, header.length + 3) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Nilai PLP');
  XLSX.writeFile(wb, `rekap-nilai-plp-spatnova-${today}.xls`, { bookType: 'xls' });
}

export function exportGradeSummaryPdf(
  summaries: StudentGradeSummary[],
  aspects: AssessmentAspect[] = DEFAULT_ASSESSMENT_ASPECTS,
  supervisors: SupervisorRecord[] = [],
  schoolProfile?: SchoolProfileRecord,
  signer?: SupervisorRecord | null,
  printDateText: string = formatIndonesianDate(),
  letterheadConfig?: LetterheadConfigRecord
): void {
  const today = new Date().toISOString().slice(0, 10);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const city = schoolProfile?.city || 'Jember';
  const principalTitle = schoolProfile?.principalTitle || 'Kepala Sekolah';
  const principalName = schoolProfile?.principalName?.trim() || '............................................';
  const principalNip = schoolProfile?.principalNip?.trim() || '......................................';

  const activeSigner = signer ?? resolveDefaultSigner(supervisors);
  const signerRole = activeSigner?.role || 'Guru Koordinator / Guru Pamong';
  const signerName = activeSigner?.fullName?.trim() || '............................................';
  const signerNip = activeSigner?.nip?.trim() || '......................................';

  // Formal Header / Kop Surat Resmi
  const contentStartY = drawPdfLetterhead(
    doc,
    'REKAPITULASI PENILAIAN AKHIR PLP',
    letterheadConfig,
    schoolProfile
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const formulaText = aspects.map((a) => `${a.name} (${a.weight}%)`).join(' + ');
  doc.text(`Komponen & Bobot: ${formulaText}`, 14, contentStartY);

  const head = [
    [
      'No',
      'NIM',
      'Nama Mahasiswa',
      'Guru Pamong & NIP',
      'Hadir',
      'Telat',
      'Jurnal\nDisetujui',
      ...aspects.map((a) => `${a.name}\n(${a.weight}%)`),
      'Nilai Akhir',
      'Predikat',
    ],
  ];

  const body = summaries.map((s, idx) => {
    const sup = findSupervisorForStudent(s.student, supervisors);
    const pamongLabel = `${sup?.fullName || s.student.supervisorName}${
      sup?.nip ? `\nNIP. ${sup.nip}` : ''
    }`;
    return [
      String(idx + 1),
      s.student.nim,
      `${s.student.fullName}\n${s.student.prodiCampus}`,
      pamongLabel,
      String(s.totalPresent),
      String(s.totalLate),
      String(s.approvedJournalCount),
      ...aspects.map((a) => (s.aspectScores[a.id] ?? 0).toFixed(1)),
      s.finalScore.toFixed(1),
      s.letterGrade,
    ];
  });

  const columnStyles: Record<number, { halign?: 'left' | 'center' | 'right'; cellWidth?: number }> = {
    0: { halign: 'center', cellWidth: 9 },
    1: { halign: 'left', cellWidth: 22 },
    4: { halign: 'right', cellWidth: 12 },
    5: { halign: 'right', cellWidth: 12 },
    6: { halign: 'right', cellWidth: 17 },
  };
  const aspectStartIdx = 7;
  aspects.forEach((_, i) => {
    columnStyles[aspectStartIdx + i] = { halign: 'right' };
  });
  columnStyles[aspectStartIdx + aspects.length] = { halign: 'right', cellWidth: 18 };
  columnStyles[aspectStartIdx + aspects.length + 1] = { halign: 'center', cellWidth: 17 };

  autoTable(doc, {
    startY: contentStartY + 3,
    head,
    body,
    theme: 'grid',
    margin: { left: 14, right: 14 },
    styles: {
      fontSize: 8,
      cellPadding: 2.4,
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
    columnStyles,
  });

  const tableEndY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? contentStartY + 25;
  let signY = tableEndY + 10;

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

  doc.save(`rekap-nilai-plp-spatnova-${today}.pdf`);
}
