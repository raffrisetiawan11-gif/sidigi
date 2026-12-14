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

export class LiveFaceScannerEngine {
  private mpDetector: FaceDetector | null = null;
  private nativeDetector: { detect: (img: HTMLVideoElement) => Promise<{ boundingBox: DOMRectReadOnly }[]> } | null = null;
  private engineMode: 'mediapipe' | 'browser-native' | 'canvas-fallback' = 'mediapipe';
  private offscreenCanvas: HTMLCanvasElement | null = null;
  private initPromise: Promise<void> | null = null;

  async init(): Promise<'mediapipe' | 'browser-native' | 'canvas-fallback'> {
    if (this.initPromise) {
      await this.initPromise;
      return this.engineMode;
    }

    this.initPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
        this.mpDetector = await FaceDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MEDIAPIPE_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          minDetectionConfidence: 0.55,
        });
        this.engineMode = 'mediapipe';
        return;
      } catch (gpuErr) {
        try {
          const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
          this.mpDetector = await FaceDetector.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MEDIAPIPE_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            minDetectionConfidence: 0.55,
          });
          this.engineMode = 'mediapipe';
          return;
        } catch {
          console.warn('MediaPipe fallback activated:', gpuErr);
        }
      }

      // Secondary fallback: Chrome/Edge native Shape Detection API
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
          // ignore
        }
      }

      // Tertiary lightweight browser canvas detector
      this.engineMode = 'canvas-fallback';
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
              score: d.categories?.[0]?.score ?? 0.85,
            };
          });
      } catch {
        // Ignore single frame error
      }
    } else if (this.engineMode === 'browser-native' && this.nativeDetector) {
      try {
        const res = await this.nativeDetector.detect(video);
        boxes = res.map((d) => ({
          x: d.boundingBox.x / video.videoWidth,
          y: d.boundingBox.y / video.videoHeight,
          w: d.boundingBox.width / video.videoWidth,
          h: d.boundingBox.height / video.videoHeight,
          score: 0.85,
        }));
      } catch {
        // Ignore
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
        message: 'Wajah belum terdeteksi. Posisikan wajah di dalam bingkai oval.',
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
    // Because video preview is mirrored horizontally visually, center distance is symmetric around 0.5
    const centerX = box.x + box.w / 2;
    const centerY = box.y + box.h / 2;

    // Oval center is (0.5, 0.48), radii roughly rx=0.22, ry=0.26
    const dx = (centerX - 0.5) / 0.22;
    const dy = (centerY - 0.48) / 0.26;
    const insideOval = dx * dx + dy * dy <= 1.0;
    const adequateSize = box.w >= 0.16 && box.h >= 0.18;

    if (!adequateSize) {
      return {
        faceCount: 1,
        isCenteredInOval: false,
        confidence: box.score,
        engine: this.engineMode,
        message: 'Dekatkan wajah sedikit ke kamera agar terlihat jelas.',
        isValid: false,
      };
    }

    if (!insideOval) {
      return {
        faceCount: 1,
        isCenteredInOval: false,
        confidence: box.score,
        engine: this.engineMode,
        message: 'Geser posisi wajah tepat ke tengah bingkai oval.',
        isValid: false,
      };
    }

    return {
      faceCount: 1,
      isCenteredInOval: true,
      confidence: Number(box.score.toFixed(2)),
      engine: this.engineMode,
      message: '1 Wajah terdeteksi di dalam bingkai.',
      isValid: true,
    };
  }

  /**
   * Analisis ringan berbasis browser jika model MediaPipe WASM/eksternal gagal dimuat.
   * Memeriksa keberadaan kontras & warna kulit natural pada area tengah oval.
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

    for (let y = 16; y < 56; y++) {
      for (let x = 28; x < 68; x++) {
        const idx = (y * 96 + x) * 4;
        const r = frame[idx];
        const g = frame[idx + 1];
        const b = frame[idx + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        lumaSum += luma;
        lumaSqSum += luma * luma;
        totalCenter++;

        // YCbCr skin-tone heuristic
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        if (cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173 && luma > 40) {
          skinCount++;
        }
      }
    }

    const skinRatio = skinCount / Math.max(1, totalCenter);
    const meanLuma = lumaSum / Math.max(1, totalCenter);
    const variance = lumaSqSum / Math.max(1, totalCenter) - meanLuma * meanLuma;

    // Requires natural facial detail variance + skin presence in center oval
    if (skinRatio >= 0.22 && variance >= 180) {
      return [{ x: 0.34, y: 0.22, w: 0.32, h: 0.52, score: 0.78 }];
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
