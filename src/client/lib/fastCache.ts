const CACHE_PREFIX = 'fa_fast_cache_v1:';
const DEFAULT_TTL_MS = 5 * 60_000; // 5 menit

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

export function readFastCache<T>(key: string): T | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt < Date.now()) {
      sessionStorage.removeItem(`${CACHE_PREFIX}${key}`);
      return undefined;
    }
    return parsed.data;
  } catch {
    return undefined;
  }
}

export function writeFastCache<T>(key: string, data: T, ttlMs = DEFAULT_TTL_MS): void {
  if (typeof window === 'undefined') return;
  try {
    const entry: CacheEntry<T> = {
      data,
      expiresAt: Date.now() + ttlMs,
    };
    sessionStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // Abaikan jika storage penuh atau private browsing
  }
}
