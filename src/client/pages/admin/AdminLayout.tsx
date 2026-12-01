import React, { useEffect } from 'react';
import { Link, NavLink, Navigate, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  FileText,
  LayoutGrid,
  Mail,
  Mountain,
  Package,
  Settings,
  Shield,
  ShoppingBag,
  Users,
} from 'lucide-react';
import {
  apiFetch,
  clearStoredSession,
  getStoredToken,
  getStoredUser,
  SessionUser,
  setStoredSession,
  touchSessionActivity,
} from '../../lib/api';
import { useTheme } from '../../lib/theme';
import {
  AdminPageKey,
  ALL_ADMIN_PAGE_KEYS,
  DEFAULT_PETUGAS_PAGES,
  getPageKeyFromAdminPath,
} from '../../../shared/permissions';

function getInitials(rawName: string): string {
  const clean = rawName.replace(/\([^)]*\)/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function getDisplayName(rawName: string): string {
  return rawName.replace(/\s*\([^)]*\)\s*/g, '').trim() || rawName;
}

export function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { mode, cycleMode } = useTheme();
  const token = getStoredToken();
  const user = getStoredUser();

  useEffect(() => {
    if (!token || !user) {
      navigate('/admin/login', { replace: true });
    }
  }, [token, user, navigate]);

  const meQuery = useQuery({
    queryKey: ['auth-me', token],
    queryFn: () => apiFetch<{ user: SessionUser }>('/api/auth/me'),
    enabled: Boolean(token && user),
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: true,
  });

  // Jika token ditolak server (401/kedaluwarsa), langsung bersihkan sesi & arahkan ke halaman login
  useEffect(() => {
    if (meQuery.isError) {
      clearStoredSession();
      queryClient.clear();
      navigate('/admin/login', { replace: true });
    }
  }, [meQuery.isError, navigate, queryClient]);

  // Catat aktivitas admin agar sesi idle otomatis habis jika lama tidak dipakai
  useEffect(() => {
    if (!token || !user) return;
    touchSessionActivity();
    const onActivity = () => touchSessionActivity();
    window.addEventListener('pointerdown', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onActivity);
      window.removeEventListener('keydown', onActivity);
    };
  }, [token, user?.id, location.pathname]);

  useEffect(() => {
    if (token && user && meQuery.data?.user && meQuery.data.user.id === user.id) {
      setStoredSession(token, meQuery.data.user);
    }
  }, [token, user?.id, meQuery.data?.user]);

  const dashboardPoll = useQuery({
    queryKey: ['admin-badge-poll'],
    queryFn: () => apiFetch<{ menunggu_konfirmasi: number }>('/api/admin/badge'),
    enabled: Boolean(token && user && meQuery.data?.user),
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  if (!token || !user || meQuery.isError) {
    return <Navigate to="/admin/login" replace />;
  }

  // Jangan tampilkan dashboard sebelum sesi diverifikasi oleh server
  if (meQuery.isPending && !meQuery.data?.user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-pine text-offwhite p-6">
        <div className="w-8 h-8 rounded-full border-4 border-offwhite/20 border-t-amber animate-spin" />
        <p className="text-xs font-bold uppercase tracking-wider text-offwhite/80">
          Memverifikasi sesi admin...
        </p>
      </div>
    );
  }

  const activeUser = meQuery.data?.user || user;
  const effectivePages: AdminPageKey[] =
    activeUser.akses_halaman && activeUser.akses_halaman.length > 0
      ? activeUser.akses_halaman
      : activeUser.role === 'admin'
        ? ALL_ADMIN_PAGE_KEYS
        : DEFAULT_PETUGAS_PAGES;

  const pendingCount = dashboardPoll.data?.menunggu_konfirmasi || 0;

  // Daftar navigasi lengkap dengan kunci hak akses masing-masing halaman
  const navItems: Array<{
    pageKey: AdminPageKey;
    to: string;
    label: string;
    end?: boolean;
    badge?: number;
    icon: any;
  }> = [
      {
        pageKey: 'dashboard',
        to: '/admin',
        label: 'Dashboard',
        end: true,
        icon: LayoutGrid,
      },
      {
        pageKey: 'pesanan',
        to: '/admin/pesanan',
        label: 'Pesanan',
        badge: pendingCount,
        icon: Mail,
      },
      { pageKey: 'invoice', to: '/admin/invoice', label: 'Invoice', icon: FileText },
      { pageKey: 'alat', to: '/admin/alat', label: 'Alat & Stok', icon: Package },
      { pageKey: 'jual_beli', to: '/admin/jual-beli', label: 'Barang Dijual', icon: ShoppingBag },
      { pageKey: 'pelanggan', to: '/admin/pelanggan', label: 'Pelanggan', icon: Users },
      { pageKey: 'laporan', to: '/admin/laporan', label: 'Laporan', icon: BarChart3 },
      { pageKey: 'pengguna', to: '/admin/pengguna', label: 'Pengguna', icon: Shield },
      { pageKey: 'pengaturan', to: '/admin/pengaturan', label: 'Pengaturan', icon: Settings },
    ];

  const allowedNavItems = navItems.filter((item) => effectivePages.includes(item.pageKey));
  const currentPageKey = getPageKeyFromAdminPath(location.pathname);
  const isForbiddenForUser =
    currentPageKey !== null && !effectivePages.includes(currentPageKey);
  const fallbackAllowedPath = allowedNavItems[0]?.to || '/';

  const handleLogout = () => {
    clearStoredSession();
    queryClient.clear();
    navigate('/admin/login');
  };

  const initials = getInitials(activeUser.nama);
  const displayName = getDisplayName(activeUser.nama);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-offwhite text-pine dark:bg-[#0d1f15] dark:text-offwhite">
      {/* Sidebar Desktop (Fixed 100vh di sisi kiri, tidak ikut ter-scroll) */}
      <aside className="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:z-30 bg-pine text-offwhite border-r border-white/10">
        <div className="p-3.5 border-b border-white/10 space-y-2.5 shrink-0">
          <Link to="/admin" className="flex items-center gap-2.5 group">
            <img
              src="/logo-forest-adventure.png"
              alt="Logo Forest Adventure"
              className="w-10 h-10 rounded-full object-cover shrink-0 ring-2 ring-amber/70 bg-offwhite shadow-sm group-hover:scale-105 transition-transform"
            />
            <span className="font-heading font-extrabold uppercase text-xl leading-[0.95] tracking-wide text-offwhite">
              Forest
              <br />
              Adventure
            </span>
          </Link>

          <div className="p-2 rounded-xl bg-white/[0.06] border border-white/10 flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-amber/20 text-amber font-bold text-xs flex items-center justify-center shrink-0">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-offwhite truncate">{displayName}</p>
              <p className="text-[11px] text-offwhite/65 capitalize">{user.role}</p>
            </div>
          </div>
        </div>

        <nav aria-label="Menu Admin" className="flex-1 p-2.5 space-y-0.5 overflow-y-auto">
          {allowedNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `min-h-[38px] px-3 py-1.5 rounded-xl flex items-center justify-between text-sm font-semibold transition-colors ${isActive
                    ? 'bg-amber text-pine font-bold shadow-sm'
                    : 'text-offwhite/80 hover:bg-white/[0.06] hover:text-offwhite'
                  }`
                }
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="w-5 h-5 rounded-full bg-brandred text-offwhite text-[11px] font-extrabold tabular-nums flex items-center justify-center shrink-0">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-1.5 shrink-0">
          <button
            type="button"
            onClick={cycleMode}
            className="w-full min-h-[34px] px-3 py-1 rounded-lg border border-white/20 text-xs font-semibold text-left hover:bg-white/[0.06]"
          >
            Tema: {mode === 'system' ? 'Otomatis' : mode === 'dark' ? 'Gelap' : 'Terang'}
          </button>
          <Link
            to="/"
            className="w-full min-h-[34px] px-3 py-1 rounded-lg border border-white/20 text-xs font-semibold flex items-center hover:bg-white/[0.06]"
          >
            Lihat katalog pelanggan
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-[34px] px-3 py-1 rounded-lg bg-brandred text-offwhite text-xs font-bold hover:opacity-90"
          >
            Keluar sesi
          </button>
        </div>
      </aside>

      {/* Header Mobile */}
      <header className="lg:hidden sticky top-0 z-30 bg-pine text-offwhite px-4 h-14 flex items-center justify-between border-b border-white/15">
        <div className="flex items-center gap-2">
          <Link to="/admin" className="flex items-center gap-2 font-heading font-extrabold uppercase text-lg">
            <img
              src="/logo-forest-adventure.png"
              alt="Logo Forest Adventure"
              className="w-8 h-8 rounded-full object-cover bg-offwhite ring-1 ring-amber/70 shrink-0"
            />
            <span>Forest Admin</span>
          </Link>
          <span className="px-2 py-0.5 rounded bg-amber text-pine font-extrabold uppercase text-[10px]">
            {user.role}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={cycleMode}
            className="min-h-[38px] px-2.5 py-1 rounded border border-white/25 text-xs"
          >
            {mode === 'system' ? 'Auto' : mode === 'dark' ? 'Gelap' : 'Terang'}
          </button>
          <Link
            to="/"
            className="min-h-[38px] px-2.5 py-1 rounded border border-white/25 text-xs flex items-center"
          >
            Katalog
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[38px] px-2.5 py-1 rounded bg-brandred text-offwhite text-xs font-bold"
          >
            Keluar
          </button>
        </div>
      </header>

      {/* Area Konten Utama (offset kiri lg:ml-64 untuk sidebar fixed) */}
      <main className="flex-1 min-w-0 lg:ml-64 p-4 sm:p-6 pb-36 lg:pb-20 overflow-x-hidden">
        {isForbiddenForUser ? (
          <div
            role="alert"
            className="max-w-lg mx-auto my-12 p-6 rounded-xl bg-offwhite-card dark:bg-pine-surface border-2 border-brandred text-center"
          >
            <h1 className="font-heading font-extrabold uppercase text-3xl text-brandred dark:text-amber">
              Akses halaman dibatasi
            </h1>
            <p className="mt-2 text-sm text-pine/80 dark:text-offwhite/80">
              Akun <strong>{displayName}</strong> belum diberi izin oleh Owner untuk membuka
              halaman ini. Hubungi Owner jika Anda memerlukan akses tambahan.
            </p>
            <Link
              to={fallbackAllowedPath}
              className="mt-5 inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-sm"
            >
              Buka halaman yang diizinkan
            </Link>
          </div>
        ) : (
          <Outlet />
        )}
      </main>

      {/* Bottom Navigation untuk Mobile */}
      <nav
        aria-label="Navigasi Bawah Mobile"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-pine text-offwhite border-t border-white/15 flex items-center justify-around overflow-x-auto px-2 pt-1.5 pb-16"
      >
        {allowedNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `min-h-[42px] px-2.5 py-1 rounded-lg flex flex-col items-center justify-center text-[11px] font-bold shrink-0 relative ${isActive ? 'bg-amber text-pine' : 'text-offwhite/80'
                }`
              }
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="absolute -top-0.5 right-0.5 px-1.5 rounded-full bg-brandred text-offwhite text-[10px]">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
