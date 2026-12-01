import React, { useState } from 'react';
import { X } from 'lucide-react';
import { mpFetch, MpSession, setMpSession } from './marketplaceApi';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (session: MpSession) => void;
  showToast: (type: 'success' | 'error', message: string) => void;
}

export function AuthModal({ isOpen, onClose, onSuccess, showToast }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [noHp, setNoHp] = useState('');
  const [role, setRole] = useState<'seller' | 'buyer'>('seller');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const session = await mpFetch<MpSession>('/api/marketplace/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setMpSession(session);
        onSuccess(session);
        showToast('success', `Selamat datang, ${session.user.nama}!`);
        onClose();
      } else {
        const session = await mpFetch<MpSession>('/api/marketplace/auth/register', {
          method: 'POST',
          body: JSON.stringify({ nama, email, password, no_hp: noHp, role }),
        });
        setMpSession(session);
        onSuccess(session);
        showToast('success', 'Akun marketplace berhasil dibuat.');
        onClose();
      }
    } catch (err: any) {
      setError(err.message || 'Gagal memproses autentikasi.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword('marketplace123');
    setError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mp-auth-title"
    >
      <div className="w-full max-w-md rounded-xl bg-offwhite dark:bg-pine-dark text-pine dark:text-offwhite border border-pine/20 dark:border-offwhite/15 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-pine text-offwhite flex items-center justify-between">
          <h2 id="mp-auth-title" className="font-heading font-extrabold uppercase text-xl tracking-wide">
            {mode === 'login' ? 'Masuk Akun Marketplace' : 'Daftar Akun Baru'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog autentikasi"
            className="p-1.5 rounded hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-pine/10 dark:bg-pine-surface">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`min-h-[38px] rounded-md text-xs font-bold uppercase transition-colors ${
                mode === 'login'
                  ? 'bg-pine text-offwhite dark:bg-amber dark:text-pine'
                  : 'text-pine/75 dark:text-offwhite/75'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`min-h-[38px] rounded-md text-xs font-bold uppercase transition-colors ${
                mode === 'register'
                  ? 'bg-pine text-offwhite dark:bg-amber dark:text-pine'
                  : 'text-pine/75 dark:text-offwhite/75'
              }`}
            >
              Daftar
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-brandred/10 border border-brandred/40 text-xs font-semibold text-brandred dark:text-amber"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'register' && (
              <>
                <div>
                  <label htmlFor="mp-auth-nama" className="block text-xs font-bold uppercase mb-1">
                    Nama Lengkap *
                  </label>
                  <input
                    id="mp-auth-nama"
                    type="text"
                    required
                    minLength={2}
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Contoh: Andi Pratama"
                    className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-pine-surface border border-pine/25 dark:border-offwhite/20 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="mp-auth-hp" className="block text-xs font-bold uppercase mb-1">
                    Nomor HP / WhatsApp *
                  </label>
                  <input
                    id="mp-auth-hp"
                    type="tel"
                    required
                    minLength={8}
                    value={noHp}
                    onChange={(e) => setNoHp(e.target.value)}
                    placeholder="081234567890"
                    className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-pine-surface border border-pine/25 dark:border-offwhite/20 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="mp-auth-role" className="block text-xs font-bold uppercase mb-1">
                    Peran Akun
                  </label>
                  <select
                    id="mp-auth-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'seller' | 'buyer')}
                    className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-pine-surface border border-pine/25 dark:border-offwhite/20 text-sm font-semibold"
                  >
                    <option value="seller">Penjual & Pembeli (Bisa jual dan beli barang)</option>
                    <option value="buyer">Pembeli Saja</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label htmlFor="mp-auth-email" className="block text-xs font-bold uppercase mb-1">
                Email *
              </label>
              <input
                id="mp-auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-pine-surface border border-pine/25 dark:border-offwhite/20 text-sm"
              />
            </div>

            <div>
              <label htmlFor="mp-auth-pass" className="block text-xs font-bold uppercase mb-1">
                Kata Sandi *
              </label>
              <input
                id="mp-auth-pass"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full min-h-[40px] px-3 rounded-lg bg-white dark:bg-pine-surface border border-pine/25 dark:border-offwhite/20 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-heading font-extrabold uppercase text-base tracking-wide hover:opacity-95 disabled:opacity-50"
            >
              {submitting ? 'Memproses...' : mode === 'login' ? 'Masuk Sekarang' : 'Buat Akun'}
            </button>
          </form>

          {mode === 'login' && (
            <div className="pt-3 border-t border-pine/15 dark:border-offwhite/15 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-pine/70 dark:text-offwhite/70">
                Isi Cepat Akun Demo (Sandi: marketplace123)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => fillDemo('penjual1@campmarket.id')}
                  className="px-2.5 py-1.5 rounded border border-pine/25 dark:border-offwhite/20 text-[11px] font-semibold hover:bg-pine/5 dark:hover:bg-white/5"
                >
                  Penjual 1 (Budi)
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('penjual2@campmarket.id')}
                  className="px-2.5 py-1.5 rounded border border-pine/25 dark:border-offwhite/20 text-[11px] font-semibold hover:bg-pine/5 dark:hover:bg-white/5"
                >
                  Penjual 2 (Sinta)
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo('pembeli@campmarket.id')}
                  className="px-2.5 py-1.5 rounded border border-pine/25 dark:border-offwhite/20 text-[11px] font-semibold hover:bg-pine/5 dark:hover:bg-white/5"
                >
                  Pembeli (Dika)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
