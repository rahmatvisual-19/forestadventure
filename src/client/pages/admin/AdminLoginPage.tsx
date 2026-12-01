import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, setStoredSession } from '../../lib/api';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('admin@adventuretimecamp.id');
  const [password, setPassword] = useState('AdminCamp2026!');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: any }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      queryClient.clear();
      setStoredSession(res.token, res.user);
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

        {/* Tombol Isi Cepat Akun Seed */}
        <div className="mt-4 p-3 rounded bg-offwhite-muted dark:bg-pine-dark text-xs space-y-2 border border-pine/15">
          <span className="block font-bold uppercase">Akun demo siap pakai:</span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setEmail('admin@adventuretimecamp.id');
                setPassword('AdminCamp2026!');
              }}
              className="px-2.5 py-1.5 rounded bg-pine text-offwhite font-bold hover:opacity-90"
            >
              Isi akun Admin (Akses penuh)
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('petugas@adventuretimecamp.id');
                setPassword('PetugasCamp2026!');
              }}
              className="px-2.5 py-1.5 rounded border border-pine dark:border-offwhite font-bold hover:bg-pine/10"
            >
              Isi akun Petugas (Operasional)
            </button>
          </div>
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
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded bg-white dark:bg-pine-dark border border-pine/30 dark:border-offwhite/30 text-sm"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-bold uppercase mb-1">
              Kata sandi
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded bg-white dark:bg-pine-dark border border-pine/30 dark:border-offwhite/30 text-sm"
            />
          </div>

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
