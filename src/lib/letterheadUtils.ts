import type { jsPDF } from 'jspdf';
import {
  DEFAULT_LETTERHEAD_CONFIG,
  type LetterheadBorderStyle,
  type LetterheadConfigRecord,
  type SchoolProfileRecord,
} from '../types/portal';

export interface ResolvedLetterhead {
  useOfficialKop: boolean;
  line1: string;
  line2: string;
  schoolLine: string;
  addressLine: string;
  contactLine: string;
  extraLine: string;
  leftLogo: string;
  rightLogo: string;
  showLeftLogo: boolean;
  showRightLogo: boolean;
  borderStyle: LetterheadBorderStyle;
}

export function resolveLetterheadDisplay(
  letterhead?: LetterheadConfigRecord,
  schoolProfile?: SchoolProfileRecord
): ResolvedLetterhead {
  const cfg = letterhead ?? DEFAULT_LETTERHEAD_CONFIG;
  const schoolName = schoolProfile?.schoolName || 'Sekolah Mitra PLP Spatnova';
  const npsn = schoolProfile?.npsn?.trim() || '';
  const address = schoolProfile?.address?.trim() || '';
  const phoneEmail = schoolProfile?.phoneEmail?.trim() || '';

  return {
    useOfficialKop: cfg.enabled !== false,
    line1: cfg.headerLine1.trim(),
    line2: cfg.headerLine2.trim(),
    schoolLine: cfg.headerLine3.trim() || schoolName,
    addressLine: cfg.headerLine4.trim() || address,
    contactLine: cfg.headerLine5.trim() || phoneEmail,
    extraLine: cfg.headerLine6.trim() || (npsn ? `NPSN: ${npsn}` : ''),
    leftLogo: cfg.leftLogoDataUrl || '',
    rightLogo: cfg.rightLogoDataUrl || '',
    showLeftLogo: Boolean(cfg.showLeftLogo && cfg.leftLogoDataUrl),
    showRightLogo: Boolean(cfg.showRightLogo && cfg.rightLogoDataUrl),
    borderStyle: cfg.borderStyle || 'thick_thin',
  };
}

function drawLogoInBox(
  doc: jsPDF,
  dataUrl: string,
  boxX: number,
  boxY: number,
  boxSize: number
): void {
  if (!dataUrl) return;
  try {
    const fmt = dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
    const props = doc.getImageProperties(dataUrl);
    const natW = props.width || 1;
    const natH = props.height || 1;
    const scale = Math.min(boxSize / natW, boxSize / natH);
    const drawW = natW * scale;
    const drawH = natH * scale;
    const offsetX = boxX + (boxSize - drawW) / 2;
    const offsetY = boxY + (boxSize - drawH) / 2;
    doc.addImage(dataUrl, fmt, offsetX, offsetY, drawW, drawH);
  } catch {
    // Ignore malformed logo image so PDF generation remains resilient
  }
}

/**
 * Menggambar kop surat resmi (dengan logo Pemkab kiri, logo Sekolah kanan, dan garis bawah resmi)
 * serta judul dokumen pada jsPDF. Mengembalikan koordinat Y aman untuk mulai konten tabel.
 */
export function drawPdfLetterhead(
  doc: jsPDF,
  documentTitle: string,
  letterhead?: LetterheadConfigRecord,
  schoolProfile?: SchoolProfileRecord
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const centerX = pageWidth / 2;
  const marginX = 14;
  const kop = resolveLetterheadDisplay(letterhead, schoolProfile);

  if (!kop.useOfficialKop) {
    // Fallback compact header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    doc.text(
      (kop.schoolLine + (schoolProfile?.npsn ? ` · NPSN ${schoolProfile.npsn}` : '')).toUpperCase(),
      centerX,
      14,
      { align: 'center' }
    );

    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(documentTitle, centerX, 20.5, { align: 'center' });

    const subLine = [kop.addressLine, kop.contactLine].filter(Boolean).join(' · ');
    if (subLine) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(subLine, centerX, 25.5, { align: 'center' });
    }

    const lineY = subLine ? 28.5 : 24.5;
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.6);
    doc.line(marginX, lineY, pageWidth - marginX, lineY);
    return lineY + 5.5;
  }

  const topY = 9;
  const logoSize = 20;
  const hasAnyLogo = kop.showLeftLogo || kop.showRightLogo;
  const textMaxWidth = hasAnyLogo ? pageWidth - marginX * 2 - 52 : pageWidth - marginX * 2;

  let cursorY = 12.5;
  if (kop.line1) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(kop.line1.toUpperCase(), centerX, cursorY, { align: 'center', maxWidth: textMaxWidth });
    cursorY += 4.3;
  }
  if (kop.line2) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(kop.line2.toUpperCase(), centerX, cursorY, { align: 'center', maxWidth: textMaxWidth });
    cursorY += 4.9;
  }
  if (kop.schoolLine) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(kop.schoolLine.toUpperCase(), centerX, cursorY, {
      align: 'center',
      maxWidth: textMaxWidth,
    });
    cursorY += 4.3;
  }
  if (kop.addressLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(kop.addressLine, centerX, cursorY, { align: 'center', maxWidth: textMaxWidth });
    cursorY += 3.5;
  }
  if (kop.contactLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(51, 65, 85);
    doc.text(kop.contactLine, centerX, cursorY, { align: 'center', maxWidth: textMaxWidth });
    cursorY += 3.4;
  }
  if (kop.extraLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(51, 65, 85);
    doc.text(kop.extraLine, centerX, cursorY, { align: 'center', maxWidth: textMaxWidth });
    cursorY += 3.3;
  }

  const lineY = Math.max(cursorY + 0.5, hasAnyLogo ? topY + logoSize + 2.5 : cursorY + 1);
  const logoTopY = topY + (lineY - 2 - topY - logoSize) / 2;

  if (kop.showLeftLogo) {
    drawLogoInBox(doc, kop.leftLogo, marginX + 2, Math.max(topY, logoTopY), logoSize);
  }
  if (kop.showRightLogo) {
    drawLogoInBox(
      doc,
      kop.rightLogo,
      pageWidth - marginX - 2 - logoSize,
      Math.max(topY, logoTopY),
      logoSize
    );
  }

  // Draw official bottom border rule
  doc.setDrawColor(15, 23, 42);
  if (kop.borderStyle === 'thick_thin') {
    doc.setLineWidth(0.95);
    doc.line(marginX, lineY, pageWidth - marginX, lineY);
    doc.setLineWidth(0.3);
    doc.line(marginX, lineY + 1.3, pageWidth - marginX, lineY + 1.3);
  } else if (kop.borderStyle === 'double') {
    doc.setLineWidth(0.45);
    doc.line(marginX, lineY, pageWidth - marginX, lineY);
    doc.line(marginX, lineY + 1.4, pageWidth - marginX, lineY + 1.4);
  } else {
    doc.setLineWidth(0.6);
    doc.line(marginX, lineY, pageWidth - marginX, lineY);
  }

  // Document title underneath letterhead
  const titleY = lineY + 7.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(documentTitle, centerX, titleY, { align: 'center' });

  return titleY + 5.5;
}
