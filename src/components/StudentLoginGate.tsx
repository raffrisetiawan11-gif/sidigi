import React, { useMemo, useState } from 'react';
import {
  ClipboardCheck,
  KeyRound,
  LogOut,
  Search,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { PortalEmblemIcon } from './ModernMenuIcons';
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
        s.prodiCampus.toLowerCase().includes(q)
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
        setVerifying(false);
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
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 h-14 sm:h-16 flex items-center">
        <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <PortalEmblemIcon className="w-8 h-8 shrink-0" />
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
              Portal Digital PLP Spatnova
            </span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-500" />
            <span>Ganti Akun</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-blue-700">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Login Awal Mahasiswa · {schoolProfile.schoolName}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight text-balance">
              Verifikasi Identitas & PIN Mahasiswa
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Pilih nama dan masukkan PIN 4 digit satu kali saja saat masuk. Jika email Google Anda sudah terdaftar di Master Data, Anda dapat langsung masuk dari perangkat mana pun.
            </p>
            <p className="text-xs text-slate-500 pt-0.5 truncate">
              Akun Google: <span className="font-medium text-slate-700">{userName || userEmail}</span>
            </p>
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
            <form onSubmit={handleVerify} className="space-y-4">
              {/* Search & Student List */}
              <div className="space-y-2">
                <label htmlFor="gate-student-search" className="block text-sm font-medium text-slate-700">
                  Pilih Nama Mahasiswa
                </label>
                {students.length > 5 && (
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="gate-student-search"
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama atau NIM..."
                      className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-300 bg-white text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                )}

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
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 active:scale-[0.99] disabled:bg-slate-200 disabled:text-slate-500 transition-all"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{verifying ? 'Memverifikasi PIN...' : 'Masuk ke Portal'}</span>
              </button>
            </form>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-center">
            <button
              type="button"
              onClick={onBypassToSupervisor}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-blue-700 hover:bg-slate-50 transition-colors"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Masuk ke Panel Pamong dengan PIN Guru</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
