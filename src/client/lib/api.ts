import { AdminPageKey, PagePermissionsMap } from '../../shared/permissions';

const TOKEN_KEY = 'atc_auth_token';
const USER_KEY = 'atc_auth_user';
const LAST_ACTIVITY_KEY = 'atc_last_activity';
const REMEMBER_FLAG_KEY = 'atc_remember_session';

// Batas waktu tidak aktif: 2 jam (sesi biasa) atau 7 hari (jika "Ingat saya" dicentang)
const IDLE_TIMEOUT_NORMAL_MS = 2 * 60 * 60 * 1000;
const IDLE_TIMEOUT_REMEMBER_MS = 7 * 24 * 60 * 60 * 1000;

export interface SessionUser {
  id: number;
  nama: string;
  email: string;
  role: 'admin' | 'petugas';
  akses_halaman?: AdminPageKey[];
  akses_crud?: PagePermissionsMap;
}

function isJwtExpired(token: string): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64)) as { exp?: number };
    if (typeof payload.exp !== 'number') return false;
    return Date.now() >= payload.exp * 1000;
  } catch {
    return true;
  }
}

export function touchSessionActivity(): void {
  try {
    const now = String(Date.now());
    if (localStorage.getItem(TOKEN_KEY)) {
      localStorage.setItem(LAST_ACTIVITY_KEY, now);
    }
    if (sessionStorage.getItem(TOKEN_KEY)) {
      sessionStorage.setItem(LAST_ACTIVITY_KEY, now);
    }
  } catch {
    // Abaikan jika storage diblokir
  }
}

export function isSessionIdleExpired(): boolean {
  try {
    const isLocal = Boolean(localStorage.getItem(TOKEN_KEY));
    const storage = isLocal ? localStorage : sessionStorage;
    const rawLast = storage.getItem(LAST_ACTIVITY_KEY);
    if (!rawLast) return false;
    const lastMs = Number(rawLast);
    if (!Number.isFinite(lastMs)) return false;
    const isRemembered = isLocal && localStorage.getItem(REMEMBER_FLAG_KEY) === '1';
    const maxIdle = isRemembered ? IDLE_TIMEOUT_REMEMBER_MS : IDLE_TIMEOUT_NORMAL_MS;
    return Date.now() - lastMs > maxIdle;
  } catch {
    return false;
  }
}

export function getStoredToken(): string | null {
  try {
    const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    if (isJwtExpired(token) || isSessionIdleExpired()) {
      clearStoredSession();
      return null;
    }
    return token;
  } catch {
    return null;
  }
}

export function getStoredUser(): SessionUser | null {
  try {
    if (!getStoredToken()) return null;
    const raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

export function setStoredSession(
  token: string,
  user: SessionUser,
  remember?: boolean
): void {
  try {
    const useLocal =
      remember !== undefined
        ? remember
        : Boolean(localStorage.getItem(TOKEN_KEY));
    const now = String(Date.now());
    if (useLocal) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(USER_KEY, JSON.stringify(user));
      localStorage.setItem(LAST_ACTIVITY_KEY, now);
      localStorage.setItem(REMEMBER_FLAG_KEY, '1');
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
      sessionStorage.removeItem(LAST_ACTIVITY_KEY);
    } else {
      sessionStorage.setItem(TOKEN_KEY, token);
      sessionStorage.setItem(USER_KEY, JSON.stringify(user));
      sessionStorage.setItem(LAST_ACTIVITY_KEY, now);
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(LAST_ACTIVITY_KEY);
      localStorage.removeItem(REMEMBER_FLAG_KEY);
    }
  } catch {
    // Abaikan jika storage penuh atau diblokir
  }
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    localStorage.removeItem(REMEMBER_FLAG_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(LAST_ACTIVITY_KEY);
  } catch {
    // Abaikan
  }
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && (path.startsWith('/api/auth/me') || path.startsWith('/api/admin'))) {
      clearStoredSession();
    }
    throw new Error(data.error || `Terjadi kesalahan (${res.status})`);
  }
  return data as T;
}
