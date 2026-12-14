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

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
