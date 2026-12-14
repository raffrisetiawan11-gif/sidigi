import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { CheckInDuotoneIcon, CheckOutDuotoneIcon } from './ModernMenuIcons';
import { PORTAL_CONFIG } from '../config/portalConfig';
import { hashStudentPin } from '../lib/crypto';
import { LiveFaceScannerEngine, type FaceDetectionResult } from '../lib/faceDetector';
import {
  calculateHaversineDistanceMeters,
  evaluatePunctuality,
  formatGeolocationError,
  formatTimeLabel,
  getCurrentPositionResilient,
  getOrCreateBrowserDeviceId,
  getTodayDateKey,
  isCheckInWindowOpen,
  isWithinCheckOutWindow,
} from '../lib/geo';
import { captureSelfieSnapshot } from '../lib/imageUtils';
import { createAttendanceRecord, findSupervisorForStudent } from '../lib/portalService';
import type {
  AttendanceRecord,
  AttendanceType,
  SchoolProfileRecord,
  StudentRecord,
  SupervisorRecord,
} from '../types/portal';

interface AttendanceTabProps {
  isAdmin: boolean;
  pinVerifiedInSession: boolean;
  students: StudentRecord[];
  attendances: AttendanceRecord[];
  schoolProfile: SchoolProfileRecord;
  supervisors: SupervisorRecord[];
  selectedStudentId: string;
  onSelectStudentId: (id: string) => void;
  onSwitchStudent?: () => void;
}

interface GpsState {
  status: 'loading' | 'ready' | 'error';
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  distanceMeters: number | null;
  errorMessage: string | null;
}

const INITIAL_FACE: FaceDetectionResult = {
  faceCount: 0,
  isCenteredInOval: false,
  confidence: 0,
  engine: 'mediapipe',
  message: 'Menyiapkan pemindai wajah...',
  isValid: false,
};

export const AttendanceTab: React.FC<AttendanceTabProps> = ({
  isAdmin,
  pinVerifiedInSession,
  students,
  attendances,
  schoolProfile,
  supervisors,
  selectedStudentId,
  onSelectStudentId,
  onSwitchStudent,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scannerRef = useRef<LiveFaceScannerEngine | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDetectTsRef = useRef<number>(0);

  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'error'>('starting');
  const [cameraError, setCameraError] = useState<string>('');
  const [faceResult, setFaceResult] = useState<FaceDetectionResult>(INITIAL_FACE);

  const [gps, setGps] = useState<GpsState>({
    status: 'loading',
    latitude: null,
    longitude: null,
    accuracy: null,
    distanceMeters: null,
    errorMessage: null,
  });

  const [pin, setPin] = useState('');
  const [attendanceType, setAttendanceType] = useState<AttendanceType>('Absen Masuk');
  const [now, setNow] = useState<Date>(() => new Date());
  const [capturedSelfieUrl, setCapturedSelfieUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<{
    studentName: string;
    type: AttendanceType;
    punctualityStatus: string;
    distanceMeters: number;
    timeLabel: string;
    selfieDataUrl: string;
  } | null>(null);

  const deviceId = useMemo(() => getOrCreateBrowserDeviceId(), []);

  // Live clock every second for accurate cutoff evaluation
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const updateGpsPosition = useCallback(
    (pos: GeolocationPosition) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const dist = calculateHaversineDistanceMeters(
        lat,
        lng,
        schoolProfile.latitude,
        schoolProfile.longitude
      );
      setGps({
        status: 'ready',
        latitude: lat,
        longitude: lng,
        accuracy: Math.round(pos.coords.accuracy),
        distanceMeters: dist,
        errorMessage: null,
      });
    },
    [schoolProfile.latitude, schoolProfile.longitude]
  );

  const handleGpsError = useCallback((err: unknown, preserveExisting: boolean = true) => {
    const msg = formatGeolocationError(err);
    const isPermissionDenied =
      Boolean(err && typeof err === 'object' && 'code' in err && (err as GeolocationPositionError).code === 1);
    setGps((prev) => {
      if (preserveExisting && !isPermissionDenied && prev.latitude !== null && prev.longitude !== null) {
        return { ...prev, status: 'ready', errorMessage: null };
      }
      return {
        ...prev,
        status: 'error',
        errorMessage: msg,
      };
    });
  }, []);

  const refreshGpsOnce = useCallback(async () => {
    if (!('geolocation' in navigator)) {
      setGps({
        status: 'error',
        latitude: null,
        longitude: null,
        accuracy: null,
        distanceMeters: null,
        errorMessage: 'Browser tidak mendukung Geolocation API.',
      });
      return;
    }
    setGps((prev) => ({
      ...prev,
      status: prev.latitude !== null ? 'ready' : 'loading',
      errorMessage: null,
    }));
    try {
      const pos = await getCurrentPositionResilient();
      updateGpsPosition(pos);
    } catch (err) {
      handleGpsError(err, false);
    }
  }, [handleGpsError, updateGpsPosition]);

  // Real-time GPS watch + resilient initial fix
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGps({
        status: 'error',
        latitude: null,
        longitude: null,
        accuracy: null,
        distanceMeters: null,
        errorMessage: 'Browser ini tidak mendukung Geolocation API.',
      });
      return;
    }

    let cancelled = false;
    getCurrentPositionResilient()
      .then((pos) => {
        if (!cancelled) updateGpsPosition(pos);
      })
      .catch((err) => {
        if (!cancelled) handleGpsError(err, true);
      });

    const watchId = navigator.geolocation.watchPosition(
      updateGpsPosition,
      (err) => {
        handleGpsError(err, true);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 5000,
      }
    );

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [handleGpsError, updateGpsPosition]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (scannerRef.current) {
      scannerRef.current.close();
      scannerRef.current = null;
    }
  }, []);

  const startCameraAndScanner = useCallback(async () => {
    stopCamera();
    setCameraState('starting');
    setCameraError('');
    setFaceResult(INITIAL_FACE);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('error');
      setCameraError('Kamera tidak didukung pada browser atau koneksi tidak aman (HTTPS diperlukan).');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }

      const engine = new LiveFaceScannerEngine();
      await engine.init();
      scannerRef.current = engine;
      setCameraState('active');

      const detectLoop = async (ts: number) => {
        const vid = videoRef.current;
        const scanner = scannerRef.current;
        if (!vid || !scanner) return;

        // Throttle detection to ~8-10 FPS for crisp battery-friendly performance on mobile
        if (ts - lastDetectTsRef.current >= 110) {
          lastDetectTsRef.current = ts;
          const result = await scanner.detectFrame(vid, ts);
          setFaceResult(result);
        }

        rafRef.current = requestAnimationFrame(detectLoop);
      };

      rafRef.current = requestAnimationFrame(detectLoop);
    } catch (err) {
      setCameraState('error');
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Izin kamera depan ditolak. Berikan akses kamera di pengaturan browser.'
          : 'Kamera depan tidak dapat diakses. Pastikan perangkat memiliki kamera aktif.';
      setCameraError(msg);
    }
  }, [stopCamera]);

  useEffect(() => {
    startCameraAndScanner();
    return () => {
      stopCamera();
    };
  }, [startCameraAndScanner, stopCamera]);

  const gpsWithinRadius =
    gps.status === 'ready' &&
    gps.distanceMeters !== null &&
    gps.distanceMeters <= schoolProfile.maxRadiusMeters;

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId]
  );

  const selectedSupervisor = useMemo(
    () => findSupervisorForStudent(selectedStudent, supervisors),
    [selectedStudent, supervisors]
  );

  const onTimeLabel = `${String(schoolProfile.onTimeHour).padStart(2, '0')}:${String(
    schoolProfile.onTimeMinute
  ).padStart(2, '0')}`;
  const checkInStartLabel = `${String(PORTAL_CONFIG.checkInStartHour).padStart(2, '0')}:${String(
    PORTAL_CONFIG.checkInStartMinute
  ).padStart(2, '0')}`;
  const checkOutStartLabel = `${String(PORTAL_CONFIG.checkOutStartHour).padStart(2, '0')}:${String(
    PORTAL_CONFIG.checkOutStartMinute
  ).padStart(2, '0')}`;
  const checkOutEndLabel = `${String(PORTAL_CONFIG.checkOutEndHour).padStart(2, '0')}:${String(
    PORTAL_CONFIG.checkOutEndMinute
  ).padStart(2, '0')}`;

  const checkInOpen = isCheckInWindowOpen(now);
  const checkOutInWindow = isWithinCheckOutWindow(now);
  const timeAllowedForType = attendanceType === 'Absen Pulang' || checkInOpen;

  const livePunctuality = evaluatePunctuality(
    attendanceType,
    now,
    schoolProfile.onTimeHour,
    schoolProfile.onTimeMinute
  );
  const needsManualPin = !pinVerifiedInSession;

  const faceReady = Boolean(capturedSelfieUrl) || (cameraState === 'active' && faceResult.isValid);

  const handleCaptureSelfieNow = () => {
    if (!videoRef.current || cameraState !== 'active') return;
    setFormError(null);
    const snap = captureSelfieSnapshot(videoRef.current);
    setCapturedSelfieUrl(snap);
  };

  const canSubmit =
    gpsWithinRadius &&
    cameraState === 'active' &&
    faceReady &&
    Boolean(selectedStudent) &&
    timeAllowedForType &&
    (!needsManualPin || pin.trim().length === 4) &&
    !submitting;

  const handleSubmitAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedStudent) {
      setFormError('Silakan pilih nama mahasiswa terlebih dahulu.');
      return;
    }
    if (!gpsWithinRadius || gps.distanceMeters === null || gps.latitude === null || gps.longitude === null) {
      setFormError(
        `Posisi GPS belum berada dalam radius maksimal ${schoolProfile.maxRadiusMeters} meter dari sekolah.`
      );
      return;
    }
    if (cameraState !== 'active' || !faceReady || !videoRef.current) {
      setFormError('Arahkan wajah ke kamera atau ketuk Ambil Foto Wajah terlebih dahulu.');
      return;
    }
    if (needsManualPin && !/^\d{4}$/.test(pin.trim())) {
      setFormError('Masukkan PIN mahasiswa berupa 4 digit angka.');
      return;
    }

    setSubmitting(true);
    try {
      if (needsManualPin) {
        const enteredHash = await hashStudentPin(selectedStudent.id, pin.trim());
        if (enteredHash !== selectedStudent.pinHash) {
          setFormError('PIN 4 digit tidak sesuai untuk mahasiswa yang dipilih.');
          setSubmitting(false);
          return;
        }
      }

      const submitTime = new Date();
      if (attendanceType === 'Absen Masuk' && !isCheckInWindowOpen(submitTime)) {
        setFormError(`Absen Masuk dibuka mulai pukul ${checkInStartLabel} WIB.`);
        setSubmitting(false);
        return;
      }
      const selfieDataUrl = capturedSelfieUrl || captureSelfieSnapshot(videoRef.current);
      const punctualityStatus = evaluatePunctuality(
        attendanceType,
        submitTime,
        schoolProfile.onTimeHour,
        schoolProfile.onTimeMinute
      );
      const dateKey = getTodayDateKey(submitTime);
      const timeLabel = formatTimeLabel(submitTime);

      await createAttendanceRecord({
        student: selectedStudent,
        type: attendanceType,
        punctualityStatus,
        distanceMeters: gps.distanceMeters,
        latitude: gps.latitude,
        longitude: gps.longitude,
        faceConfidence: capturedSelfieUrl ? Math.max(0.88, faceResult.confidence) : faceResult.confidence,
        deviceId,
        selfieDataUrl,
        dateKey,
        timeLabel,
      });

      setLastSubmitted({
        studentName: selectedStudent.fullName,
        type: attendanceType,
        punctualityStatus,
        distanceMeters: gps.distanceMeters,
        timeLabel: `${dateKey} · ${timeLabel}`,
        selfieDataUrl,
      });
      setCapturedSelfieUrl(null);
      setPin('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan absensi.');
    } finally {
      setSubmitting(false);
    }
  };

  const recentRecords = useMemo(() => {
    if (!selectedStudentId) return attendances.slice(0, 6);
    const filtered = attendances.filter((a) => a.studentId === selectedStudentId);
    return (filtered.length > 0 ? filtered : attendances).slice(0, 6);
  }, [attendances, selectedStudentId]);

  return (
    <div className="space-y-8">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-sky-200 pb-5">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight text-balance">
            Absensi Wajah & Validasi GPS
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {schoolProfile.schoolName} · Radius maksimal {schoolProfile.maxRadiusMeters} m · Masuk{' '}
            {checkInStartLabel}–{onTimeLabel} (&gt; TL) · Pulang {checkOutStartLabel}–{checkOutEndLabel} (&lt; PSW)
          </p>
        </div>

        {/* Real-time GPS Status Badge (Paired icon + text, never hue-only) */}
        <div className="flex flex-wrap items-center gap-3">
          {gps.status === 'loading' && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-100/80 border border-sky-200 text-sky-900 text-sm font-medium">
              <RefreshCw className="w-4 h-4 animate-spin text-sky-600" />
              <span>Mencari titik GPS...</span>
            </div>
          )}
          {gps.status === 'ready' && gps.distanceMeters !== null && (
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-semibold tabular-nums ${
                gpsWithinRadius
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {gpsWithinRadius ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0 text-red-700" />
              )}
              <span>
                {gpsWithinRadius ? 'Dalam Radius Sekolah' : 'Di Luar Radius'} ·{' '}
                {gps.distanceMeters.toFixed(1)} m
              </span>
            </div>
          )}
          {gps.status === 'error' && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold">
              <XCircle className="w-4 h-4 shrink-0" />
              <span>GPS Tidak Aktif</span>
            </div>
          )}

          <button
            type="button"
            onClick={refreshGpsOnce}
            className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-sky-200 bg-white text-sky-900 text-sm font-semibold hover:bg-sky-50 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 shadow-xs"
          >
            <MapPin className="w-4 h-4 text-sky-600" />
            <span>Perbarui GPS</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Interactive Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Live Camera & Face Oval Scanner */}
        <div className="lg:col-span-7 bg-white border border-sky-200/90 shadow-sm shadow-sky-900/[0.04] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ScanFace className="w-5 h-5 text-sky-600" />
              <h2 className="text-base font-bold text-slate-900">Foto Wajah Langsung (HP Friendly)</h2>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {capturedSelfieUrl
                ? 'Foto Siap'
                : faceResult.engine === 'mediapipe'
                  ? 'Auto Face ID'
                  : faceResult.engine === 'browser-native'
                    ? 'Deteksi Cepat HP'
                    : 'Mode Cepat Kamera'}
            </span>
          </div>

          {/* Live Video Stage */}
          <div className="relative w-full aspect-[4/3] sm:aspect-[16/11] bg-slate-900 rounded-xl overflow-hidden flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover -scale-x-100 ${capturedSelfieUrl ? 'hidden' : 'block'}`}
            />

            {capturedSelfieUrl && (
              <img
                src={capturedSelfieUrl}
                alt="Pratinjau foto wajah siap dikirim"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            )}

            {/* Lightweight Guide Corners when live */}
            {cameraState === 'active' && !capturedSelfieUrl && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  className={`w-48 h-56 sm:w-56 sm:h-64 rounded-[46%] border-2 transition-colors ${
                    faceResult.isValid
                      ? 'border-emerald-400'
                      : faceResult.faceCount > 1
                        ? 'border-red-400'
                        : 'border-white/80 border-dashed'
                  }`}
                />
              </div>
            )}

            {/* Scrim bottom prompt inside camera viewport */}
            {cameraState === 'active' && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3.5 sm:p-4 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent">
                <div className="flex items-center justify-between gap-3 text-white">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-medium">
                    {faceReady ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : faceResult.faceCount > 1 ? (
                      <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                    ) : (
                      <ScanFace className="w-4 h-4 text-sky-300 shrink-0" />
                    )}
                    <span>
                      {capturedSelfieUrl
                        ? 'Foto wajah berhasil diambil — siap dikirim.'
                        : faceResult.message}
                    </span>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-200 shrink-0">
                    {capturedSelfieUrl ? 'Terkunci' : `Wajah: ${faceResult.faceCount}`}
                  </span>
                </div>
              </div>
            )}

            {/* Camera Starting / Error State */}
            {cameraState !== 'active' && (
              <div className="absolute inset-0 bg-slate-900/95 flex flex-col items-center justify-center p-6 text-center text-white gap-4">
                <Camera className="w-10 h-10 text-sky-400" />
                <div className="space-y-1 max-w-sm">
                  <p className="text-base font-semibold">
                    {cameraState === 'starting'
                      ? 'Mengaktifkan Kamera Depan...'
                      : 'Kamera Tidak Tersedia'}
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {cameraError ||
                      'Absensi wajib menggunakan kamera langsung (tidak dapat mengunggah foto dari galeri).'}
                  </p>
                </div>
                {cameraState === 'error' && (
                  <button
                    type="button"
                    onClick={startCameraAndScanner}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Coba Aktifkan Kamera</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 1-Tap Simple HP Capture Bar */}
          {cameraState === 'active' && (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {!capturedSelfieUrl ? (
                <button
                  type="button"
                  onClick={handleCaptureSelfieNow}
                  className="flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white text-xs sm:text-sm font-semibold shadow-sm shadow-sky-600/20 active:scale-[0.99] transition-all whitespace-nowrap"
                >
                  <Camera className="w-4 h-4 text-sky-100" />
                  <span>Ambil Foto Wajah Sekarang</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setCapturedSelfieUrl(null)}
                  className="flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-sky-200 bg-sky-50/70 text-sky-900 text-xs sm:text-sm font-semibold hover:bg-sky-100 transition-all whitespace-nowrap"
                >
                  <RefreshCw className="w-4 h-4 text-sky-600" />
                  <span>Foto Ulang</span>
                </button>
              )}
              <p className="text-xs text-slate-500">
                Bisa otomatis terdeteksi atau ketuk <strong className="text-slate-700">Ambil Foto</strong> agar lebih cepat di HP.
              </p>
            </div>
          )}

          {/* GPS Coordinate Detail Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs text-slate-500 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
              <span>
                Sekolah: {schoolProfile.latitude.toFixed(5)},{' '}
                {schoolProfile.longitude.toFixed(5)}
              </span>
              {gps.latitude !== null && gps.longitude !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Anda: {gps.latitude.toFixed(5)}, {gps.longitude.toFixed(5)}
                  </span>
                </>
              )}
              {gps.accuracy !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Akurasi ±{gps.accuracy} m</span>
                </>
              )}
            </div>
            {gps.errorMessage && (
              <span className="text-red-700 font-medium">{gps.errorMessage}</span>
            )}
          </div>
        </div>

        {/* Right: Attendance Form */}
        <form
          onSubmit={handleSubmitAttendance}
          className="lg:col-span-5 bg-white border border-sky-200/90 shadow-sm shadow-sky-900/[0.04] rounded-2xl p-5 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Formulir Absensi</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih identitas mahasiswa dan jenis absen
                </p>
              </div>
              <div className="text-right">
                <div className="inline-flex items-center gap-1.5 text-sm font-mono font-semibold tabular-nums text-sky-900">
                  <Clock className="w-4 h-4 text-sky-600" />
                  <span>{formatTimeLabel(now)}</span>
                </div>
                <div
                  className={`text-xs font-medium mt-0.5 ${
                    attendanceType === 'Absen Masuk'
                      ? !checkInOpen
                        ? 'text-red-700'
                        : livePunctuality === 'TL'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      : livePunctuality === 'PSW'
                        ? 'text-amber-700'
                        : checkOutInWindow
                          ? 'text-emerald-700'
                          : 'text-blue-700'
                  }`}
                >
                  {attendanceType === 'Absen Masuk'
                    ? !checkInOpen
                      ? `Belum dibuka (mulai ${checkInStartLabel} WIB)`
                      : livePunctuality === 'TL'
                        ? 'Status saat ini: TL (Terlambat)'
                        : `Status saat ini: ${livePunctuality}`
                    : livePunctuality === 'PSW'
                      ? 'Status saat ini: PSW (Pulang Sebelum Waktu)'
                      : checkOutInWindow
                        ? `Status saat ini: Absen Pulang (${checkOutStartLabel}–${checkOutEndLabel})`
                        : 'Status saat ini: Absen Pulang'}
                </div>
              </div>
            </div>

            {/* Segmented Control: Absen Masuk / Absen Pulang */}
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">Jenis Absensi</label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-sky-100/80 border border-sky-200/80 rounded-xl">
                {(['Absen Masuk', 'Absen Pulang'] as AttendanceType[]).map((type) => {
                  const active = attendanceType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setAttendanceType(type)}
                      className={`min-h-[46px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap ${
                        active
                          ? type === 'Absen Masuk'
                            ? 'bg-gradient-to-r from-blue-600 to-sky-600 text-white shadow-sm'
                            : 'bg-gradient-to-r from-sky-600 to-cyan-600 text-white shadow-sm'
                          : 'text-sky-900/80 hover:text-sky-950'
                      }`}
                    >
                      {type === 'Absen Masuk' ? (
                        <CheckInDuotoneIcon className="w-4 h-4 shrink-0" />
                      ) : (
                        <CheckOutDuotoneIcon className="w-4 h-4 shrink-0" />
                      )}
                      <span>{type}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Identitas Mahasiswa */}
            {isAdmin ? (
              <div className="space-y-1.5">
                <label htmlFor="attendance-student" className="block text-sm font-medium text-slate-700">
                  Nama Mahasiswa
                </label>
                <select
                  id="attendance-student"
                  value={selectedStudentId}
                  onChange={(e) => {
                    onSelectStudentId(e.target.value);
                    setFormError(null);
                  }}
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                >
                  <option value="">-- Pilih Mahasiswa --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} — {s.nim}
                    </option>
                  ))}
                </select>
                {selectedStudent && (
                  <p className="text-xs text-slate-500">
                    {selectedStudent.prodiCampus} · Pamong:{' '}
                    {selectedSupervisor?.fullName || selectedStudent.supervisorName}
                    {selectedSupervisor?.nip ? ` (NIP ${selectedSupervisor.nip})` : ''}
                  </p>
                )}
              </div>
            ) : (
              selectedStudent && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {selectedStudent.fullName}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
                      {selectedStudent.nim} · Pamong:{' '}
                      {selectedSupervisor?.fullName || selectedStudent.supervisorName}
                    </p>
                  </div>
                  {onSwitchStudent && (
                    <button
                      type="button"
                      onClick={onSwitchStudent}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 shrink-0"
                    >
                      Ganti
                    </button>
                  )}
                </div>
              )
            )}

            {/* Input PIN 4 Digit (hanya tampil jika belum terverifikasi saat login awal) */}
            {needsManualPin && (
              <div className="space-y-1.5">
                <label htmlFor="attendance-pin" className="block text-sm font-medium text-slate-700">
                  PIN Mahasiswa (4 Digit)
                </label>
                <input
                  id="attendance-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setFormError(null);
                  }}
                  placeholder="Masukkan 4 digit PIN"
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono tracking-widest text-base focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
            )}

            {/* Syarat Pengiriman Checklist */}
            <div className="pt-2 border-t border-slate-100 space-y-2 text-xs">
              <p className="font-semibold text-slate-700">Syarat Kirim Absensi:</p>
              <div className="grid grid-cols-1 gap-1.5">
                <div className="flex items-center gap-2">
                  {gpsWithinRadius ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className={gpsWithinRadius ? 'text-emerald-800 font-medium' : 'text-slate-600'}>
                    GPS valid di dalam radius ≤ {schoolProfile.maxRadiusMeters} m
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {faceReady ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className={faceReady ? 'text-emerald-800 font-medium' : 'text-slate-600'}>
                    {capturedSelfieUrl
                      ? 'Foto wajah sudah diambil dan siap dikirim'
                      : 'Wajah terdeteksi kamera atau ketuk Ambil Foto Wajah'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {selectedStudent && (!needsManualPin || pin.length === 4) ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span
                    className={
                      selectedStudent && (!needsManualPin || pin.length === 4)
                        ? 'text-emerald-800 font-medium'
                        : 'text-slate-600'
                    }
                  >
                    {needsManualPin
                      ? 'Nama mahasiswa & PIN 4 digit terisi'
                      : 'Identitas mahasiswa terverifikasi saat login awal'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {timeAllowedForType ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                  )}
                  <span
                    className={
                      timeAllowedForType ? 'text-emerald-800 font-medium' : 'text-red-700 font-medium'
                    }
                  >
                    {attendanceType === 'Absen Masuk'
                      ? checkInOpen
                        ? `Jam masuk dibuka (${checkInStartLabel}–${onTimeLabel} Tepat Waktu, > ${onTimeLabel} TL)`
                        : `Absen Masuk dibuka mulai pukul ${checkInStartLabel} WIB`
                      : livePunctuality === 'PSW'
                        ? `Absen sebelum ${checkOutStartLabel} WIB tercatat status PSW`
                        : `Sesi Absen Pulang (${checkOutStartLabel}–${checkOutEndLabel} WIB)`}
                  </span>
                </div>
              </div>
              <p className="text-[11px] font-mono text-slate-400 pt-1">
                ID Perangkat: {deviceId}
              </p>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-start gap-2">
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            className={`w-full min-h-[48px] px-5 py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all ${
              canSubmit
                ? 'bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-700 hover:to-sky-700 text-white shadow-sm shadow-sky-600/20 active:scale-[0.99]'
                : 'bg-slate-200 text-slate-500 cursor-not-allowed'
            }`}
          >
            {canSubmit ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            <span>{submitting ? 'Menyimpan Absensi...' : 'Kirim Absensi'}</span>
          </button>
        </form>
      </div>

      {/* Confirmation Receipt if just submitted */}
      {lastSubmitted && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <img
            src={lastSubmitted.selfieDataUrl}
            alt={`Selfie ${lastSubmitted.studentName}`}
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-xl object-cover border border-emerald-300 shrink-0 bg-slate-200"
          />
          <div className="space-y-1 flex-1 min-w-0">
            <div className="flex items-center gap-2 text-emerald-900 font-bold text-base">
              <UserCheck className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>Absensi Berhasil Tercatat</span>
            </div>
            <p className="text-sm text-emerald-900">
              {lastSubmitted.studentName} · {lastSubmitted.type} (
              {lastSubmitted.punctualityStatus === 'TL'
                ? 'TL · Terlambat'
                : lastSubmitted.punctualityStatus === 'PSW'
                  ? 'PSW · Pulang Sebelum Waktu'
                  : lastSubmitted.punctualityStatus}
              )
            </p>
            <p className="text-xs font-mono tabular-nums text-emerald-800">
              {lastSubmitted.timeLabel} · Jarak GPS {lastSubmitted.distanceMeters.toFixed(1)} m
            </p>
          </div>
        </div>
      )}

      {/* Recent Attendance History */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Riwayat Absensi Terbaru {selectedStudent ? `· ${selectedStudent.fullName}` : ''}
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {recentRecords.length} catatan terbaru
          </span>
        </div>

        {recentRecords.length === 0 ? (
          <div className="bg-white border border-sky-200/90 rounded-2xl p-6 text-center text-sm text-slate-500">
            Belum ada catatan absensi yang tersimpan.
          </div>
        ) : (
          <div className="bg-white border border-sky-200/90 shadow-sm shadow-sky-900/[0.03] rounded-2xl divide-y divide-sky-100 overflow-hidden">
            {recentRecords.map((item) => (
              <div
                key={item.id}
                className="p-4 flex items-center justify-between gap-4 hover:bg-sky-50/50 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={item.selfieDataUrl}
                    alt={`Foto absen ${item.studentName}`}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {item.studentName}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
                      {item.dateKey} · {item.timeLabel} · {item.distanceMeters.toFixed(1)} m
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-semibold text-slate-800">{item.type}</p>
                  <p
                    className={`text-xs font-medium mt-0.5 ${
                      item.punctualityStatus === 'TL' ||
                      item.punctualityStatus === 'Terlambat' ||
                      item.punctualityStatus === 'PSW'
                        ? 'text-amber-700'
                        : item.punctualityStatus === 'Tepat Waktu'
                          ? 'text-emerald-700'
                          : 'text-blue-700'
                    }`}
                  >
                    {item.punctualityStatus === 'TL'
                      ? 'TL (Terlambat)'
                      : item.punctualityStatus === 'PSW'
                        ? 'PSW (Pulang Sebelum Waktu)'
                        : item.punctualityStatus}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
