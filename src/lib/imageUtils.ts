/**
 * Mengompresi gambar unggahan di browser sebelum disimpan ke Firestore
 * agar ukuran file hemat (< 300KB) dan tetap tajam untuk dokumentasi.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1024,
  initialQuality = 0.75
): Promise<{ dataUrl: string; originalBytes: number; compressedBytes: number }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Berkas harus berupa gambar (JPG, PNG, atau WebP).');
  }

  const imageBitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
      el.src = imageBitmapUrl;
    });

    let targetWidth = img.naturalWidth || img.width;
    let targetHeight = img.naturalHeight || img.height;

    if (targetWidth > maxDimension || targetHeight > maxDimension) {
      if (targetWidth >= targetHeight) {
        targetHeight = Math.round((targetHeight / targetWidth) * maxDimension);
        targetWidth = maxDimension;
      } else {
        targetWidth = Math.round((targetWidth / targetHeight) * maxDimension);
        targetHeight = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, targetWidth);
    canvas.height = Math.max(1, targetHeight);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia di browser ini.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    let quality = initialQuality;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);

    // Ensure payload fits cleanly inside Firestore document constraints (< 380KB string)
    while (dataUrl.length > 380000 && quality > 0.35) {
      quality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    const approxBytes = Math.round((dataUrl.length - 'data:image/jpeg;base64,'.length) * 0.75);
    return {
      dataUrl,
      originalBytes: file.size,
      compressedBytes: Math.max(1, approxBytes),
    };
  } finally {
    URL.revokeObjectURL(imageBitmapUrl);
  }
}

/**
 * Mengambil snapshot selfie langsung dari elemen video kamera depan (di-mirror agar natural).
 */
export function captureSelfieSnapshot(video: HTMLVideoElement): string {
  const srcWidth = video.videoWidth || 640;
  const srcHeight = video.videoHeight || 480;
  const maxWidth = 480;
  const scale = srcWidth > maxWidth ? maxWidth / srcWidth : 1;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(srcWidth * scale);
  canvas.height = Math.round(srcHeight * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Gagal membuat snapshot kamera.');
  }

  // Mirror horizontally to match front-camera preview
  ctx.save();
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.75);
}

/**
 * Mengompresi logo resmi (Pemkab / Sekolah) agar tetap tajam untuk kop surat cetak & PDF,
 * mempertahankan transparansi PNG bila memungkinkan, dan dijamin <= 180.000 karakter data URL.
 */
export async function compressLogoFile(
  file: File,
  maxBytesLimit = 175000
): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG'; originalBytes: number; compressedBytes: number }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File logo harus berupa gambar (PNG, JPG, atau WebP).');
  }

  const imageBitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca berkas logo.'));
      el.src = imageBitmapUrl;
    });

    const natW = img.naturalWidth || img.width || 240;
    const natH = img.naturalHeight || img.height || 240;

    // 1. Try transparent PNG at progressively smaller sizes for crisp official seals
    const pngDimensions = [260, 210, 170, 140];
    for (const maxDim of pngDimensions) {
      let w = natW;
      let h = natH;
      if (w > maxDim || h > maxDim) {
        if (w >= h) {
          h = Math.max(1, Math.round((h / w) * maxDim));
          w = maxDim;
        } else {
          w = Math.max(1, Math.round((w / h) * maxDim));
          h = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas tidak tersedia di browser ini.');
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= maxBytesLimit) {
        const approxBytes = Math.round((pngUrl.length - 'data:image/png;base64,'.length) * 0.75);
        return {
          dataUrl: pngUrl,
          format: 'PNG',
          originalBytes: file.size,
          compressedBytes: Math.max(1, approxBytes),
        };
      }
    }

    // 2. Fallback to JPEG with white background (universally supported by jsPDF)
    const jpgDim = 240;
    let w = natW;
    let h = natH;
    if (w > jpgDim || h > jpgDim) {
      if (w >= h) {
        h = Math.max(1, Math.round((h / w) * jpgDim));
        w = jpgDim;
      } else {
        w = Math.max(1, Math.round((w / h) * jpgDim));
        h = jpgDim;
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia di browser ini.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    let quality = 0.85;
    let jpgUrl = canvas.toDataURL('image/jpeg', quality);
    while (jpgUrl.length > maxBytesLimit && quality > 0.35) {
      quality -= 0.1;
      jpgUrl = canvas.toDataURL('image/jpeg', quality);
    }

    if (jpgUrl.length > maxBytesLimit) {
      throw new Error('Ukuran gambar logo terlalu besar. Gunakan file logo yang lebih sederhana.');
    }

    const approxBytes = Math.round((jpgUrl.length - 'data:image/jpeg;base64,'.length) * 0.75);
    return {
      dataUrl: jpgUrl,
      format: 'JPEG',
      originalBytes: file.size,
      compressedBytes: Math.max(1, approxBytes),
    };
  } finally {
    URL.revokeObjectURL(imageBitmapUrl);
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
