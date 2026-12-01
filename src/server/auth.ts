import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Request, Response, NextFunction } from 'express';
import { prisma } from './db';
import {
  AdminPageKey,
  CrudAction,
  getAllowedPagesFromMap,
  PagePermissionsMap,
  parseStoredPagePermissionsMap,
} from '../shared/permissions';

const JWT_SECRET = process.env.JWT_SECRET || 'erp-camp-2026-secret-key-adventure-time-camp';

export interface AuthUserPayload {
  id: number;
  nama: string;
  email: string;
  role: 'admin' | 'petugas';
  akses_halaman?: AdminPageKey[];
  akses_crud?: PagePermissionsMap;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUserPayload;
    }
  }
}

export function signToken(user: AuthUserPayload, expiresIn: '24h' | '30d' = '24h'): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn });
}

export function verifyToken(token: string): AuthUserPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as AuthUserPayload;
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi login tidak ditemukan. Silakan masuk terlebih dahulu.' });
    return;
  }
  const token = authHeader.slice(7);
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesi telah berakhir atau tidak valid. Silakan masuk kembali.' });
    return;
  }
  req.user = payload;
  next();
}

export function requireRole(allowedRoles: Array<'admin' | 'petugas'>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Sesi login tidak ditemukan.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: 'Akses ditolak. Akun Anda tidak memiliki izin untuk membuka halaman atau tindakan ini.',
      });
      return;
    }
    next();
  };
}

interface CachedUserAccess {
  aktif: boolean;
  role: string;
  permMap: PagePermissionsMap;
  expiresAt: number;
}

const USER_ACCESS_CACHE_TTL_MS = 15_000;
const userAccessCache = new Map<number, CachedUserAccess>();

export function invalidateUserAccessCache(userId?: number): void {
  if (userId !== undefined) {
    userAccessCache.delete(userId);
  } else {
    userAccessCache.clear();
  }
}

/**
 * Memeriksa hak akses per halaman dan aksi CRUD (read/create/update/delete)
 * dengan cache singkat 15 detik (langsung di-invalidate saat Owner mengubah izin).
 */
export function requirePageAccess(pageKey: AdminPageKey, action: CrudAction = 'read') {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({ error: 'Sesi login tidak ditemukan.' });
      return;
    }
    try {
      const now = Date.now();
      let cached = userAccessCache.get(req.user.id);
      if (!cached || cached.expiresAt <= now) {
        const dbUser = await prisma.user.findUnique({
          where: { id: req.user.id },
          select: { id: true, role: true, aktif: true, akses_halaman: true },
        });
        if (!dbUser) {
          userAccessCache.delete(req.user.id);
          res.status(401).json({ error: 'Akun tidak ditemukan atau telah dinonaktifkan.' });
          return;
        }
        cached = {
          aktif: dbUser.aktif,
          role: dbUser.role,
          permMap: parseStoredPagePermissionsMap(dbUser.akses_halaman, dbUser.role),
          expiresAt: now + USER_ACCESS_CACHE_TTL_MS,
        };
        userAccessCache.set(req.user.id, cached);
      }

      if (!cached.aktif) {
        res.status(401).json({ error: 'Akun tidak ditemukan atau telah dinonaktifkan.' });
        return;
      }

      const allowedActions = cached.permMap[pageKey] || [];
      if (!allowedActions.includes(action)) {
        res.status(403).json({
          error:
            'Akses ditolak. Akun Anda tidak memiliki izin untuk melakukan tindakan ini pada halaman tersebut.',
        });
        return;
      }
      req.user.akses_crud = cached.permMap;
      req.user.akses_halaman = getAllowedPagesFromMap(cached.permMap);
      next();
    } catch {
      res.status(500).json({ error: 'Gagal memverifikasi hak akses pengguna.' });
    }
  };
}
