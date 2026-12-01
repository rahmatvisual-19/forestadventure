import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { ApiError } from './middleware';

export const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB per foto
export const MAX_IMAGES_PER_PRODUCT = 5;

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export interface UploadedFilePayload {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

export interface StorageProvider {
  saveImage(file: UploadedFilePayload): Promise<{ url: string; filename: string }>;
  deleteImage(url: string): Promise<void>;
}

/**
 * Penyimpanan lokal di folder uploads/marketplace/ untuk pengembangan.
 */
export class LocalDiskStorageProvider implements StorageProvider {
  private uploadDir: string;
  private baseUrl: string;

  constructor(
    uploadDir: string = path.resolve(process.cwd(), 'uploads', 'marketplace'),
    baseUrl: string = process.env.UPLOAD_BASE_URL || '/uploads'
  ) {
    this.uploadDir = uploadDir;
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async saveImage(file: UploadedFilePayload): Promise<{ url: string; filename: string }> {
    const ext = ALLOWED_MIME_TO_EXT[file.mimetype];
    if (!ext) {
      throw new ApiError(400, 'Tipe file tidak didukung. Gunakan JPG, PNG, atau WEBP.');
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      throw new ApiError(400, 'Ukuran foto melebihi batas maksimal 2 MB.');
    }

    await fs.promises.mkdir(this.uploadDir, { recursive: true });
    const filename = `${crypto.randomUUID()}${ext}`;
    const fullPath = path.join(this.uploadDir, filename);
    await fs.promises.writeFile(fullPath, file.buffer);

    return {
      filename,
      url: `${this.baseUrl}/marketplace/${filename}`,
    };
  }

  async deleteImage(url: string): Promise<void> {
    if (!url || !url.startsWith(`${this.baseUrl}/marketplace/`)) return;
    const filename = path.basename(url);
    const fullPath = path.join(this.uploadDir, filename);
    await fs.promises.unlink(fullPath).catch(() => undefined);
  }
}

/**
 * Antarmuka siap pakai untuk integrasi S3/Cloudinary pada lingkungan produksi.
 */
export class CloudStorageStubProvider implements StorageProvider {
  async saveImage(_file: UploadedFilePayload): Promise<{ url: string; filename: string }> {
    throw new ApiError(
      501,
      'Cloud storage (S3/Cloudinary) belum dikonfigurasi. Gunakan STORAGE_PROVIDER=local untuk dev.'
    );
  }

  async deleteImage(_url: string): Promise<void> {
    return;
  }
}

/**
 * Penyimpanan inline Data URL (base64) agar upload foto tetap berfungsi di lingkungan serverless
 * (seperti Netlify Functions) yang memiliki filesystem read-only.
 */
export class DataUrlStorageProvider implements StorageProvider {
  async saveImage(file: UploadedFilePayload): Promise<{ url: string; filename: string }> {
    const ext = ALLOWED_MIME_TO_EXT[file.mimetype];
    if (!ext) {
      throw new ApiError(400, 'Tipe file tidak didukung. Gunakan JPG, PNG, atau WEBP.');
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      throw new ApiError(400, 'Ukuran foto melebihi batas maksimal 2 MB.');
    }

    const filename = `${crypto.randomUUID()}${ext}`;
    const base64 = file.buffer.toString('base64');
    return {
      filename,
      url: `data:${file.mimetype};base64,${base64}`,
    };
  }

  async deleteImage(_url: string): Promise<void> {
    return;
  }
}

export function getStorageProvider(): StorageProvider {
  const mode = (process.env.STORAGE_PROVIDER || '').toLowerCase();
  if (mode === 's3' || mode === 'cloudinary') {
    return new CloudStorageStubProvider();
  }
  if (mode === 'dataurl' || process.env.NETLIFY === 'true' || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)) {
    return new DataUrlStorageProvider();
  }
  return new LocalDiskStorageProvider();
}

/**
 * Middleware Multer (in-memory) dengan validasi tipe file dan batas ukuran 2 MB.
 */
export const productImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: MAX_IMAGES_PER_PRODUCT,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TO_EXT[file.mimetype]) {
      cb(new ApiError(400, 'Hanya file gambar JPG, PNG, atau WEBP yang diperbolehkan.'));
      return;
    }
    cb(null, true);
  },
});
