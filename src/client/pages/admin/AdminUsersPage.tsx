import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Eye, EyeOff, Plus, ShieldCheck, Trash2, UserCog } from 'lucide-react';
import { apiFetch, getStoredUser } from '../../lib/api';
import { formatWaktuIndo } from '../../lib/format';
import {
  ADMIN_PAGES,
  AdminPageKey,
  buildDefaultPetugasPermissionsMap,
  buildFullPermissionsMap,
  buildReadOnlyPermissionsMap,
  CRUD_ACTION_LABELS,
  CRUD_SHORT_LABELS,
  CrudAction,
  getAllowedPagesFromMap,
  hasPagePermission,
  isFullAdminPermissions,
  PagePermissionsMap,
} from '../../../shared/permissions';

interface ManagedUser {
  id: number;
  nama: string;
  email: string;
  no_hp?: string;
  role: 'admin' | 'petugas';
  akses_halaman: AdminPageKey[];
  akses_crud: PagePermissionsMap;
  aktif: boolean;
  dibuat_pada: string;
}

const PAGE_LABEL_MAP = new Map(ADMIN_PAGES.map((p) => [p.key, p.label]));

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const currentUser = getStoredUser();

  const canCreate = hasPagePermission(currentUser?.akses_crud, currentUser?.role, 'pengguna', 'create');
  const canUpdate = hasPagePermission(currentUser?.akses_crud, currentUser?.role, 'pengguna', 'update');
  const canDelete = hasPagePermission(currentUser?.akses_crud, currentUser?.role, 'pengguna', 'delete');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [noHp, setNoHp] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<'admin' | 'petugas'>('petugas');
  const [permMap, setPermMap] = useState<PagePermissionsMap>(buildDefaultPetugasPermissionsMap());
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const usersQuery = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => apiFetch<{ users: ManagedUser[] }>('/api/admin/users'),
  });

  const users = usersQuery.data?.users || [];

  const openAddModal = () => {
    setEditingUser(null);
    setNama('');
    setEmail('');
    setNoHp('');
    setPassword('');
    setShowPassword(false);
    setRole('petugas');
    setPermMap(buildDefaultPetugasPermissionsMap());
    setError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (u: ManagedUser) => {
    setEditingUser(u);
    setNama(u.nama);
    setEmail(u.email);
    setNoHp(u.no_hp || '');
    setPassword('');
    setShowPassword(false);
    setRole(u.role);
    setPermMap(
      u.akses_crud && Object.keys(u.akses_crud).length > 0
        ? JSON.parse(JSON.stringify(u.akses_crud))
        : u.role === 'admin'
        ? buildFullPermissionsMap()
        : buildDefaultPetugasPermissionsMap()
    );
    setError(null);
    setIsModalOpen(true);
  };

  const toggleWholePage = (pageKey: AdminPageKey, availableActions: CrudAction[]) => {
    setPermMap((prev) => {
      const next = { ...prev };
      const current = next[pageKey] || [];
      if (current.length > 0) {
        delete next[pageKey];
      } else {
        next[pageKey] = [...availableActions];
      }
      return next;
    });
  };

  const togglePageAction = (
    pageKey: AdminPageKey,
    action: CrudAction,
    availableActions: CrudAction[]
  ) => {
    setPermMap((prev) => {
      const next = { ...prev };
      const current = new Set<CrudAction>(next[pageKey] || []);

      if (action === 'read') {
        if (current.has('read')) {
          delete next[pageKey];
        } else {
          next[pageKey] = ['read'];
        }
        return next;
      }

      if (current.has(action)) {
        current.delete(action);
      } else {
        current.add(action);
        current.add('read');
      }

      if (current.size === 0) {
        delete next[pageKey];
      } else {
        next[pageKey] = availableActions.filter((a) => current.has(a));
      }
      return next;
    });
  };

  const handleRoleChangeInForm = (nextRole: 'admin' | 'petugas') => {
    setRole(nextRole);
    if (!editingUser) {
      setPermMap(
        nextRole === 'admin' ? buildFullPermissionsMap() : buildDefaultPetugasPermissionsMap()
      );
    }
  };

  const selectedPageCount = getAllowedPagesFromMap(permMap).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedPageCount === 0) {
      setError('Pilih minimal 1 halaman yang boleh diakses oleh pengguna ini.');
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        await apiFetch(`/api/admin/users/${editingUser.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            nama,
            email,
            no_hp: noHp,
            role,
            akses_crud: permMap,
            ...(password.trim().length >= 6 ? { password } : {}),
          }),
        });
        setBanner({
          type: 'success',
          text: `Hak akses CRUD dan data akun "${nama}" berhasil diperbarui.`,
        });
      } else {
        await apiFetch('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            nama,
            email,
            no_hp: noHp,
            password,
            role,
            akses_crud: permMap,
          }),
        });
        setBanner({
          type: 'success',
          text: `Akun pengguna "${nama}" berhasil ditambahkan dengan akses ${selectedPageCount} halaman.`,
        });
      }
      setIsModalOpen(false);
      usersQuery.refetch();
      queryClient.invalidateQueries({ queryKey: ['auth-me'] });
    } catch (err: any) {
      setError(err.message || 'Gagal menyimpan data pengguna.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u: ManagedUser) => {
    setBanner(null);
    try {
      await apiFetch(`/api/admin/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({ aktif: !u.aktif }),
      });
      setBanner({
        type: 'success',
        text: `Akun "${u.nama}" ${u.aktif ? 'dinonaktifkan' : 'diaktifkan kembali'}.`,
      });
      usersQuery.refetch();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Gagal mengubah status akun.' });
    }
  };

  const handleDeleteUser = async (u: ManagedUser) => {
    setBanner(null);
    try {
      await apiFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
      setBanner({ type: 'success', text: `Akun "${u.nama}" berhasil dihapus.` });
      usersQuery.refetch();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Gagal menghapus akun.' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-heading font-extrabold uppercase text-4xl tracking-tight">
            Pengelolaan akun &amp; hak akses CRUD
          </h1>
          <p className="text-xs sm:text-sm text-pine/75 dark:text-offwhite/70 mt-0.5">
            Tambah pengguna dan tentukan halaman serta izin aksi CRUD (Lihat, Tambah, Ubah, Hapus)
            secara detail untuk setiap akun.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine font-bold text-xs uppercase tracking-wider inline-flex items-center gap-1.5 self-start sm:self-auto hover:opacity-95"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah akun pengguna</span>
          </button>
        )}
      </div>

      {banner && (
        <div
          role="status"
          className={`p-3.5 rounded-xl text-xs sm:text-sm font-bold border ${
            banner.type === 'success'
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
              : 'bg-brandred/15 text-brandred dark:text-amber border-brandred/40'
          }`}
        >
          {banner.text}
        </div>
      )}

      <div className="rounded-xl bg-offwhite-card dark:bg-[#12261b] border border-pine/15 dark:border-white/10 overflow-hidden">
        {usersQuery.isLoading ? (
          <div className="p-8 text-center">
            <p className="font-heading font-bold uppercase text-xl">Memuat daftar pengguna...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border-collapse min-w-[920px]">
              <thead>
                <tr className="bg-pine/[0.04] dark:bg-white/[0.03] border-b border-pine/10 dark:border-white/10 text-left text-[11px] uppercase font-bold tracking-wider text-pine/65 dark:text-offwhite/55">
                  <th className="py-3.5 px-4">Nama &amp; Email</th>
                  <th className="py-3.5 px-4">Role</th>
                  <th className="py-3.5 px-4">Hak Akses Halaman &amp; CRUD</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Terdaftar</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-pine/10 dark:divide-white/[0.07]">
                {users.map((u) => {
                  const fullAccess = isFullAdminPermissions(u.akses_crud || {});
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <tr
                      key={u.id}
                      className="hover:bg-pine/[0.03] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <p className="font-bold">
                          {u.nama}{' '}
                          {isSelf && (
                            <span className="text-[10px] font-bold uppercase text-amber ml-1">
                              (Anda)
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-pine/70 dark:text-offwhite/70">{u.email}</p>
                        {u.no_hp && (
                          <p className="text-[11px] text-pine/60 dark:text-amber/85 tabular-nums mt-0.5">
                            HP: {u.no_hp}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-amber/20 text-pine dark:bg-amber/15 dark:text-amber border border-amber/35 text-[11px] font-bold uppercase tracking-wide">
                          {u.role === 'admin' ? 'Owner / Admin' : 'Staf / Petugas'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        {fullAccess ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Semua Halaman (CRUD Penuh)
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {u.akses_halaman.map((key) => {
                              const acts = u.akses_crud?.[key] || ['read'];
                              const shortCodes = acts
                                .map((a) => CRUD_SHORT_LABELS[a])
                                .join('');
                              return (
                                <span
                                  key={key}
                                  title={`${PAGE_LABEL_MAP.get(key) || key}: ${acts
                                    .map((a) => CRUD_ACTION_LABELS[a])
                                    .join(', ')}`}
                                  className="px-2 py-0.5 rounded bg-pine/10 dark:bg-white/10 text-[10px] font-bold inline-flex items-center gap-1"
                                >
                                  <span>{PAGE_LABEL_MAP.get(key) || key}</span>
                                  <span className="px-1 rounded bg-amber/25 text-pine dark:text-amber text-[9px]">
                                    {shortCodes}
                                  </span>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide ${
                            u.aktif
                              ? 'bg-brandgreen/15 text-brandgreen dark:bg-emerald-500/15 dark:text-emerald-300 border border-brandgreen/30 dark:border-emerald-400/30'
                              : 'bg-brandred/15 text-brandred dark:bg-red-500/15 dark:text-red-300 border border-brandred/30 dark:border-red-400/30'
                          }`}
                        >
                          {u.aktif ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs tabular-nums text-pine/75 dark:text-offwhite/75 whitespace-nowrap">
                        {formatWaktuIndo(u.dibuat_pada)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="px-3 py-1.5 rounded-lg bg-amber text-pine text-xs font-bold inline-flex items-center gap-1 hover:bg-amber/90"
                            >
                              <UserCog className="w-3.5 h-3.5" />
                              Atur Akses
                            </button>
                          )}
                          {!isSelf && canUpdate && (
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                u.aktif
                                  ? 'border-brandred/35 text-brandred dark:border-red-400/35 dark:text-red-300 bg-brandred/[0.06] dark:bg-red-500/[0.1] hover:bg-brandred/15'
                                  : 'border-brandgreen/35 text-brandgreen dark:border-emerald-400/35 dark:text-emerald-300 bg-brandgreen/[0.08] dark:bg-emerald-500/[0.12] hover:bg-brandgreen/15'
                              }`}
                            >
                              {u.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          )}
                          {!isSelf && canDelete && (
                            <button
                              type="button"
                              aria-label={`Hapus akun ${u.nama}`}
                              onClick={() => handleDeleteUser(u)}
                              className="p-1.5 rounded-lg border border-brandred/35 text-brandred dark:text-red-300 hover:bg-brandred/15"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Ubah Pengguna & Matriks Hak Akses Halaman + CRUD */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-user-title"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-xl bg-offwhite dark:bg-pine-dark border border-pine/25 shadow-2xl overflow-hidden"
          >
            <div className="shrink-0 px-6 py-4 border-b border-pine/15 dark:border-white/10 flex items-center justify-between gap-2">
              <h2 id="modal-user-title" className="font-heading font-extrabold uppercase text-2xl">
                {editingUser ? `Atur Akses CRUD: ${editingUser.nama}` : 'Tambah akun pengguna baru'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="min-h-[34px] px-3 rounded border border-pine/30 dark:border-white/25 text-xs font-bold"
              >
                Tutup
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {error && (
                <div role="alert" className="p-3 rounded-lg bg-brandred text-offwhite text-xs font-bold">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="usr-nama" className="block text-xs font-bold uppercase mb-1">
                    Nama lengkap *
                  </label>
                  <input
                    id="usr-nama"
                    type="text"
                    required
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Contoh: Siti Kasir"
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-white dark:bg-pine-surface border border-pine/30 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="usr-email" className="block text-xs font-bold uppercase mb-1">
                    Email *
                  </label>
                  <input
                    id="usr-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staf@forestadventure.id"
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-white dark:bg-pine-surface border border-pine/30 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="usr-hp" className="block text-xs font-bold uppercase mb-1">
                    Nomor HP / WhatsApp
                  </label>
                  <input
                    id="usr-hp"
                    type="tel"
                    value={noHp}
                    onChange={(e) => setNoHp(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-white dark:bg-pine-surface border border-pine/30 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="usr-role" className="block text-xs font-bold uppercase mb-1">
                    Label Role *
                  </label>
                  <select
                    id="usr-role"
                    value={role}
                    onChange={(e) => handleRoleChangeInForm(e.target.value as 'admin' | 'petugas')}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-white dark:bg-pine-surface border border-pine/30 text-sm font-bold"
                  >
                    <option value="petugas">Staf / Petugas (Akses Kustom)</option>
                    <option value="admin">Owner / Admin (Akses Penuh / Kustom)</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="usr-pass" className="block text-xs font-bold uppercase mb-1">
                    {editingUser ? 'Kata sandi baru (opsional)' : 'Kata sandi awal (min. 6 karakter) *'}
                  </label>
                  <div className="relative">
                    <input
                      id="usr-pass"
                      type={showPassword ? 'text' : 'password'}
                      required={!editingUser}
                      minLength={editingUser ? 0 : 6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={editingUser ? 'Kosongkan jika tidak diganti' : 'Minimal 6 karakter'}
                      className="w-full min-h-[40px] pl-3 pr-11 py-1.5 rounded-lg bg-white dark:bg-pine-surface border border-pine/30 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      title={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-pine/65 dark:text-offwhite/70 hover:text-pine dark:hover:text-amber"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Matriks Hak Akses Halaman & CRUD */}
              <div className="p-4 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-white/10 space-y-3">
                <div>
                  <span className="block text-xs font-extrabold uppercase tracking-wider">
                    Matriks Hak Akses Halaman &amp; Aksi CRUD ({selectedPageCount} /{' '}
                    {ADMIN_PAGES.length} halaman aktif)
                  </span>
                  <span className="text-[11px] text-pine/70 dark:text-offwhite/65">
                    Pilih halaman lalu tentukan aksi apa saja yang boleh dilakukan (R = Lihat, C =
                    Tambah, U = Ubah, D = Hapus).
                  </span>
                </div>

                {/* Preset Cepat */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPermMap(buildFullPermissionsMap())}
                    className="px-2.5 py-1 rounded-md bg-amber/20 text-pine dark:text-amber border border-amber/40 text-[11px] font-bold hover:bg-amber/30"
                  >
                    Semua Penuh (CRUD)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPermMap(buildReadOnlyPermissionsMap())}
                    className="px-2.5 py-1 rounded-md border border-pine/25 dark:border-white/20 text-[11px] font-bold hover:bg-pine/5"
                  >
                    Hanya Lihat (Read-Only)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPermMap(buildDefaultPetugasPermissionsMap())}
                    className="px-2.5 py-1 rounded-md border border-pine/25 dark:border-white/20 text-[11px] font-bold hover:bg-pine/5"
                  >
                    Operasional
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPermMap({
                        dashboard: ['read'],
                        alat: ['read', 'create', 'update'],
                        jual_beli: ['read', 'create', 'update'],
                      })
                    }
                    className="px-2.5 py-1 rounded-md border border-pine/25 dark:border-white/20 text-[11px] font-bold hover:bg-pine/5"
                  >
                    Gudang &amp; Katalog (Tanpa Hapus)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPermMap({
                        dashboard: ['read'],
                        pesanan: ['read'],
                        invoice: ['read', 'create', 'update'],
                        laporan: ['read'],
                      })
                    }
                    className="px-2.5 py-1 rounded-md border border-pine/25 dark:border-white/20 text-[11px] font-bold hover:bg-pine/5"
                  >
                    Keuangan &amp; Kasir
                  </button>
                </div>

                {/* Daftar 9 Halaman dengan Toggle CRUD Individual */}
                <div className="space-y-2">
                  {ADMIN_PAGES.map((page) => {
                    const granted = permMap[page.key] || [];
                    const isPageEnabled = granted.length > 0;
                    return (
                      <div
                        key={page.key}
                        className={`p-3 rounded-lg border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                          isPageEnabled
                            ? 'bg-amber/10 border-amber/60'
                            : 'bg-white/60 dark:bg-pine-dark border-pine/15 dark:border-white/10 opacity-75'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleWholePage(page.key, page.availableActions)}
                          className="flex items-start gap-2.5 text-left min-w-0"
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                              isPageEnabled
                                ? 'bg-amber border-amber text-pine'
                                : 'border-pine/35 dark:border-white/30'
                            }`}
                          >
                            {isPageEnabled && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-bold leading-tight">
                              {page.label}
                            </span>
                            <span className="block text-[10px] text-pine/70 dark:text-offwhite/65 mt-0.5">
                              {page.description}
                            </span>
                          </span>
                        </button>

                        {/* Pill Toggle Aksi CRUD */}
                        <div className="flex flex-wrap items-center gap-1.5 pl-6 sm:pl-0 shrink-0">
                          {page.availableActions.map((act) => {
                            const active = granted.includes(act);
                            const label = page.actionLabels?.[act] || CRUD_ACTION_LABELS[act];
                            const short = CRUD_SHORT_LABELS[act];
                            return (
                              <button
                                key={act}
                                type="button"
                                onClick={() =>
                                  togglePageAction(page.key, act, page.availableActions)
                                }
                                aria-pressed={active}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-all inline-flex items-center gap-1 ${
                                  active
                                    ? act === 'delete'
                                      ? 'bg-brandred text-white border-brandred'
                                      : 'bg-pine text-offwhite dark:bg-amber dark:text-pine border-pine dark:border-amber'
                                    : 'bg-white/80 dark:bg-pine-surface border-pine/25 dark:border-white/20 text-pine/70 dark:text-offwhite/70 hover:border-pine/50'
                                }`}
                              >
                                <span className="opacity-75 text-[10px]">{short}</span>
                                <span>{label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="shrink-0 px-6 py-4 border-t border-pine/15 dark:border-white/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="min-h-[40px] px-4 py-1.5 rounded-lg border border-pine/30 dark:border-white/25 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-5 py-1.5 rounded-lg bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold uppercase disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : editingUser ? 'Simpan Hak Akses' : 'Simpan Pengguna'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
