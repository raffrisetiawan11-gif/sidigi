import React, { useMemo, useState } from 'react';
import {
  ClipboardCheck,
  KeyRound,
  LogOut,
  Mail,
  Search,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { PortalEmblemIcon } from './ModernMenuIcons';
import { PORTAL_CONFIG } from '../config/portalConfig';
import { hashStudentPin } from '../lib/crypto';
import { findSupervisorForStudent } from '../lib/portalService';
import type {
  SchoolProfileRecord,
  StudentRecord,
  SupervisorRecord,
} from '../types/portal';

interface StudentLoginGateProps {
  userEmail: string | null;
  userName: string | null;
  schoolProfile: SchoolProfileRecord;
  students: StudentRecord[];
  supervisors: SupervisorRecord[];
  studentsLoading: boolean;
  onVerified: (student: StudentRecord) => void;
  onBypassToSupervisor: () => void;
  onSignOut: () => void;
}

export const StudentLoginGate: React.FC<StudentLoginGateProps> = ({
  userEmail,
  userName,
  schoolProfile,
  students,
  supervisors,
  studentsLoading,
  onVerified,
  onBypassToSupervisor,
  onSignOut,
}) => {
  const [loginMode, setLoginMode] = useState<'email' | 'picker'>('email');
  const [emailInput, setEmailInput] = useState<string>(userEmail || '');
  const [emailPin, setEmailPin] = useState<string>('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailIsSupervisorNotice, setEmailIsSupervisorNotice] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [pickedStudentId, setPickedStudentId] = useState('');
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.nim.toLowerCase().includes(q) ||
        s.prodiCampus.toLowerCase().includes(q) ||
        (s.loginEmail || '').toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === pickedStudentId) || null,
    [students, pickedStudentId]
  );

  const selectedSupervisor = useMemo(
    () => findSupervisorForStudent(selectedStudent, supervisors),
    [selectedStudent, supervisors]
  );

  const normalizedUserEmail = (userEmail || '').trim().toLowerCase();
  const matchedByEmailStudent = useMemo(() => {
    if (!normalizedUserEmail) return null;
    return (
      students.find(
        (s) => (s.loginEmail || '').trim().toLowerCase() === normalizedUserEmail
      ) || null
    );
  }, [students, normalizedUserEmail]);

  const handleVerifyByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setEmailIsSupervisorNotice(false);

    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setEmailError('Masukkan alamat email yang valid.');
      return;
    }

    const matchedStudent =
      students.find((s) => (s.loginEmail || '').trim().toLowerCase() === cleanEmail) || null;

    if (!matchedStudent) {
      const isSupervisorEmail =
        cleanEmail === PORTAL_CONFIG.primaryAdminEmail.toLowerCase() ||
        supervisors.some((sup) => (sup.email || '').trim().toLowerCase() === cleanEmail);

      if (isSupervisorEmail) {
        setEmailIsSupervisorNotice(true);
        setEmailError(
          `Email ${cleanEmail} terdaftar sebagai Guru Pamong / Admin. Silakan logout lalu login Google dengan akun tersebut, atau buka Panel Pamong menggunakan PIN Guru.`
        );
      } else {
        setEmailError(
          `Email ${cleanEmail} belum terdaftar pada akun mahasiswa di Master Data. Hubungi Admin/Guru Pamong atau masuk lewat tab "Pilih Nama & PIN".`
        );
      }
      return;
    }

    if (!/^\d{4}$/.test(emailPin.trim())) {
      setEmailError('Masukkan PIN mahasiswa berupa 4 digit angka.');
      return;
    }

    setVerifying(true);
    try {
      const enteredHash = await hashStudentPin(matchedStudent.id, emailPin.trim());
      if (enteredHash !== matchedStudent.pinHash) {
        setEmailError(
          `PIN 4 digit untuk ${matchedStudent.fullName} tidak sesuai. Periksa kembali atau hubungi Guru Pamong.`
        );
        return;
      }
      onVerified(matchedStudent);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Gagal memverifikasi email dan PIN.');
    } finally {
      setVerifying(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedStudent) {
      setErrorMsg('Pilih nama Anda dari daftar mahasiswa terlebih dahulu.');
      return;
    }
    if (!/^\d{4}$/.test(pin.trim())) {
      setErrorMsg('Masukkan PIN mahasiswa berupa 4 digit angka.');
      return;
    }

    setVerifying(true);
    try {
      const enteredHash = await hashStudentPin(selectedStudent.id, pin.trim());
      if (enteredHash !== selectedStudent.pinHash) {
        setErrorMsg('PIN 4 digit tidak sesuai. Silakan periksa kembali atau hubungi Guru Pamong.');
        return;
      }
      onVerified(selectedStudent);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memverifikasi PIN mahasiswa.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-100/80 via-sky-50 to-blue-50 flex flex-col justify-between">
      <header className="bg-gradient-to-r from-blue-600 via-blue-600 to-sky-600 border-b border-sky-400/50 shadow-sm shadow-sky-900/10 px-4 sm:px-6 h-14 sm:h-16 flex items-center">
        <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="p-0.5 rounded-xl bg-white/95 shadow-xs">
              <PortalEmblemIcon className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
            </span>
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white truncate">
              Portal Digital PLP Spatnova
            </span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-white/80 bg-white/95 text-red-700 text-xs font-semibold hover:bg-white shadow-xs whitespace-nowrap shrink-0 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-lg w-full bg-white/95 border border-sky-200 shadow-lg shadow-sky-900/5 rounded-2xl p-5 sm:p-7 space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-700">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Login Awal Mahasiswa · {schoolProfile.schoolName}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight text-balance">
              Verifikasi Identitas Mahasiswa
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Masuk menggunakan email terdaftar & PIN 4 digit, atau pilih nama Anda langsung dari daftar mahasiswa.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs text-slate-500">
              <span className="truncate">
                Akun Google aktif:{' '}
                <span className="font-medium text-sky-900">{userName || userEmail}</span>
                {userEmail && userName ? ` (${userEmail})` : ''}
              </span>
            </div>
          </div>

          {matchedByEmailStudent && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5">
              <div className="flex items-start gap-2.5 text-emerald-950">
                <UserCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <p className="font-bold">
                    Email Terdaftar: {matchedByEmailStudent.fullName}
                  </p>
                  <p className="text-emerald-800 font-mono">
                    NIM {matchedByEmailStudent.nim} · {matchedByEmailStudent.loginEmail}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onVerified(matchedByEmailStudent)}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Masuk Langsung sebagai {matchedByEmailStudent.fullName}</span>
              </button>
            </div>
          )}

          {studentsLoading ? (
            <div className="py-10 text-center space-y-2">
              <div className="w-7 h-7 border-2 border-blue-700 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-medium text-slate-500">Memuat daftar mahasiswa...</p>
            </div>
          ) : students.length === 0 ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm space-y-2">
              <p className="font-semibold">Data mahasiswa belum tersedia</p>
              <p className="text-xs leading-relaxed">
                Admin atau Guru Koordinator belum menambahkan daftar mahasiswa di Master Data. Hubungi koordinator atau masuk sebagai Guru Pamong jika Anda pengajar.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-sky-100/80 rounded-xl border border-sky-200/80">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('email');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    loginMode === 'email'
                      ? 'bg-white text-blue-800 shadow-xs'
                      : 'text-sky-900/75 hover:text-sky-950'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5 text-sky-600" />
                  <span>Masuk via Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('picker');
                    setEmailError(null);
                    setEmailIsSupervisorNotice(false);
                  }}
                  className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    loginMode === 'picker'
                      ? 'bg-white text-blue-800 shadow-xs'
                      : 'text-sky-900/75 hover:text-sky-950'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Pilih Nama & PIN</span>
                </button>
              </div>

              {loginMode === 'email' ? (
                <form onSubmit={handleVerifyByEmail} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="gate-email-input" className="block text-sm font-medium text-slate-700">
                      Email Terdaftar di Master Data
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="gate-email-input"
                        type="email"
                        required
                        value={emailInput}
                        onChange={(e) => {
                          setEmailInput(e.target.value);
                          setEmailError(null);
                          setEmailIsSupervisorNotice(false);
                        }}
                        placeholder="email.mahasiswa@gmail.com"
                        className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="gate-email-pin" className="block text-sm font-medium text-slate-700">
                      PIN Mahasiswa (4 Digit)
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="gate-email-pin"
                        type="password"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={4}
                        value={emailPin}
                        onChange={(e) => {
                          setEmailPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                          setEmailError(null);
                        }}
                        placeholder="••••"
                        className="w-full min-h-[52px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono tracking-[0.45em] text-center text-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  {emailError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium space-y-2">
                      <div className="flex items-start gap-2">
                        <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{emailError}</span>
                      </div>
                      {emailIsSupervisorNotice && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={onSignOut}
                            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Logout & Ganti Akun Google</span>
                          </button>
                          <button
                            type="button"
                            onClick={onBypassToSupervisor}
                            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 bg-white text-red-800 text-xs font-semibold hover:bg-red-50"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            <span>Masuk Panel Pamong</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={verifying || !emailInput.trim() || emailPin.length !== 4}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white text-sm font-semibold shadow-sm shadow-sky-600/20 active:scale-[0.99] disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-500 disabled:shadow-none transition-all"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{verifying ? 'Memverifikasi...' : 'Masuk dengan Email'}</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerify} className="space-y-4">
                  {/* Search & Student List */}
                  <div className="space-y-2">
                    <label htmlFor="gate-student-search" className="block text-sm font-medium text-slate-700">
                      Pilih Nama Mahasiswa
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="gate-student-search"
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama, NIM, atau email..."
                        className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-300 bg-white text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/40">
                      {filteredStudents.length === 0 ? (
                        <p className="p-4 text-xs text-center text-slate-500">
                          Tidak ditemukan mahasiswa yang cocok dengan &ldquo;{searchQuery}&rdquo;.
                        </p>
                      ) : (
                        filteredStudents.map((s) => {
                          const active = pickedStudentId === s.id;
                          const sup = findSupervisorForStudent(s, supervisors);
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setPickedStudentId(s.id);
                                setErrorMsg(null);
                              }}
                              className={`w-full min-h-[54px] px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
                                active
                                  ? 'bg-blue-50 text-blue-950'
                                  : 'bg-white hover:bg-slate-50 text-slate-900'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold truncate">{s.fullName}</p>
                                <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
                                  {s.nim} · Pamong: {sup?.fullName || s.supervisorName}
                                  {s.loginEmail ? ` · ${s.loginEmail}` : ''}
                                </p>
                              </div>
                              <span
                                className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                                  active
                                    ? 'border-blue-700 bg-blue-700 text-white'
                                    : 'border-slate-300 bg-white'
                                }`}
                              >
                                {active && <UserCheck className="w-3 h-3" />}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    {selectedStudent && (
                      <p className="text-xs text-slate-600">
                        Terpilih: <span className="font-semibold text-slate-900">{selectedStudent.fullName}</span> ·{' '}
                        {selectedStudent.prodiCampus} · Pamong{' '}
                        {selectedSupervisor?.fullName || selectedStudent.supervisorName}
                        {selectedSupervisor?.nip ? ` (NIP ${selectedSupervisor.nip})` : ''}
                      </p>
                    )}
                  </div>

                  {/* 4-Digit PIN */}
                  <div className="space-y-1.5">
                    <label htmlFor="gate-student-pin" className="block text-sm font-medium text-slate-700">
                      PIN Mahasiswa (4 Digit)
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="gate-student-pin"
                        type="password"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={4}
                        value={pin}
                        onChange={(e) => {
                          setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                          setErrorMsg(null);
                        }}
                        placeholder="••••"
                        className="w-full min-h-[52px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono tracking-[0.45em] text-center text-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-start gap-2">
                      <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={verifying || !selectedStudent || pin.length !== 4}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white text-sm font-semibold shadow-sm shadow-sky-600/20 active:scale-[0.99] disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-500 disabled:shadow-none transition-all"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{verifying ? 'Memverifikasi PIN...' : 'Masuk ke Portal'}</span>
                  </button>
                </form>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBypassToSupervisor}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-blue-700 hover:bg-slate-50 transition-colors"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Panel Pamong (PIN Guru)</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout dari Aplikasi</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
