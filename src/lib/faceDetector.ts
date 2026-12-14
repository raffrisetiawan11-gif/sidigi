import { FaceDetector, FilesetResolver } from '@mediapipe/tasks-vision';

export interface FaceDetectionResult {
  faceCount: number;
  isCenteredInOval: boolean;
  confidence: number;
  engine: 'mediapipe' | 'browser-native' | 'canvas-fallback';
  message: string;
  isValid: boolean;
}

interface NormalizedBox {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
  score: number;
}

const MEDIAPIPE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Init timeout')), ms);
    promise
      .then((val) => {
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

export class LiveFaceScannerEngine {
  private mpDetector: FaceDetector | null = null;
  private nativeDetector: {
    detect: (img: HTMLVideoElement) => Promise<{ boundingBox: DOMRectReadOnly }[]>;
  } | null = null;
  private engineMode: 'mediapipe' | 'browser-native' | 'canvas-fallback' = 'canvas-fallback';
  private offscreenCanvas: HTMLCanvasElement | null = null;
  private initPromise: Promise<void> | null = null;

  async init(): Promise<'mediapipe' | 'browser-native' | 'canvas-fallback'> {
    if (this.initPromise) {
      await this.initPromise;
      return this.engineMode;
    }

    this.initPromise = (async () => {
      // 1. Cek Chrome/Android native FaceDetector API dulu karena instan & ringan di HP
      const win = window as unknown as {
        FaceDetector?: new (opts: { fastMode: boolean; maxDetectedFaces: number }) => {
          detect: (img: HTMLVideoElement) => Promise<{ boundingBox: DOMRectReadOnly }[]>;
        };
      };
      if (typeof win.FaceDetector === 'function') {
        try {
          this.nativeDetector = new win.FaceDetector({ fastMode: true, maxDetectedFaces: 3 });
          this.engineMode = 'browser-native';
          return;
        } catch {
          // Lanjut ke opsi lain
        }
      }

      // 2. Coba MediaPipe dengan batas waktu 2.5 detik agar kamera HP tidak macet
      try {
        const vision = await withTimeout(FilesetResolver.forVisionTasks('/mediapipe/wasm'), 2500);
        this.mpDetector = await withTimeout(
          FaceDetector.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MEDIAPIPE_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            minDetectionConfidence: 0.45,
          }),
          2500
        );
        this.engineMode = 'mediapipe';
        return;
      } catch {
        // 3. Fallback ringan langsung siap pakai untuk semua HP
        this.engineMode = 'canvas-fallback';
      }
    })();

    await this.initPromise;
    return this.engineMode;
  }

  async detectFrame(video: HTMLVideoElement, timestampMs: number): Promise<FaceDetectionResult> {
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return {
        faceCount: 0,
        isCenteredInOval: false,
        confidence: 0,
        engine: this.engineMode,
        message: 'Menyiapkan aliran video kamera...',
        isValid: false,
      };
    }

    let boxes: NormalizedBox[] = [];

    if (this.engineMode === 'mediapipe' && this.mpDetector) {
      try {
        const res = this.mpDetector.detectForVideo(video, timestampMs);
        boxes = (res.detections || [])
          .filter((d) => d.boundingBox)
          .map((d) => {
            const b = d.boundingBox!;
            return {
              x: b.originX / video.videoWidth,
              y: b.originY / video.videoHeight,
              w: b.width / video.videoWidth,
              h: b.height / video.videoHeight,
              score: d.categories?.[0]?.score ?? 0.88,
            };
          });
      } catch {
        boxes = this.detectSkinOvalFallback(video);
      }
    } else if (this.engineMode === 'browser-native' && this.nativeDetector) {
      try {
        const res = await this.nativeDetector.detect(video);
        boxes = res.map((d) => ({
          x: d.boundingBox.x / video.videoWidth,
          y: d.boundingBox.y / video.videoHeight,
          w: d.boundingBox.width / video.videoWidth,
          h: d.boundingBox.height / video.videoHeight,
          score: 0.88,
        }));
      } catch {
        boxes = this.detectSkinOvalFallback(video);
      }
    } else {
      boxes = this.detectSkinOvalFallback(video);
    }

    const faceCount = boxes.length;

    if (faceCount === 0) {
      return {
        faceCount: 0,
        isCenteredInOval: false,
        confidence: 0,
        engine: this.engineMode,
        message: 'Arahkan wajah ke kamera atau ketuk Ambil Foto Wajah.',
        isValid: false,
      };
    }

    if (faceCount > 1) {
      return {
        faceCount,
        isCenteredInOval: false,
        confidence: 0,
        engine: this.engineMode,
        message: `Terdeteksi ${faceCount} wajah. Pastikan hanya 1 orang di depan kamera.`,
        isValid: false,
      };
    }

    const box = boxes[0];
    const centerX = box.x + box.w / 2;
    const centerY = box.y + box.h / 2;

    // Area bingkai lebih lapang & ramah posisi genggam HP
    const dx = (centerX - 0.5) / 0.34;
    const dy = (centerY - 0.48) / 0.36;
    const insideOval = dx * dx + dy * dy <= 1.25;
    const adequateSize = box.w >= 0.09 && box.h >= 0.11;

    if (!adequateSize) {
      return {
        faceCount: 1,
        isCenteredInOval: false,
        confidence: box.score,
        engine: this.engineMode,
        message: 'Dekatkan wajah sedikit ke kamera.',
        isValid: false,
      };
    }

    if (!insideOval) {
      return {
        faceCount: 1,
        isCenteredInOval: false,
        confidence: box.score,
        engine: this.engineMode,
        message: 'Posisikan wajah di tengah bingkai.',
        isValid: false,
      };
    }

    return {
      faceCount: 1,
      isCenteredInOval: true,
      confidence: Number(box.score.toFixed(2)),
      engine: this.engineMode,
      message: 'Wajah siap · silakan kirim absensi.',
      isValid: true,
    };
  }

  /**
   * Analisis ringan cepat berbasis browser untuk kamera HP dalam berbagai kondisi cahaya.
   */
  private detectSkinOvalFallback(video: HTMLVideoElement): NormalizedBox[] {
    if (!this.offscreenCanvas) {
      this.offscreenCanvas = document.createElement('canvas');
      this.offscreenCanvas.width = 96;
      this.offscreenCanvas.height = 72;
    }
    const ctx = this.offscreenCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];

    ctx.drawImage(video, 0, 0, 96, 72);
    const frame = ctx.getImageData(0, 0, 96, 72).data;

    let skinCount = 0;
    let totalCenter = 0;
    let lumaSum = 0;
    let lumaSqSum = 0;

    for (let y = 12; y < 60; y++) {
      for (let x = 22; x < 74; x++) {
        const idx = (y * 96 + x) * 4;
        const r = frame[idx];
        const g = frame[idx + 1];
        const b = frame[idx + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        lumaSum += luma;
        lumaSqSum += luma * luma;
        totalCenter++;

        // YCbCr skin-tone heuristic (ramah berbagai pencahayaan ruang kelas)
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        if (cb >= 72 && cb <= 132 && cr >= 128 && cr <= 178 && luma > 28) {
          skinCount++;
        }
      }
    }

    const skinRatio = skinCount / Math.max(1, totalCenter);
    const meanLuma = lumaSum / Math.max(1, totalCenter);
    const variance = lumaSqSum / Math.max(1, totalCenter) - meanLuma * meanLuma;

    if (skinRatio >= 0.08 && variance >= 75) {
      return [{ x: 0.3, y: 0.2, w: 0.4, h: 0.55, score: 0.82 }];
    }
    return [];
  }

  close(): void {
    try {
      this.mpDetector?.close();
    } catch {
      // ignore
    }
    this.mpDetector = null;
    this.nativeDetector = null;
    this.initPromise = null;
  }
}
