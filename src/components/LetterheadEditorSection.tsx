import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileText,
  ImagePlus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { OfficialLetterhead } from './OfficialLetterhead';
import { compressLogoFile, formatBytes } from '../lib/imageUtils';
import { saveLetterheadConfig } from '../lib/portalService';
import type {
  LetterheadBorderStyle,
  LetterheadConfigRecord,
  SchoolProfileRecord,
} from '../types/portal';

interface LetterheadEditorSectionProps {
  letterheadConfig: LetterheadConfigRecord;
  schoolProfile: SchoolProfileRecord;
}

const BORDER_OPTIONS: { value: LetterheadBorderStyle; label: string; desc: string }[] = [
  { value: 'thick_thin', label: 'Tebal–Tipis', desc: 'Standar dinas / pemkab' },
  { value: 'double', label: 'Ganda', desc: 'Dua garis sejajar' },
  { value: 'single', label: 'Tunggal', desc: 'Satu garis tegas' },
];

export const LetterheadEditorSection: React.FC<LetterheadEditorSectionProps> = ({
  letterheadConfig,
  schoolProfile,
}) => {
  const [enabled, setEnabled] = useState(letterheadConfig.enabled);
  const [headerLine1, setHeaderLine1] = useState(letterheadConfig.headerLine1);
  const [headerLine2, setHeaderLine2] = useState(letterheadConfig.headerLine2);
  const [headerLine3, setHeaderLine3] = useState(letterheadConfig.headerLine3);
  const [headerLine4, setHeaderLine4] = useState(letterheadConfig.headerLine4);
  const [headerLine5, setHeaderLine5] = useState(letterheadConfig.headerLine5);
  const [headerLine6, setHeaderLine6] = useState(letterheadConfig.headerLine6);
  const [leftLogoDataUrl, setLeftLogoDataUrl] = useState(letterheadConfig.leftLogoDataUrl);
  const [rightLogoDataUrl, setRightLogoDataUrl] = useState(letterheadConfig.rightLogoDataUrl);
  const [showLeftLogo, setShowLeftLogo] = useState(letterheadConfig.showLeftLogo);
  const [showRightLogo, setShowRightLogo] = useState(letterheadConfig.showRightLogo);
  const [borderStyle, setBorderStyle] = useState<LetterheadBorderStyle>(
    letterheadConfig.borderStyle || 'thick_thin'
  );

  const [leftLogoInfo, setLeftLogoInfo] = useState<string>('');
  const [rightLogoInfo, setRightLogoInfo] = useState<string>('');
  const [uploadingSide, setUploadingSide] = useState<'left' | 'right' | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setEnabled(letterheadConfig.enabled);
    setHeaderLine1(letterheadConfig.headerLine1);
    setHeaderLine2(letterheadConfig.headerLine2);
    setHeaderLine3(letterheadConfig.headerLine3);
    setHeaderLine4(letterheadConfig.headerLine4);
    setHeaderLine5(letterheadConfig.headerLine5);
    setHeaderLine6(letterheadConfig.headerLine6);
    setLeftLogoDataUrl(letterheadConfig.leftLogoDataUrl);
    setRightLogoDataUrl(letterheadConfig.rightLogoDataUrl);
    setShowLeftLogo(letterheadConfig.showLeftLogo);
    setShowRightLogo(letterheadConfig.showRightLogo);
    setBorderStyle(letterheadConfig.borderStyle || 'thick_thin');
  }, [letterheadConfig]);

  const draftConfig: LetterheadConfigRecord = {
    ...letterheadConfig,
    enabled,
    headerLine1,
    headerLine2,
    headerLine3,
    headerLine4,
    headerLine5,
    headerLine6,
    leftLogoDataUrl,
    rightLogoDataUrl,
    showLeftLogo,
    showRightLogo,
    borderStyle,
  };

  const handleUploadLogo = async (
    side: 'left' | 'right',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setNotice(null);
    setUploadingSide(side);
    try {
      const result = await compressLogoFile(file);
      const label = `${result.format} · ${formatBytes(result.compressedBytes)} (dari ${formatBytes(
        result.originalBytes
      )})`;
      if (side === 'left') {
        setLeftLogoDataUrl(result.dataUrl);
        setShowLeftLogo(true);
        setLeftLogoInfo(label);
      } else {
        setRightLogoDataUrl(result.dataUrl);
        setShowRightLogo(true);
        setRightLogoInfo(label);
      }
      setNotice({
        type: 'ok',
        text: `${
          side === 'left' ? 'Logo Pemkab (kiri)' : 'Logo Sekolah (kanan)'
        } siap digunakan (${label}). Klik "Simpan Kop Surat Resmi" agar tersimpan permanen.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses file logo.',
      });
    } finally {
      setUploadingSide(null);
    }
  };

  const handleFillFromSchoolProfile = () => {
    const cityUpper = (schoolProfile.city || 'JEMBER').trim().toUpperCase();
    setHeaderLine1(`PEMERINTAH KABUPATEN ${cityUpper}`);
    setHeaderLine2('DINAS PENDIDIKAN');
    setHeaderLine3((schoolProfile.schoolName || '').toUpperCase());
    setHeaderLine4(schoolProfile.address || '');
    setHeaderLine5(schoolProfile.phoneEmail || '');
    setHeaderLine6(schoolProfile.npsn ? `NPSN: ${schoolProfile.npsn}` : '');
    setNotice({
      type: 'ok',
      text: 'Teks kop diisi otomatis dari Profil Sekolah. Sesuaikan jika perlu, lalu klik Simpan.',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSaving(true);
    try {
      await saveLetterheadConfig({
        enabled,
        headerLine1,
        headerLine2,
        headerLine3,
        headerLine4,
        headerLine5,
        headerLine6,
        leftLogoDataUrl,
        rightLogoDataUrl,
        showLeftLogo,
        showRightLogo,
        borderStyle,
      });
      setNotice({
        type: 'ok',
        text: 'Kop surat resmi & logo berhasil disimpan. Otomatis diterapkan pada cetak jurnal, rekap absensi, rekap nilai, dan ekspor PDF.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan kop surat resmi.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Live Preview Card */}
      <div className="bg-white border border-sky-200/90 shadow-sm shadow-sky-900/[0.04] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-3.5">
          <div className="flex items-center gap-2.5">
            <Eye className="w-5 h-5 text-sky-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Pratinjau Kop Surat Resmi</h2>
              <p className="text-xs text-slate-500">
                Tampilan ini akan otomatis dipakai pada cetak & PDF Jurnal Harian, Rekap Absensi, serta Rekap Penilaian.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-semibold text-sky-900">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="w-4 h-4 accent-blue-600 rounded"
            />
            <span>Aktifkan Kop Surat Resmi</span>
          </label>
        </div>

        {/* Simulated White Paper Sheet */}
        <div className="bg-sky-50/70 border border-dashed border-sky-200 rounded-xl p-3 sm:p-5 overflow-x-auto">
          <div className="min-w-[540px] max-w-[210mm] mx-auto bg-white border border-slate-300 shadow-sm rounded-lg px-6 sm:px-8 py-5">
            <OfficialLetterhead
              letterhead={draftConfig}
              schoolProfile={schoolProfile}
              compact
            />
            <div className="text-center pt-1 pb-0.5 space-y-1">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-800">
                CONTOH JUDUL DOKUMEN — REKAPITULASI PENILAIAN AKHIR PLP
              </p>
              <div className="h-2 w-2/3 mx-auto rounded bg-slate-100" />
            </div>
          </div>
        </div>
      </div>

      {/* Logos Upload Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Left Logo: Pemkab */}
        <div className="bg-white border border-sky-200/90 shadow-sm shadow-sky-900/[0.04] rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Logo Pemkab (Sebelah Kiri)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Format PNG transparan atau JPG/WebP. Dikompresi otomatis agar ringan.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={showLeftLogo}
                onChange={(e) => setShowLeftLogo(e.target.checked)}
                className="w-4 h-4 accent-blue-600 rounded"
              />
              <span>Tampil</span>
            </label>
          </div>

          <div className="flex items-center gap-4">
            <div className="w-24 h-24 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center p-2 shrink-0 overflow-hidden">
              {leftLogoDataUrl ? (
                <img
                  src={leftLogoDataUrl}
                  alt="Pratinjau Logo Pemkab"
                  className="max-w-full max-h-full object-contain"
                />
              ) : (
                <div className="text-center text-slate-400">
                  <ImagePlus className="w-7 h-7 mx-auto" />
                  <span className="block text-[10px] mt-1">Belum ada</span>
                </div>
              )}
            </div>

            <div className="space-y-2 flex-1 min-w-0">
              <label className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white text-xs font-semibold cursor-pointer transition-colors w-full sm:w-auto">
                <Upload className="w-4 h-4" />
                <span>
                  {uploadingSide === 'left'
                    ? 'Memproses...'
                    : leftLogoDataUrl
                      ? 'Ganti Logo Pemkab'
                      : 'Upload Logo Pemkab'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleUploadLogo('left', e)}
                  disabled={uploadingSide !== null}
                  className="hidden"
                />
              </label>

              {leftLogoDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setLeftLogoDataUrl('');
                    setLeftLogoInfo('');
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Logo</span>
                </button>
              )}

              {leftLogoInfo ? (
                <p className="text-[11px] font-mono text-sky-700">{leftLogoInfo}</p>
              ) : leftLogoDataUrl ? (
                <p className="text-[11px] font-mono text-slate-500">
                  Tersimpan · {formatBytes(Math.round(leftLogoDataUrl.length * 0.75))}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {/* Right Logo: Sekolah */}
        <div className="bg-white border border-sky-200/90 shadow-sm shadow-sky-900/[0.04] rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Logo Sekolah (Sebelah Kanan)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Dapat diisi logo sekolah mitra atau Tut Wuri Handayani (PNG/JPG/WebP).
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={showRightLogo}
                onChange={(e) => setShowRightLogo(e.target.checked)}
                className="w-4 h-4 accent-blue-600 rounded"
              />
              <span>Tampil</span>
            </label>
          </div>

          <div className="flex items-center gap-4">
            <div className="w-24 h-24 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center p-2 shrink-0 overflow-hidden">
              {rightLogoDataUrl ? (
                <img
                  src={rightLogoDataUrl}
                  alt="Pratinjau Logo Sekolah"
                  className="max-w-full max-h-full object-contain"
                />
              ) : (
                <div className="text-center text-slate-400">
                  <ImagePlus className="w-7 h-7 mx-auto" />
                  <span className="block text-[10px] mt-1">Belum ada</span>
                </div>
              )}
            </div>

            <div className="space-y-2 flex-1 min-w-0">
              <label className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white text-xs font-semibold cursor-pointer transition-colors w-full sm:w-auto">
                <Upload className="w-4 h-4" />
                <span>
                  {uploadingSide === 'right'
                    ? 'Memproses...'
                    : rightLogoDataUrl
                      ? 'Ganti Logo Sekolah'
                      : 'Upload Logo Sekolah'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleUploadLogo('right', e)}
                  disabled={uploadingSide !== null}
                  className="hidden"
                />
              </label>

              {rightLogoDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setRightLogoDataUrl('');
                    setRightLogoInfo('');
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Logo</span>
                </button>
              )}

              {rightLogoInfo ? (
                <p className="text-[11px] font-mono text-sky-700">{rightLogoInfo}</p>
              ) : rightLogoDataUrl ? (
                <p className="text-[11px] font-mono text-slate-500">
                  Tersimpan · {formatBytes(Math.round(rightLogoDataUrl.length * 0.75))}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {/* Text Lines & Border Style Card */}
      <div className="bg-white border border-sky-200/90 shadow-sm shadow-sky-900/[0.04] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-4">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-sky-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Susunan Teks Kop Surat Resmi</h2>
              <p className="text-xs text-slate-500">
                Kosongkan baris sekolah, alamat, atau kontak jika ingin otomatis mengikuti data Profil Sekolah.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleFillFromSchoolProfile}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50 text-sky-800 text-xs font-semibold hover:bg-sky-100"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Isi dari Profil Sekolah</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Baris 1 — Pemerintah Daerah / Instansi Induk
            </label>
            <input
              type="text"
              maxLength={150}
              value={headerLine1}
              onChange={(e) => setHeaderLine1(e.target.value)}
              placeholder="Contoh: PEMERINTAH KABUPATEN JEMBER"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Baris 2 — Dinas / Yayasan
            </label>
            <input
              type="text"
              maxLength={150}
              value={headerLine2}
              onChange={(e) => setHeaderLine2(e.target.value)}
              placeholder="Contoh: DINAS PENDIDIKAN"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Baris 3 — Nama Satuan Pendidikan (Tebal & Besar)
            </label>
            <input
              type="text"
              maxLength={150}
              value={headerLine3}
              onChange={(e) => setHeaderLine3(e.target.value)}
              placeholder={`Otomatis: ${schoolProfile.schoolName}`}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Baris 4 — Alamat Lengkap
            </label>
            <input
              type="text"
              maxLength={240}
              value={headerLine4}
              onChange={(e) => setHeaderLine4(e.target.value)}
              placeholder={
                schoolProfile.address
                  ? `Otomatis: ${schoolProfile.address}`
                  : 'Contoh: Jl. Pendidikan No. 10, Kec. Kaliwates, Kabupaten Jember 68131'
              }
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Baris 5 — Telepon / Email / Kontak
            </label>
            <input
              type="text"
              maxLength={200}
              value={headerLine5}
              onChange={(e) => setHeaderLine5(e.target.value)}
              placeholder={
                schoolProfile.phoneEmail
                  ? `Otomatis: ${schoolProfile.phoneEmail}`
                  : 'Contoh: Telp. (0331) 485123 · Pos-el: info@sekolah.sch.id'
              }
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Baris 6 — Laman / Kode Pos / NPSN (Opsional)
            </label>
            <input
              type="text"
              maxLength={200}
              value={headerLine6}
              onChange={(e) => setHeaderLine6(e.target.value)}
              placeholder={
                schoolProfile.npsn
                  ? `Otomatis: NPSN: ${schoolProfile.npsn}`
                  : 'Contoh: Laman: smpn1jember.sch.id · NPSN: 20523845'
              }
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        {/* Border Style Selector */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <label className="block text-xs font-semibold text-slate-700">
            Gaya Garis Bawah Kop Surat
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {BORDER_OPTIONS.map((opt) => {
              const active = borderStyle === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setBorderStyle(opt.value)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    active
                      ? 'bg-sky-50 border-blue-600 ring-2 ring-blue-600/15'
                      : 'bg-white border-slate-200 hover:border-sky-300'
                  }`}
                >
                  <div className="mb-2 pt-1">
                    {opt.value === 'thick_thin' && (
                      <div className="space-y-[2px]">
                        <div className="h-[3px] bg-slate-900 w-full" />
                        <div className="h-[1px] bg-slate-900 w-full" />
                      </div>
                    )}
                    {opt.value === 'double' && (
                      <div className="space-y-[2.5px]">
                        <div className="h-[1.5px] bg-slate-900 w-full" />
                        <div className="h-[1.5px] bg-slate-900 w-full" />
                      </div>
                    )}
                    {opt.value === 'single' && <div className="h-[2px] bg-slate-900 w-full" />}
                  </div>
                  <p className="text-xs font-bold text-slate-900">{opt.label}</p>
                  <p className="text-[11px] text-slate-500">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {notice && (
          <div
            className={`p-3.5 rounded-xl border text-sm font-medium flex items-start gap-2 ${
              notice.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving || uploadingSide !== null}
            className="min-h-[46px] inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-sm font-semibold hover:from-blue-700 hover:to-sky-700 disabled:from-slate-300 disabled:to-slate-300 disabled:text-slate-500 transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Kop Surat Resmi'}</span>
          </button>
        </div>
      </div>
    </form>
  );
};
