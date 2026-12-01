/**
 * Utilitas kompresi gambar hemat ruang untuk Supabase Free Tier.
 * Mengubah ukuran maks. 640px dan mengonversi ke WebP (fallback JPEG)
 * sehingga foto 2-5 MB menyusut menjadi ~20-50 KB.
 */

function canvasToCompressedDataUrl(canvas: HTMLCanvasElement, quality: number): string {
  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return canvas.toDataURL('image/jpeg', quality);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk kompresi.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

function drawResizedToCanvas(img: HTMLImageElement, maxDimension: number): HTMLCanvasElement {
  let { width, height } = img;
  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

/**
 * Mengompresi file gambar menjadi Data URL kecil (WebP kualitas 0.68, maks 640px).
 */
export async function readAndCompressImageFile(
  file: File,
  maxDimension = 640,
  quality = 0.68
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File yang dipilih harus berupa gambar (JPG, PNG, atau WEBP).');
  }
  const rawDataUrl = await readFileAsDataUrl(file);
  try {
    const img = await loadImageElement(rawDataUrl);
    const canvas = drawResizedToCanvas(img, maxDimension);
    return canvasToCompressedDataUrl(canvas, quality);
  } catch {
    return rawDataUrl;
  }
}

/**
 * Mengompresi File menjadi File WebP/JPEG ringan siap dikirim lewat FormData multipart.
 */
export async function compressImageToFile(
  file: File,
  maxDimension = 640,
  quality = 0.68
): Promise<{ file: File; originalBytes: number; compressedBytes: number }> {
  if (!file.type.startsWith('image/')) {
    throw new Error(`File "${file.name}" bukan gambar yang valid.`);
  }
  const originalBytes = file.size;
  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);
  const canvas = drawResizedToCanvas(img, maxDimension);

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else {
          canvas.toBlob(
            (jb) => (jb ? resolve(jb) : reject(new Error('Gagal mengompresi gambar.'))),
            'image/jpeg',
            quality
          );
        }
      },
      'image/webp',
      quality
    );
  });

  const ext = blob.type === 'image/webp' ? '.webp' : '.jpg';
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
  const compressedFile = new File([blob], `${baseName}${ext}`, {
    type: blob.type || 'image/jpeg',
    lastModified: Date.now(),
  });

  return {
    file: compressedFile,
    originalBytes,
    compressedBytes: compressedFile.size,
  };
}

/**
 * Mengurai `foto_url` alat yang bisa berupa 1 URL/DataURL, kode ilustrasi,
 * atau JSON array berisi beberapa URL/DataURL gambar.
 */
export function parseItemImages(fotoUrl?: string): string[] {
  const raw = (fotoUrl || '').trim();
  if (!raw) return [];
  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v || '').trim()).filter(Boolean);
      }
    } catch {
      return [];
    }
  }
  return [raw];
}

export function serializeItemImages(images: string[]): string {
  const clean = images.map((s) => s.trim()).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];
  return JSON.stringify(clean);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.round((base64.length * 3) / 4);
}
