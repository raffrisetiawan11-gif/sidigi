import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AlertTriangle, CheckCircle2, LogIn, LogOut, RotateCcw, ShieldCheck, UserCheck, X } from 'lucide-react';
import { AttendanceTab } from './components/AttendanceTab';
import { JournalTab } from './components/JournalTab';
import { MasterDataTab } from './components/MasterDataTab';
import {
  AbsensiDuotoneIcon,
  JurnalDuotoneIcon,
  MasterDataDuotoneIcon,
  PamongDuotoneIcon,
  PortalEmblemIcon,
} from './components/ModernMenuIcons';
import { StudentLoginGate } from './components/StudentLoginGate';
import { SupervisorTab } from './components/SupervisorTab';
import { auth, googleProvider, testFirestoreConnection } from './lib/firebase';
import {
  checkIsAdminUser,
  seedDemoStudentsIfNeeded,
  subscribeAttendances,
  subscribeGradingConfig,
  subscribeJournals,
  subscribeLetterheadConfig,
  subscribeSchoolProfile,
  subscribeStudents,
  subscribeSupervisors,
} from './lib/portalService';
import {
  DEFAULT_ASSESSMENT_ASPECTS,
  DEFAULT_LETTERHEAD_CONFIG,
  DEFAULT_SCHOOL_PROFILE,
  type AssessmentAspect,
  type AttendanceRecord,
  type JournalRecord,
  type LetterheadConfigRecord,
  type SchoolProfileRecord,
  type StudentRecord,
  type SupervisorRecord,
  type TabId,
} from './types/portal';

const SELECTED_STUDENT_KEY = 'ppl_kkn_selected_student';
const STUDENT_SESSION_KEY = 'plp_spatnova_student_session_v1';
const PAMONG_UNLOCK_KEY = 'ppl_kkn_pamong_unlocked';

function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  if (code === 'auth/popup-blocked') {
    return 'Pop-up login diblokir oleh browser. Izinkan pop-up untuk situs ini atau buka lewat Chrome/Safari lalu coba lagi.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Jendela pemilihan akun Google ditutup sebelum proses masuk selesai. Silakan klik "Masuk dengan Akun Google" lagi.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return host
      ? `Domain aplikasi (${host}) belum terdaftar di Firebase Authorized Domains. Tambahkan domain ini di Firebase Console (Authentication → Settings → Authorized domains).`
      : 'Domain aplikasi belum terdaftar di Firebase Authorized Domains. Hubungi pengelola aplikasi untuk menambahkan domain ini.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi internet bermasalah saat menghubungi layanan login Google. Periksa jaringan Anda lalu coba lagi.';
  }
  if (code === 'auth/user-disabled') {
    return 'Akun Google ini dinonaktifkan oleh administrator Firebase.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Gagal masuk dengan akun Google. Pastikan jendela pop-up tidak diblokir.';
}

interface VerifiedStudentSession {
  uid: string;
  studentId: string;
  pinHash: string;
}

function readStudentSession(): VerifiedStudentSession | null {
  try {
    const raw = window.localStorage.getItem(STUDENT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VerifiedStudentSession>;
    if (
      typeof parsed.uid === 'string' &&
      typeof parsed.studentId === 'string' &&
      typeof parsed.pinHash === 'string'
    ) {
      return { uid: parsed.uid, studentId: parsed.studentId, pinHash: parsed.pinHash };
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [roleReady, setRoleReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [connectionWarning, setConnectionWarning] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>('absensi');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(SELECTED_STUDENT_KEY) || '';
    } catch {
      return '';
    }
  });
  const [verifiedSession, setVerifiedSession] = useState<VerifiedStudentSession | null>(() =>
    readStudentSession()
  );
  const [supervisorBypass, setSupervisorBypass] = useState(false);
  const [manualSwitch, setManualSwitch] = useState(false);

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [journals, setJournals] = useState<JournalRecord[]>([]);
  const [gradingAspects, setGradingAspects] = useState<AssessmentAspect[]>(
    DEFAULT_ASSESSMENT_ASPECTS
  );
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfileRecord>(DEFAULT_SCHOOL_PROFILE);
  const [letterheadConfig, setLetterheadConfig] = useState<LetterheadConfigRecord>(
    DEFAULT_LETTERHEAD_CONFIG
  );
  const [supervisors, setSupervisors] = useState<SupervisorRecord[]>([]);
  const [dataError, setDataError] = useState<Error | null>(null);

  useEffect(() => {
    testFirestoreConnection().then((res) => {
      if (!res.ok && res.message) {
        setConnectionWarning(res.message);
      }
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setDataError(null);
      if (currentUser) {
        setRoleReady(false);
        setUser(currentUser);
        setLogoutNotice(null);
        const resolvedEmail = currentUser.email || currentUser.providerData?.[0]?.email || null;
        const adminStatus = await checkIsAdminUser(resolvedEmail);
        if (cancelled) return;
        setIsAdmin(adminStatus);
        if (adminStatus) {
          seedDemoStudentsIfNeeded(false).catch(() => {
            // Handled silently if already seeded or non-admin
          });
        }
        setRoleReady(true);
      } else {
        setUser(null);
        setIsAdmin(false);
        setRoleReady(true);
        setStudents([]);
        setStudentsLoaded(false);
        setAttendances([]);
        setJournals([]);
        setSupervisors([]);
        setSupervisorBypass(false);
        setSchoolProfile(DEFAULT_SCHOOL_PROFILE);
        setLetterheadConfig(DEFAULT_LETTERHEAD_CONFIG);
        setActiveTab((prev) => (prev === 'master' ? 'absensi' : prev));
      }
      setAuthReady(true);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const uid = user?.uid;
  const emailVerified = Boolean(user?.emailVerified);

  useEffect(() => {
    if (!authReady || !roleReady || !uid || !emailVerified) return;

    setStudentsLoaded(false);
    const unsubStudents = subscribeStudents(
      (list) => {
        setStudents(list);
        setStudentsLoaded(true);
      },
      (err) => setDataError(err)
    );
    const unsubAttendances = subscribeAttendances(
      isAdmin,
      uid,
      (list) => setAttendances(list),
      (err) => setDataError(err)
    );
    const unsubJournals = subscribeJournals(
      isAdmin,
      uid,
      (list) => setJournals(list),
      (err) => setDataError(err)
    );
    const unsubGrading = subscribeGradingConfig(
      (aspects) => setGradingAspects(aspects),
      (err) => setDataError(err)
    );
    const unsubSchoolProfile = subscribeSchoolProfile(
      (profile) => setSchoolProfile(profile),
      (err) => setDataError(err)
    );
    const unsubLetterhead = subscribeLetterheadConfig(
      (config) => setLetterheadConfig(config),
      (err) => setDataError(err)
    );
    const unsubSupervisors = subscribeSupervisors(
      (list) => setSupervisors(list),
      (err) => setDataError(err)
    );

    return () => {
      unsubStudents();
      unsubAttendances();
      unsubJournals();
      unsubGrading();
      unsubSchoolProfile();
      unsubLetterhead();
      unsubSupervisors();
    };
  }, [authReady, roleReady, uid, isAdmin, emailVerified]);

  const handleSelectStudent = (id: string) => {
    setSelectedStudentId(id);
    try {
      window.localStorage.setItem(SELECTED_STUDENT_KEY, id);
    } catch {
      // ignore
    }
  };

  const handleStudentVerified = (student: StudentRecord) => {
    if (!user) return;
    const session: VerifiedStudentSession = {
      uid: user.uid,
      studentId: student.id,
      pinHash: student.pinHash,
    };
    setVerifiedSession(session);
    setSupervisorBypass(false);
    setManualSwitch(false);
    handleSelectStudent(student.id);
    try {
      window.localStorage.setItem(STUDENT_SESSION_KEY, JSON.stringify(session));
    } catch {
      // ignore
    }
  };

  const handleSwitchStudent = () => {
    setVerifiedSession(null);
    setSupervisorBypass(false);
    setManualSwitch(true);
    try {
      window.localStorage.removeItem(STUDENT_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthErrorCode(null);
    setCopiedDomain(false);
    setLogoutNotice(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      setAuthErrorCode(code || null);
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCopyCurrentHost = async () => {
    try {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      if (!host) return;
      await navigator.clipboard.writeText(host);
      setCopiedDomain(true);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    setVerifiedSession(null);
    setSelectedStudentId('');
    setSupervisorBypass(false);
    setManualSwitch(false);
    setLogoutConfirmOpen(false);
    setDataError(null);
    try {
      window.localStorage.removeItem(STUDENT_SESSION_KEY);
      window.localStorage.removeItem(SELECTED_STUDENT_KEY);
      window.sessionStorage.removeItem(PAMONG_UNLOCK_KEY);
    } catch {
      // ignore
    }
    try {
      await signOut(auth);
      setLogoutNotice('Anda telah logout dari aplikasi. Pilih akun Google lain untuk masuk kembali.');
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setSigningOut(false);
    }
  };

  if (!authReady || (user && !roleReady)) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-100/80 via-sky-50 to-blue-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2.5">
          <div className="w-9 h-9 border-[2.5px] border-sky-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-sky-900">
            {user ? 'Memeriksa akses akun...' : 'Memuat Portal Digital PLP Spatnova...'}
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-100/80 via-sky-50 to-blue-50 flex flex-col justify-between">
        <header className="bg-gradient-to-r from-blue-600 via-blue-600 to-sky-600 border-b border-sky-400/50 shadow-sm shadow-sky-900/10 px-6 h-16 flex items-center">
          <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-8">
            <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
              <span className="p-0.5 rounded-xl bg-white/95 shadow-xs">
                <PortalEmblemIcon className="w-8 h-8 shrink-0" />
              </span>
              <span className="font-display text-lg font-bold tracking-tight text-white">
                Portal Digital PLP Spatnova
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-md w-full bg-white/95 border border-sky-200 shadow-lg shadow-sky-900/5 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/25 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight text-balance">
                Masuk ke Portal Digital PLP Spatnova
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Masuk menggunakan akun Google (Gmail / belajar.id). Jika email Anda sudah terdaftar di Master Data, sistem otomatis mengenali peran Admin, Guru Pamong, atau Mahasiswa tanpa input PIN berulang.
              </p>
            </div>

            {logoutNotice && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                <span>{logoutNotice}</span>
              </div>
            )}

            {connectionWarning && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                {connectionWarning}
              </div>
            )}

            {authError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium leading-relaxed space-y-2">
                <p>{authError}</p>
                {authErrorCode === 'auth/unauthorized-domain' && typeof window !== 'undefined' && (
                  <div className="pt-2 border-t border-red-200/80 space-y-2 text-[11px] text-red-900 font-normal">
                    <div className="flex items-center justify-between gap-2 bg-white/90 border border-red-200 rounded-lg px-2.5 py-1.5">
                      <code className="font-mono text-[11px] truncate select-all">
                        {window.location.hostname}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyCurrentHost}
                        className="shrink-0 px-2 py-1 rounded-md bg-red-100 hover:bg-red-200 text-red-900 font-semibold transition-colors"
                      >
                        {copiedDomain ? 'Tersalin' : 'Salin Domain'}
                      </button>
                    </div>
                    <p className="text-red-800">
                      Buka{' '}
                      <a
                        href="https://console.firebase.google.com/project/gen-lang-client-0827063115/authentication/settings"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-semibold hover:text-red-950"
                      >
                        Firebase Console → Authorized Domains
                      </a>{' '}
                      lalu klik <strong>Add domain</strong> dan tempel domain di atas.
                    </p>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleSignIn}
              disabled={authLoading}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white text-sm font-semibold shadow-sm shadow-sky-600/25 active:scale-[0.99] transition-all disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              <span>{authLoading ? 'Menghubungkan...' : 'Masuk dengan Akun Google'}</span>
            </button>

            <div className="pt-4 border-t border-sky-100 grid grid-cols-3 gap-3 text-center text-xs font-medium text-slate-600">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center mx-auto">
                  <AbsensiDuotoneIcon className="w-5 h-5" />
                </div>
                <p>Absensi GPS</p>
              </div>
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                  <JurnalDuotoneIcon className="w-5 h-5" />
                </div>
                <p>Jurnal Harian</p>
              </div>
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto">
                  <PamongDuotoneIcon className="w-5 h-5" />
                </div>
                <p>Panel Pamong</p>
              </div>
            </div>
          </div>
        </main>

        <footer className="py-4 px-6 text-center text-xs text-sky-800/75">
          Portal Digital PLP Spatnova · Sinkronisasi Database Sekolah Mitra
        </footer>
      </div>
    );
  }

  if (!user.emailVerified) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-100/80 via-sky-50 to-blue-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-sky-200 shadow-lg shadow-sky-900/5 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3 text-amber-700">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <h2 className="text-lg font-bold text-slate-900">Email Belum Terverifikasi</h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Akun <span className="font-mono text-slate-900">{user.email}</span> belum terverifikasi. Silakan logout dan masuk menggunakan akun Google yang sudah terverifikasi.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-700 text-white text-sm font-semibold hover:bg-red-800 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{signingOut ? 'Keluar...' : 'Logout & Ganti Akun'}</span>
          </button>
        </div>
      </div>
    );
  }

  if (dataError) {
    let readableErr = dataError.message || 'Terjadi kendala saat memuat data.';
    try {
      const parsed = JSON.parse(dataError.message) as { error?: string; operationType?: string };
      if (parsed?.error) {
        readableErr = `Akses database (${parsed.operationType || 'operasi'}): ${parsed.error}`;
      }
    } catch {
      // keep raw message
    }
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-100/80 via-sky-50 to-blue-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-sky-200 shadow-lg shadow-sky-900/5 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3 text-red-700">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <h2 className="text-lg font-bold text-slate-900">Gagal Memuat Data Portal</h2>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed break-words">{readableErr}</p>
          <p className="text-xs text-slate-500">
            Akun aktif: <span className="font-mono">{user.email}</span>
          </p>
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 text-white text-xs font-semibold hover:from-blue-700 hover:to-sky-700 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout & Ganti Akun</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const normalizedUserEmail = (user.email || user.providerData?.[0]?.email || '')
    .trim()
    .toLowerCase();
  const emailMatchedStudent =
    !isAdmin && !manualSwitch && normalizedUserEmail
      ? students.find(
          (s) => (s.loginEmail || '').trim().toLowerCase() === normalizedUserEmail
        ) || null
      : null;

  const sessionVerifiedStudent =
    !isAdmin &&
    user &&
    verifiedSession &&
    verifiedSession.uid === user.uid
      ? students.find(
          (s) => s.id === verifiedSession.studentId && s.pinHash === verifiedSession.pinHash
        ) || null
      : null;

  const verifiedStudent = sessionVerifiedStudent || emailMatchedStudent;

  if (!isAdmin && !verifiedStudent && !studentsLoaded && !(supervisorBypass && activeTab === 'pamong')) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-100/80 via-sky-50 to-blue-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2.5">
          <div className="w-9 h-9 border-[2.5px] border-sky-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-sky-900">
            Menyinkronkan akun {user.email || ''}...
          </p>
        </div>
      </div>
    );
  }

  const shouldShowStudentLoginGate =
    !isAdmin && !verifiedStudent && !(supervisorBypass && activeTab === 'pamong');

  if (shouldShowStudentLoginGate) {
    return (
      <StudentLoginGate
        userEmail={user.email || user.providerData?.[0]?.email || null}
        userName={user.displayName}
        schoolProfile={schoolProfile}
        students={students}
        supervisors={supervisors}
        studentsLoading={!studentsLoaded}
        onVerified={handleStudentVerified}
        onBypassToSupervisor={() => {
          setSupervisorBypass(true);
          setActiveTab('pamong');
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  const effectiveStudentId = isAdmin ? selectedStudentId : verifiedStudent?.id || '';
  const pinVerifiedInSession = isAdmin || Boolean(verifiedStudent);

  const navItems: {
    id: TabId;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    idleTileClass: string;
    activeTileClass: string;
    activeBorderClass: string;
    activeTextClass: string;
    mobileActivePillClass: string;
  }[] = [
    {
      id: 'absensi',
      label: 'Absensi Wajah & GPS',
      shortLabel: 'Absensi',
      icon: <AbsensiDuotoneIcon className="w-[18px] h-[18px]" />,
      idleTileClass: 'bg-blue-50 text-blue-600 group-hover:bg-blue-100/80',
      activeTileClass: 'bg-gradient-to-br from-blue-600 to-cyan-600 text-white shadow-sm',
      activeBorderClass: 'border-blue-600',
      activeTextClass: 'text-blue-900',
      mobileActivePillClass: 'bg-gradient-to-br from-blue-600 to-cyan-600 text-white shadow-sm',
    },
    {
      id: 'jurnal',
      label: 'Jurnal Kegiatan',
      shortLabel: 'Jurnal',
      icon: <JurnalDuotoneIcon className="w-[18px] h-[18px]" />,
      idleTileClass: 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100/80',
      activeTileClass: 'bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm',
      activeBorderClass: 'border-emerald-600',
      activeTextClass: 'text-emerald-900',
      mobileActivePillClass: 'bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm',
    },
    {
      id: 'pamong',
      label: 'Panel Pamong',
      shortLabel: 'Pamong',
      icon: <PamongDuotoneIcon className="w-[18px] h-[18px]" />,
      idleTileClass: 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100/80',
      activeTileClass: 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm',
      activeBorderClass: 'border-indigo-600',
      activeTextClass: 'text-indigo-900',
      mobileActivePillClass: 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm',
    },
    ...(isAdmin
      ? [
          {
            id: 'master' as TabId,
            label: 'Master Data',
            shortLabel: 'Master',
            icon: <MasterDataDuotoneIcon className="w-[18px] h-[18px]" />,
            idleTileClass: 'bg-amber-50 text-amber-600 group-hover:bg-amber-100/80',
            activeTileClass: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm',
            activeBorderClass: 'border-amber-600',
            activeTextClass: 'text-amber-900',
            mobileActivePillClass: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm',
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-100/70 via-sky-50/90 to-blue-50/60 flex flex-col pb-20 md:pb-8">
      {/* Clean 3-Zone Bright Blue Top Bar */}
      <header className="sticky top-0 z-30 bg-gradient-to-r from-blue-600 via-blue-600 to-sky-600 border-b border-sky-400/50 shadow-sm shadow-sky-900/10 px-4 sm:px-6 h-14 md:h-16 flex items-center">
        <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => setActiveTab('absensi')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-lg"
          >
            <span className="p-0.5 rounded-xl bg-white/95 shadow-xs">
              <PortalEmblemIcon className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
            </span>
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white">
              Portal Digital PLP Spatnova
            </span>
          </button>

          {/* Zone 2: Desktop Single-Line Navigation with Modern Duotone Icon Tiles */}
          <nav className="hidden md:flex items-center gap-4 lg:gap-6" aria-label="Navigasi Utama">
            {navItems.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`group h-16 px-1 inline-flex items-center gap-2 text-sm font-semibold border-b-2 transition-all duration-150 whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-white text-white'
                      : 'border-transparent text-sky-100 hover:text-white'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition-transform duration-150 group-hover:scale-105 ${
                      active
                        ? 'bg-white text-blue-600 shadow-sm'
                        : 'bg-white/15 text-white group-hover:bg-white/25'
                    }`}
                  >
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary User Action — Logout */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              title={`Logout dari ${user.email || 'akun'}`}
              className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/80 bg-white/95 text-red-700 text-xs font-semibold hover:bg-white shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {connectionWarning && (
          <div className="mb-6 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
            {connectionWarning}
          </div>
        )}

        {activeTab === 'absensi' && (
          <AttendanceTab
            isAdmin={isAdmin}
            pinVerifiedInSession={pinVerifiedInSession}
            students={students}
            attendances={attendances}
            schoolProfile={schoolProfile}
            supervisors={supervisors}
            selectedStudentId={effectiveStudentId}
            onSelectStudentId={handleSelectStudent}
            onSwitchStudent={!isAdmin ? handleSwitchStudent : undefined}
          />
        )}

        {activeTab === 'jurnal' && (
          <JournalTab
            isAdmin={isAdmin}
            students={students}
            journals={journals}
            schoolProfile={schoolProfile}
            letterheadConfig={letterheadConfig}
            supervisors={supervisors}
            selectedStudentId={effectiveStudentId}
            onSelectStudentId={handleSelectStudent}
            onSwitchStudent={!isAdmin ? handleSwitchStudent : undefined}
          />
        )}

        {activeTab === 'pamong' && (
          <SupervisorTab
            isAdmin={isAdmin}
            userEmail={user.email}
            students={students}
            attendances={attendances}
            journals={journals}
            gradingAspects={gradingAspects}
            schoolProfile={schoolProfile}
            letterheadConfig={letterheadConfig}
            supervisors={supervisors}
            onNavigateToMaster={() => setActiveTab('master')}
          />
        )}

        {activeTab === 'master' && (
          <MasterDataTab
            isAdmin={isAdmin}
            userEmail={user.email}
            schoolProfile={schoolProfile}
            letterheadConfig={letterheadConfig}
            supervisors={supervisors}
            students={students}
            onBackToAttendance={() => setActiveTab('absensi')}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb Zone with Bright Blue Squircle Active Indicator) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-sky-200 shadow-[0_-4px_20px_-6px_rgba(2,132,199,0.16)]"
        aria-label="Navigasi Ponsel"
      >
        <div className={`grid ${isAdmin ? 'grid-cols-4' : 'grid-cols-3'} h-16 px-1.5`}>
          {navItems.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors ${
                  active ? `${tab.activeTextClass} font-bold` : 'text-slate-500 font-medium'
                }`}
              >
                <span
                  className={`w-11 h-7 rounded-xl flex items-center justify-center transition-transform duration-150 ${
                    active ? `${tab.mobileActivePillClass} scale-105` : 'bg-transparent'
                  }`}
                >
                  {tab.icon}
                </span>
                <span className="text-[11px] leading-none whitespace-nowrap">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Account & Logout Modal */}
      {logoutConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-sky-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !signingOut && setLogoutConfirmOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full bg-white rounded-2xl border border-sky-200 shadow-xl shadow-sky-900/15 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 border-b border-sky-100 pb-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-center shrink-0">
                  <LogOut className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900">Keluar / Logout Aplikasi</h2>
                  <p className="text-xs text-slate-500 truncate">{user.email}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => setLogoutConfirmOpen(false)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-sky-50"
                aria-label="Tutup dialog logout"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-sky-50/80 border border-sky-200 text-xs space-y-1">
              <p className="text-sky-800">Sesi Aktif Saat Ini</p>
              <p className="font-semibold text-slate-900">
                {user.displayName || user.email}
              </p>
              <p className="text-slate-600">
                {isAdmin
                  ? 'Peran: Admin / Guru Pamong'
                  : verifiedStudent
                    ? `Mahasiswa: ${verifiedStudent.fullName} (NIM ${verifiedStudent.nim})`
                    : 'Mode Guru Pamong'}
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={signingOut}
                onClick={handleSignOut}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-700 text-white text-xs sm:text-sm font-semibold hover:bg-red-800 disabled:opacity-60 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>{signingOut ? 'Sedang Logout...' : 'Ya, Logout dari Aplikasi'}</span>
              </button>

              {!isAdmin && verifiedStudent && (
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => {
                    setLogoutConfirmOpen(false);
                    handleSwitchStudent();
                  }}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors"
                >
                  <UserCheck className="w-4 h-4 text-blue-700" />
                  <span>Ganti Identitas Mahasiswa (Tanpa Logout Google)</span>
                </button>
              )}

              <button
                type="button"
                disabled={signingOut}
                onClick={() => setLogoutConfirmOpen(false)}
                className="w-full min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
