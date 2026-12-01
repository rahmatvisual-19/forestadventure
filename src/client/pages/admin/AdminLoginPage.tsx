import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react';
import { apiFetch, setStoredSession } from '../../lib/api';

const REMEMBER_EMAIL_KEY = 'atc_remembered_email';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: any }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, remember_me: rememberMe }),
      });
      try {
        if (rememberMe) {
          localStorage.setItem(REMEMBER_EMAIL_KEY, email.trim().toLowerCase());
        } else {
          localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      } catch {
        // Abaikan jika storage diblokir
      }
      queryClient.clear();
      setStoredSession(res.token, res.user, rememberMe);
      navigate('/admin');
    } catch (err: any) {
      setError(err.message || 'Gagal masuk. Periksa email dan kata sandi Anda.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-pine text-offwhite p-4">
      <div className="w-full max-w-md rounded bg-offwhite text-pine dark:bg-pine-surface dark:text-offwhite border border-offwhite/20 p-6 sm:p-8 shadow-2xl">
        <div className="border-b border-pine/15 dark:border-offwhite/15 pb-4">
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/"
              className="text-xs font-bold uppercase tracking-wider text-pine/70 dark:text-offwhite/70 hover:underline"
            >
              Kembali ke katalog pelanggan
            </Link>
            <img
              src="/logo-forest-adventure.png"
              alt="Logo Forest Adventure"
              className="w-12 h-12 rounded-full object-cover ring-2 ring-amber/70 bg-offwhite shrink-0"
            />
          </div>
          <h1 className="font-heading font-extrabold uppercase text-4xl mt-2 tracking-tight">
            Masuk panel internal
          </h1>
          <p className="text-xs sm:text-sm text-pine/75 dark:text-offwhite/75 mt-1">
            Sistem Manajemen Forest Adventure (Est. 2021)
          </p>
        </div>

        <form onSubmit={handleLogin} className="mt-5 space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded bg-brandred text-offwhite text-xs font-bold">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="login-email" className="block text-xs font-bold uppercase mb-1">
              Alamat email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              placeholder="email@domain.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded bg-white dark:bg-pine-dark border border-pine/30 dark:border-offwhite/30 text-sm"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-bold uppercase mb-1">
              Kata sandi
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="Masukkan kata sandi"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-[44px] pl-3 pr-11 py-2 rounded bg-white dark:bg-pine-dark border border-pine/30 dark:border-offwhite/30 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                title={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-pine/65 dark:text-offwhite/70 hover:text-pine dark:hover:text-amber"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer select-none text-xs sm:text-sm font-medium text-pine/85 dark:text-offwhite/85">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded accent-amber shrink-0"
            />
            <span>Ingat saya (tetap masuk hingga 30 hari)</span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] py-3 rounded bg-amber text-pine font-heading font-extrabold uppercase text-xl tracking-wide hover:bg-amber/90"
          >
            {loading ? 'Memverifikasi...' : 'Masuk sekarang'}
          </button>
        </form>
      </div>
    </div>
  );
}
