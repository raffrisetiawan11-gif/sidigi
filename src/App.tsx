import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { LogIn, LogOut, ShieldCheck } from 'lucide-react';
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
  subscribeSchoolProfile,
  subscribeStudents,
  subscribeSupervisors,
} from './lib/portalService';
import {
  DEFAULT_ASSESSMENT_ASPECTS,
  DEFAULT_SCHOOL_PROFILE,
  type AssessmentAspect,
  type AttendanceRecord,
  type JournalRecord,
  type SchoolProfileRecord,
  type StudentRecord,
  type SupervisorRecord,
  type TabId,
} from './types/portal';

const SELECTED_STUDENT_KEY = 'ppl_kkn_selected_student';
const STUDENT_SESSION_KEY = 'plp_spatnova_student_session_v1';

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
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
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
  const [supervisors, setSupervisors] = useState<SupervisorRecord[]>([]);
  const [dataError, setDataError] = useState<Error | null>(null);

  if (dataError) {
    throw dataError;
  }

  useEffect(() => {
    testFirestoreConnection().then((res) => {
      if (!res.ok && res.message) {
        setConnectionWarning(res.message);
      }
    });
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const adminStatus = await checkIsAdminUser(currentUser.email);
        setIsAdmin(adminStatus);
        if (adminStatus) {
          seedDemoStudentsIfNeeded(false).catch(() => {
            // Handled silently if already seeded or non-admin
          });
        }
      } else {
        setIsAdmin(false);
        setStudents([]);
        setStudentsLoaded(false);
        setAttendances([]);
        setJournals([]);
        setSupervisors([]);
        setSupervisorBypass(false);
        setSchoolProfile(DEFAULT_SCHOOL_PROFILE);
        setActiveTab((prev) => (prev === 'master' ? 'absensi' : prev));
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;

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
      unsubSupervisors();
    };
  }, [authReady, uid, isAdmin]);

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
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan akun Google. Pastikan jendela pop-up tidak diblokir.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setVerifiedSession(null);
    setSupervisorBypass(false);
    setManualSwitch(false);
    try {
      window.localStorage.removeItem(STUDENT_SESSION_KEY);
    } catch {
      // ignore
    }
    await signOut(auth);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-blue-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Memuat Portal Digital PLP Spatnova...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
        <header className="bg-white border-b border-slate-200 px-6 h-16 flex items-center">
          <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-8">
            <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
              <PortalEmblemIcon className="w-8 h-8 shrink-0" />
              <span className="font-display text-lg font-bold tracking-tight text-slate-900">
                Portal Digital PLP Spatnova
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-700">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight text-balance">
                Masuk ke Portal Digital PLP Spatnova
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Masuk dengan akun Google, lalu verifikasi identitas mahasiswa satu kali di awal agar langsung bisa mengisi absensi GPS dan menulis jurnal harian dari HP tanpa input PIN ulang.
              </p>
            </div>

            {connectionWarning && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                {connectionWarning}
              </div>
            )}

            {authError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={handleSignIn}
              disabled={authLoading}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 active:scale-[0.99] transition-all disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              <span>{authLoading ? 'Menghubungkan...' : 'Masuk dengan Akun Google'}</span>
            </button>

            <div className="pt-4 border-t border-slate-100 grid grid-cols-3 gap-3 text-center text-xs font-medium text-slate-600">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center mx-auto">
                  <AbsensiDuotoneIcon className="w-5 h-5" />
                </div>
                <p>Absensi GPS</p>
              </div>
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <JurnalDuotoneIcon className="w-5 h-5" />
                </div>
                <p>Jurnal Harian</p>
              </div>
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center mx-auto">
                  <PamongDuotoneIcon className="w-5 h-5" />
                </div>
                <p>Panel Pamong</p>
              </div>
            </div>
          </div>
        </main>

        <footer className="py-4 px-6 text-center text-xs text-slate-500">
          Portal Digital PLP Spatnova · Sinkronisasi Database Sekolah Mitra
        </footer>
      </div>
    );
  }

  const normalizedUserEmail = (user.email || '').trim().toLowerCase();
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

  const shouldShowStudentLoginGate =
    !isAdmin && !verifiedStudent && !(supervisorBypass && activeTab === 'pamong');

  if (shouldShowStudentLoginGate) {
    return (
      <StudentLoginGate
        userEmail={user.email}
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
    <div className="min-h-screen bg-slate-50 flex flex-col pb-20 md:pb-8">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 h-14 md:h-16 flex items-center">
        <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => setActiveTab('absensi')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
          >
            <PortalEmblemIcon className="w-8 h-8 shrink-0" />
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900">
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
                      ? `${tab.activeBorderClass} ${tab.activeTextClass}`
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition-transform duration-150 group-hover:scale-105 ${
                      active ? tab.activeTileClass : tab.idleTileClass
                    }`}
                  >
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary User Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleSignOut}
              title={`Keluar dari ${user.email || 'akun'}`}
              className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline max-w-[140px] truncate">
                {user.displayName || user.email}
              </span>
              <span className="sm:hidden">Keluar</span>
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
            supervisors={supervisors}
            onNavigateToMaster={() => setActiveTab('master')}
          />
        )}

        {activeTab === 'master' && (
          <MasterDataTab
            isAdmin={isAdmin}
            userEmail={user.email}
            schoolProfile={schoolProfile}
            supervisors={supervisors}
            students={students}
            onBackToAttendance={() => setActiveTab('absensi')}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb Zone with Modern Squircle Active Indicator) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90"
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
    </div>
  );
}
