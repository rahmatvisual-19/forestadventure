import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { ZodError } from 'zod';
import multer from 'multer';

const JWT_SECRET = process.env.JWT_SECRET || 'erp-camp-2026-secret-key-adventure-time-camp';

export interface MpAuthUser {
  id: number;
  nama: string;
  email: string;
  role: string;
}

declare global {
  namespace Express {
    interface Request {
      mpUser?: MpAuthUser;
    }
  }
}

export class ApiError extends Error {
  status: number;
  errors?: Array<{ field?: string; message: string }>;

  constructor(
    status: number,
    message: string,
    errors?: Array<{ field?: string; message: string }>
  ) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

export function sendMpError(
  res: Response,
  status: number,
  message: string,
  errors?: Array<{ field?: string; message: string }>
): void {
  res.status(status).json({
    success: false,
    message,
    errors: errors || [],
  });
}

export function signMpToken(user: MpAuthUser): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyMpToken(token: string): MpAuthUser | null {
  try {
    return jwt.verify(token, JWT_SECRET) as MpAuthUser;
  } catch {
    return null;
  }
}

export function requireMpAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    sendMpError(res, 401, 'Silakan masuk terlebih dahulu untuk mengakses fitur ini.');
    return;
  }
  const token = authHeader.slice(7);
  const payload = verifyMpToken(token);
  if (!payload) {
    sendMpError(res, 401, 'Sesi login tidak valid atau sudah berakhir. Silakan masuk kembali.');
    return;
  }
  req.mpUser = payload;
  next();
}

export function optionalMpAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const payload = verifyMpToken(authHeader.slice(7));
    if (payload) {
      req.mpUser = payload;
    }
  }
  next();
}

export function requireSellerRole(req: Request, res: Response, next: NextFunction): void {
  if (!req.mpUser) {
    sendMpError(res, 401, 'Silakan masuk terlebih dahulu.');
    return;
  }
  const allowed = ['seller', 'admin', 'petugas'];
  if (!allowed.includes(req.mpUser.role)) {
    sendMpError(res, 403, 'Hanya akun penjual yang dapat mengelola produk jualan.');
    return;
  }
  next();
}

/**
 * Handler error terpusat khusus router marketplace agar format respons selalu konsisten
 * dan tidak membocorkan stack trace ke klien.
 */
export function handleMpRouteError(err: unknown, res: Response): void {
  if (err instanceof ApiError) {
    sendMpError(res, err.status, err.message, err.errors);
    return;
  }
  if (err instanceof ZodError) {
    const formatted = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    sendMpError(res, 400, formatted[0]?.message || 'Input tidak valid.', formatted);
    return;
  }
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      sendMpError(res, 400, 'Ukuran foto melebihi batas maksimal 2 MB per file.');
      return;
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      sendMpError(res, 400, 'Maksimal 5 foto yang dapat diunggah sekaligus.');
      return;
    }
    sendMpError(res, 400, 'Gagal memproses file unggahan.');
    return;
  }
  sendMpError(res, 500, 'Terjadi kesalahan internal pada server. Silakan coba lagi.');
}

const isTestEnv = process.env.NODE_ENV === 'test' || process.env.VITEST === 'true';

export const mpAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTestEnv ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    sendMpError(res, 429, 'Terlalu banyak percobaan autentikasi. Coba lagi beberapa menit lagi.');
  },
});

export const mpUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTestEnv ? 1000 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    sendMpError(res, 429, 'Batas unggah foto tercapai. Silakan tunggu sebentar.');
  },
});

export const mpCheckoutLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: isTestEnv ? 1000 : 25,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    sendMpError(res, 429, 'Terlalu banyak permintaan checkout. Silakan coba beberapa saat lagi.');
  },
});
