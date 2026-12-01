import React, { useState, useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getStoredUser } from '../../lib/api';
import { JAMINAN_OPTIONS } from '../../lib/cart';
import {
  buildWhatsAppUrl,
  formatRupiah,
  formatTanggalIndo,
  formatWaktuIndo,
  getOrderStatusBadgeClass,
  getOrderStatusLabel,
  getPaymentStatusBadgeClass,
  getPaymentStatusLabel,
} from '../../lib/format';
import {
  calculateDeposit,
  calculateDepositResolution,
  calculateDurationDays,
  calculateInvoiceSummary,
  calculateLateDays,
  calculateLateFee,
  calculateOrderSubtotal,
  getTodayDateString,
} from '../../../shared/businessRules';

const QUICK_REJECT_REASONS = [
  'Stok tidak tersedia pada tanggal yang dipilih.',
  'Jadwal tanggal sewa penuh untuk unit tersebut.',
  'Data pemesanan atau nomor identitas belum lengkap.',
];

export function AdminOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const user = getStoredUser();
  const isAdmin = user?.role === 'admin';

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  // State Dialog Konfirmasi
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [confirmNote, setConfirmNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // State Dialog Tolak
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState(QUICK_REJECT_REASONS[0]);

  // State Dialog Ubah Pesanan (Sebelum Dikonfirmasi)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editTanggalAmbil, setEditTanggalAmbil] = useState('');
  const [editTanggalKembali, setEditTanggalKembali] = useState('');
  const [editJenisJaminan, setEditJenisJaminan] = useState('KTP Asli');
  const [editItems, setEditItems] = useState<
    Array<{
      item_id: number;
      nama: string;
      harga: number;
      harga_hari_2?: number | null;
      harga_hari_3_dst?: number | null;
      qty: number;
    }>
  >([]);

  // State Dialog Buat Invoice
  const [isCreateInvoiceOpen, setIsCreateInvoiceOpen] = useState(false);
  const [invBiayaAntar, setInvBiayaAntar] = useState(0);
  const [invDiskonTipe, setInvDiskonTipe] = useState<'nominal' | 'persen'>('nominal');
  const [invDiskonInput, setInvDiskonInput] = useState(0);
  const [invJatuhTempo, setInvJatuhTempo] = useState('');

  // State Dialog Catat Pembayaran
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<any | null>(null);
  const [payNominal, setPayNominal] = useState(0);
  const [payMetode, setPayMetode] = useState<'TUNAI' | 'TRANSFER'>('TUNAI');
  const [payTanggal, setPayTanggal] = useState(getTodayDateString());
  const [payCatatan, setPayCatatan] = useState('');

  // State Dialog Revisi Invoice
  const [reviseModalInvoice, setReviseModalInvoice] = useState<any | null>(null);
  const [revBiayaAntar, setRevBiayaAntar] = useState(0);
  const [revDiskon, setRevDiskon] = useState(0);
  const [revDenda, setRevDenda] = useState(0);
  const [revBiayaKerusakan, setRevBiayaKerusakan] = useState(0);
  const [revAlasan, setRevAlasan] = useState('');

  // State Dialog Pengembalian Alat (E5)
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [retTanggalAktual, setRetTanggalAktual] = useState(getTodayDateString());
  const [retItems, setRetItems] = useState<
    Array<{
      item_id: number;
      nama: string;
      qty: number;
      harga_satuan: number;
      checked: boolean;
      kondisi: 'BAIK' | 'RUSAK' | 'HILANG';
      catatan: string;
      biaya_kerusakan: number;
    }>
  >([]);

  const detailQuery = useQuery({
    queryKey: ['admin-order-detail', id],
    queryFn: () =>
      apiFetch<{
        order: any;
        availability: any[];
        has_conflict: boolean;
        catalog_items: Array<{
          id: number;
          nama: string;
          kategori: string;
          harga_per_hari: number;
          harga_hari_2?: number | null;
          harga_hari_3_dst?: number | null;
          stok_total: number;
          stok_tersedia: number;
        }>;
        settings: Record<string, string>;
      }>(`/api/admin/orders/${id}`),
    enabled: Boolean(id),
  });

  const order = detailQuery.data?.order;
  const availability = detailQuery.data?.availability || [];
  const hasConflict = detailQuery.data?.has_conflict || false;
  const catalogItems = detailQuery.data?.catalog_items || [];
  const settings = detailQuery.data?.settings || {};

  useEffect(() => {
    if (order) {
      setConfirmNote(order.catatan || '');
      setEditTanggalAmbil(order.tanggal_ambil);
      setEditTanggalKembali(order.tanggal_kembali);
      setEditJenisJaminan(order.jenis_jaminan || 'KTP Asli');
      setEditItems(
        order.order_items.map((oi: any) => ({
          item_id: oi.item_id,
          nama: oi.item?.nama,
          harga: oi.harga_satuan,
          harga_hari_2: oi.item?.harga_hari_2 ?? null,
          harga_hari_3_dst: oi.item?.harga_hari_3_dst ?? null,
          qty: oi.qty,
        }))
      );
      setInvJatuhTempo(order.tanggal_ambil);
      setRetItems(
        order.order_items.map((oi: any) => ({
          item_id: oi.item_id,
          nama: oi.item?.nama,
          qty: oi.qty,
          harga_satuan: oi.harga_satuan,
          checked: true,
          kondisi: 'BAIK',
          catatan: '',
          biaya_kerusakan: 0,
        }))
      );
    }
  }, [order]);

  const refreshAll = () => {
    detailQuery.refetch();
    queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['admin-badge-poll'] });
  };

  // Perhitungan otomatis untuk form Ubah Pesanan
  const editDuration = useMemo(() => {
    try {
      return calculateDurationDays(editTanggalAmbil, editTanggalKembali);
    } catch {
      return 1;
    }
  }, [editTanggalAmbil, editTanggalKembali]);

  const editSubtotal = useMemo(() => {
    if (editItems.length === 0) return 0;
    return calculateOrderSubtotal(
      editItems.map((i) => ({
        harga_per_hari: i.harga,
        harga_hari_2: i.harga_hari_2,
        harga_hari_3_dst: i.harga_hari_3_dst,
        qty: i.qty,
      })),
      editDuration
    );
  }, [editItems, editDuration]);

  const editDeposit = useMemo(
    () => calculateDeposit(editSubtotal, Number(settings.persentase_deposit || 20)),
    [editSubtotal, settings.persentase_deposit]
  );

  // Perhitungan otomatis untuk layar Pengembalian (E5)
  const persentaseDenda = Number(settings.persentase_denda || 50);
  const returnLateDays = useMemo(() => {
    if (!order) return 0;
    return calculateLateDays(order.tanggal_kembali, retTanggalAktual);
  }, [order, retTanggalAktual]);

  const returnLateFee = useMemo(() => {
    if (!order) return 0;
    return calculateLateFee(
      retItems.map((r) => ({ harga_per_hari: r.harga_satuan, qty: r.qty })),
      returnLateDays,
      persentaseDenda
    );
  }, [order, retItems, returnLateDays, persentaseDenda]);

  const returnDamageFee = useMemo(
    () => retItems.reduce((s, r) => s + Math.max(0, Number(r.biaya_kerusakan || 0)), 0),
    [retItems]
  );

  const returnDepositCalc = useMemo(() => {
    if (!order) return null;
    return calculateDepositResolution(order.deposit, returnLateFee + returnDamageFee);
  }, [order, returnLateFee, returnDamageFee]);

  if (detailQuery.isLoading) {
    return (
      <div className="p-8 text-center rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15">
        <p className="font-heading font-bold uppercase text-2xl">Memuat rincian pesanan...</p>
      </div>
    );
  }

  if (detailQuery.isError || !order) {
    return (
      <div className="p-6 rounded bg-brandred text-offwhite">
        <p className="font-bold">
          {(detailQuery.error as Error)?.message || 'Pesanan tidak ditemukan.'}
        </p>
        <Link
          to="/admin/pesanan"
          className="mt-3 inline-block px-4 py-2 rounded bg-offwhite text-pine font-bold text-xs"
        >
          Kembali ke daftar pesanan
        </Link>
      </div>
    );
  }

  const mainInvoice = order.invoices?.find((i: any) => i.jenis === 'UTAMA');
  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const mainInvoiceLink = mainInvoice
    ? `${originUrl}/invoice/${encodeURIComponent(mainInvoice.nomor)}?token=${encodeURIComponent(
      mainInvoice.token_publik
    )}`
    : `${originUrl}/cek-pesanan?kode=${encodeURIComponent(order.kode)}`;

  const waVars = {
    nama: order.customer?.nama || '',
    kode: order.kode,
    tanggal_ambil: formatTanggalIndo(order.tanggal_ambil),
    tanggal_kembali: formatTanggalIndo(order.tanggal_kembali),
    total: formatRupiah(
      mainInvoice ? mainInvoice.total : order.subtotal + order.deposit
    ),
    alasan: order.alasan_penolakan || 'Stok tidak mencukupi pada tanggal tersebut',
    link_invoice: mainInvoiceLink,
  };

  // Handler Konfirmasi Pesanan
  const handleConfirmOrder = async () => {
    setActionError(null);
    setActionSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/orders/${order.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ catatan: confirmNote }),
      });
      setIsConfirmModalOpen(false);
      setActionSuccess('Pesanan berhasil dikonfirmasi dan stok untuk tanggal sewa telah dikunci.');
      refreshAll();
    } catch (err: any) {
      setActionError(err.message);
      setIsConfirmModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler Tolak Pesanan
  const handleRejectOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/orders/${order.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ alasan_penolakan: rejectReason }),
      });
      setIsRejectModalOpen(false);
      setActionSuccess('Pesanan telah ditolak dan alasan penolakan disimpan.');
      refreshAll();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler Ubah Pesanan
  const handleSaveEditOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/orders/${order.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          tanggal_ambil: editTanggalAmbil,
          tanggal_kembali: editTanggalKembali,
          jenis_jaminan: editJenisJaminan,
          items: editItems.map((i) => ({ item_id: i.item_id, qty: i.qty })),
        }),
      });
      setIsEditModalOpen(false);
      setActionSuccess(
        'Rincian barang, jumlah, dan jadwal pesanan berhasil diperbarui (invoice disinkronkan).'
      );
      refreshAll();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler Tandai Diambil
  const handlePickupOrder = async () => {
    setActionError(null);
    setActionSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/orders/${order.id}/pickup`, {
        method: 'POST',
        body: JSON.stringify({
          catatan: `Diserahkan kepada pelanggan oleh ${user?.nama}.`,
        }),
      });
      setActionSuccess('Status pesanan diperbarui menjadi Sedang disewa.');
      refreshAll();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler Batalkan Pesanan
  const handleCancelOrder = async () => {
    setActionError(null);
    setActionSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/orders/${order.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({
          alasan: 'Dibatalkan melalui panel admin dan stok dilepas.',
        }),
      });
      setActionSuccess('Pesanan telah dibatalkan.');
      refreshAll();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler Buat Invoice Utama
  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setSubmitting(true);
    try {
      const diskonNominal =
        invDiskonTipe === 'persen'
          ? Math.round((order.subtotal * Math.min(100, Math.max(0, invDiskonInput))) / 100)
          : Math.max(0, Math.round(invDiskonInput));

      await apiFetch(`/api/admin/orders/${order.id}/invoices`, {
        method: 'POST',
        body: JSON.stringify({
          jenis: 'UTAMA',
          biaya_antar: invBiayaAntar,
          diskon: diskonNominal,
          jatuh_tempo: invJatuhTempo || order.tanggal_ambil,
        }),
      });
      setIsCreateInvoiceOpen(false);
      setActionSuccess('Invoice utama berhasil diterbitkan.');
      refreshAll();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler Catat Pembayaran
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalInvoice) return;
    setActionError(null);
    setActionSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/invoices/${paymentModalInvoice.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          nominal: payNominal,
          metode: payMetode,
          tanggal: payTanggal,
          catatan: payCatatan,
        }),
      });
      setPaymentModalInvoice(null);
      setActionSuccess('Pembayaran berhasil dicatat dan sisa tagihan diperbarui.');
      refreshAll();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler Tandai Lunas Cepat
  const handleMarkInvoicePaid = async (inv: any, sisaTagihan: number) => {
    if (sisaTagihan <= 0) return;
    setActionError(null);
    setActionSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/invoices/${inv.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          nominal: sisaTagihan,
          metode: 'TUNAI',
          tanggal: getTodayDateString(),
          catatan: 'Pelunasan penuh ditandai oleh admin',
        }),
      });
      setActionSuccess(`Invoice ${inv.nomor} telah ditandai Lunas.`);
      refreshAll();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler Revisi Invoice
  const handleReviseInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviseModalInvoice) return;
    setActionError(null);
    setActionSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/invoices/${reviseModalInvoice.id}/revise`, {
        method: 'PUT',
        body: JSON.stringify({
          biaya_antar: revBiayaAntar,
          diskon: revDiskon,
          denda: revDenda,
          biaya_kerusakan: revBiayaKerusakan,
          alasan_revisi: revAlasan,
        }),
      });
      setReviseModalInvoice(null);
      setActionSuccess('Revisi invoice berhasil disimpan dan dicatat ke riwayat pesanan.');
      refreshAll();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handler Proses Pengembalian (E5)
  const handleProcessReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (retItems.some((r) => !r.checked)) {
      setActionError('Centang seluruh item pada daftar pemeriksaan sebelum menyimpan pengembalian.');
      return;
    }
    setActionError(null);
    setActionSuccess(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/orders/${order.id}/return`, {
        method: 'POST',
        body: JSON.stringify({
          tanggal_kembali_aktual: retTanggalAktual,
          items: retItems.map((r) => ({
            item_id: r.item_id,
            qty: r.qty,
            kondisi: r.kondisi,
            catatan: r.catatan,
            biaya_kerusakan: r.biaya_kerusakan,
          })),
        }),
      });
      setIsReturnModalOpen(false);
      setActionSuccess(
        'Pengembalian alat berhasil disimpan. Status pesanan menjadi Selesai dan stok telah diperbarui.'
      );
      refreshAll();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Atas & Navigasi Kembali */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-pine/15 dark:border-offwhite/15">
        <div>
          <Link
            to="/admin/pesanan"
            className="text-xs font-bold uppercase tracking-wider text-pine/70 dark:text-offwhite/70 hover:underline"
          >
            Kembali ke inbox pesanan
          </Link>
          <div className="flex flex-wrap items-center gap-3 mt-1">
            <h1 className="font-heading font-extrabold uppercase text-4xl tabular-nums">
              Pesanan {order.kode}
            </h1>
            <span
              className={`px-3 py-1 rounded text-xs font-bold uppercase tracking-wider ${getOrderStatusBadgeClass(
                order.status_efektif
              )}`}
            >
              {getOrderStatusLabel(order.status_efektif)}
            </span>
          </div>
        </div>

        {/* Aksi Sesuai Status (Tombol Hanya Muncul Jika Valid) */}
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && order.status === 'MENUNGGU_KONFIRMASI' && (
            <>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(true)}
                className="min-h-[42px] px-3.5 py-2 rounded border border-pine dark:border-offwhite font-bold text-xs uppercase tracking-wider"
              >
                Ubah pesanan
              </button>
              <button
                type="button"
                onClick={() => setIsRejectModalOpen(true)}
                className="min-h-[42px] px-3.5 py-2 rounded bg-brandred text-offwhite font-bold text-xs uppercase tracking-wider"
              >
                Tolak pesanan
              </button>
              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(true)}
                className="min-h-[42px] px-4 py-2 rounded bg-brandgreen text-offwhite font-bold text-xs uppercase tracking-wider"
              >
                Konfirmasi pesanan
              </button>
            </>
          )}

          {order.status === 'DIKONFIRMASI' && (
            <>
              {isAdmin && !mainInvoice && (
                <button
                  type="button"
                  onClick={() => setIsCreateInvoiceOpen(true)}
                  className="min-h-[42px] px-4 py-2 rounded bg-amber text-pine font-extrabold text-xs uppercase tracking-wider"
                >
                  Buat invoice
                </button>
              )}
              <button
                type="button"
                onClick={handlePickupOrder}
                disabled={submitting}
                className="min-h-[42px] px-4 py-2 rounded bg-pine text-offwhite dark:bg-offwhite dark:text-pine font-bold text-xs uppercase tracking-wider"
              >
                Tandai diambil
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleCancelOrder}
                  disabled={submitting}
                  className="min-h-[42px] px-3.5 py-2 rounded bg-brandred text-offwhite font-bold text-xs uppercase tracking-wider"
                >
                  Batalkan pesanan
                </button>
              )}
            </>
          )}

          {order.status === 'SEDANG_DISEWA' && (
            <>
              {isAdmin && !mainInvoice && (
                <button
                  type="button"
                  onClick={() => setIsCreateInvoiceOpen(true)}
                  className="min-h-[42px] px-4 py-2 rounded bg-amber text-pine font-extrabold text-xs uppercase tracking-wider"
                >
                  Buat invoice
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsReturnModalOpen(true)}
                className="min-h-[42px] px-4 py-2 rounded bg-brandgreen text-offwhite font-bold text-xs uppercase tracking-wider"
              >
                Proses pengembalian
              </button>
            </>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {actionError && (
        <div role="alert" className="p-4 rounded bg-brandred text-offwhite text-sm font-bold">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div role="status" className="p-4 rounded bg-brandgreen text-offwhite text-sm font-bold">
          {actionSuccess}
        </div>
      )}

      {/* Panel Cek Ketersediaan & Deteksi Bentrok Tanggal */}
      <section
        className={`p-5 rounded border-2 ${hasConflict && order.status === 'MENUNGGU_KONFIRMASI'
            ? 'bg-brandred/10 border-brandred text-brandred dark:text-offwhite'
            : 'bg-offwhite-card dark:bg-pine-surface border-pine/20 dark:border-offwhite/20'
          }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-heading font-bold uppercase text-2xl">
              Panel cek ketersediaan stok ({formatTanggalIndo(order.tanggal_ambil)} s/d{' '}
              {formatTanggalIndo(order.tanggal_kembali)})
            </h2>
            {hasConflict && order.status === 'MENUNGGU_KONFIRMASI' ? (
              <p className="text-xs sm:text-sm font-bold text-brandred dark:text-amber mt-0.5">
                Peringatan bentrok: Satu atau lebih item pada pesanan ini melebihi sisa stok yang
                tersedia pada tanggal tersebut. Server akan menolak konfirmasi.
              </p>
            ) : (
              <p className="text-xs text-pine/75 dark:text-offwhite/75 mt-0.5">
                Membandingkan kebutuhan pesanan ini dengan pesanan lain yang berstatus Dikonfirmasi
                atau Sedang disewa pada tanggal beririsan.
              </p>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm border-collapse">
            <thead>
              <tr className="border-b border-pine/15 text-left uppercase text-xs font-bold">
                <th className="py-2 pr-3">Nama alat</th>
                <th className="py-2 px-3 text-right">Stok total</th>
                <th className="py-2 px-3 text-right">Sisa tersedia di tanggal ini</th>
                <th className="py-2 px-3 text-right">Dipesan</th>
                <th className="py-2 pl-3">Status ketersediaan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pine/10 tabular-nums">
              {availability.map((av) => (
                <tr key={av.item_id}>
                  <td className="py-2.5 pr-3 font-semibold">{av.nama}</td>
                  <td className="py-2.5 px-3 text-right">{av.stok_total} unit</td>
                  <td className="py-2.5 px-3 text-right font-bold">{av.stok_tersedia} unit</td>
                  <td className="py-2.5 px-3 text-right font-bold">{av.qty_dipesan} unit</td>
                  <td className="py-2.5 pl-3">
                    {av.bentrok ? (
                      <span className="inline-block px-2 py-0.5 rounded bg-brandred text-offwhite text-xs font-bold">
                        Bentrok (Kurang {av.qty_dipesan - av.stok_tersedia} unit)
                      </span>
                    ) : (
                      <span className="inline-block px-2 py-0.5 rounded bg-brandgreen text-offwhite text-xs font-bold">
                        Aman tersedia
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Grid Informasi Pelanggan, Rincian Sewa, dan Balasan WhatsApp */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Tabel Item & Ringkasan Biaya */}
          <section className="p-5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
            <h2 className="font-heading font-bold uppercase text-2xl mb-3">
              Daftar item & ringkasan biaya ({order.durasi_hari} hari)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-pine/15 text-left uppercase text-xs">
                    <th className="py-2 pr-2">Nama alat</th>
                    <th className="py-2 px-2 text-right">Harga/hari</th>
                    <th className="py-2 px-2 text-right">Qty</th>
                    <th className="py-2 pl-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pine/10">
                  {order.order_items?.map((oi: any) => (
                    <tr key={oi.id}>
                      <td className="py-2.5 pr-2 font-semibold">{oi.item?.nama}</td>
                      <td className="py-2.5 px-2 text-right">{formatRupiah(oi.harga_satuan)}</td>
                      <td className="py-2.5 px-2 text-right">{oi.qty}</td>
                      <td className="py-2.5 pl-2 text-right font-bold">
                        {formatRupiah(oi.harga_satuan * oi.qty * order.durasi_hari)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 pt-3 border-t border-pine/15 space-y-1.5 text-sm tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal sewa ({order.durasi_hari} hari)</span>
                <strong>{formatRupiah(order.subtotal)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Deposit jaminan</span>
                <strong>{formatRupiah(order.deposit)}</strong>
              </div>
              <div className="flex justify-between pt-2 border-t border-pine/15 text-base">
                <strong className="font-heading uppercase text-xl">
                  Total sewa + deposit
                </strong>
                <strong className="font-heading text-2xl">
                  {formatRupiah(order.subtotal + order.deposit)}
                </strong>
              </div>
            </div>
          </section>

          {/* Bagian E4: Dokumen Invoice & Pembayaran */}
          <section className="p-5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-heading font-bold uppercase text-2xl">
                Invoice & riwayat pembayaran
              </h2>
              {isAdmin &&
                order.status !== 'MENUNGGU_KONFIRMASI' &&
                order.status !== 'DITOLAK' &&
                !mainInvoice && (
                  <button
                    type="button"
                    onClick={() => setIsCreateInvoiceOpen(true)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded bg-amber text-pine font-extrabold text-xs uppercase"
                  >
                    Buat invoice utama
                  </button>
                )}
            </div>

            {!order.invoices || order.invoices.length === 0 ? (
              <p className="text-sm text-pine/75 dark:text-offwhite/75">
                Belum ada invoice yang diterbitkan untuk pesanan ini.
              </p>
            ) : (
              <div className="space-y-4">
                {order.invoices.map((inv: any) => {
                  const totalDibayar =
                    inv.payments?.reduce((s: number, p: any) => s + p.nominal, 0) || 0;
                  const summary = calculateInvoiceSummary({
                    subtotal: inv.subtotal,
                    biaya_antar: inv.biaya_antar,
                    diskon: inv.diskon,
                    deposit: inv.deposit,
                    denda: inv.denda,
                    biaya_kerusakan: inv.biaya_kerusakan,
                    total_dibayar: totalDibayar,
                  });
                  const publicUrl = `${originUrl}/invoice/${encodeURIComponent(
                    inv.nomor
                  )}?token=${encodeURIComponent(inv.token_publik)}`;

                  return (
                    <div
                      key={inv.id}
                      className="p-4 rounded bg-offwhite dark:bg-pine-dark border border-pine/20 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-heading font-extrabold text-2xl tabular-nums">
                            {inv.nomor}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-pine/10 dark:bg-offwhite/10 text-[11px] font-bold uppercase">
                            {inv.jenis}
                          </span>
                          {inv.revisi_ke > 0 && (
                            <span className="text-xs font-semibold opacity-75">
                              (Revisi ke-{inv.revisi_ke})
                            </span>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded text-xs font-bold uppercase ${getPaymentStatusBadgeClass(
                            summary.status_pembayaran
                          )}`}
                        >
                          {getPaymentStatusLabel(summary.status_pembayaran)}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs sm:text-sm tabular-nums p-2.5 rounded bg-offwhite-card dark:bg-pine-surface">
                        <div>
                          <span className="block text-[11px] opacity-70">Total tagihan</span>
                          <strong>{formatRupiah(summary.total)}</strong>
                        </div>
                        <div>
                          <span className="block text-[11px] opacity-70">Sudah dibayar</span>
                          <strong className="text-brandgreen dark:text-amber">
                            {formatRupiah(summary.total_dibayar)}
                          </strong>
                        </div>
                        <div>
                          <span className="block text-[11px] opacity-70">Sisa tagihan</span>
                          <strong className="text-brandred dark:text-offwhite">
                            {formatRupiah(summary.sisa_tagihan)}
                          </strong>
                        </div>
                      </div>

                      <div className="text-xs">
                        <span>Status deposit: </span>
                        <strong>{inv.status_deposit.replace(/_/g, ' ')}</strong>
                        {inv.alasan_potongan_deposit && (
                          <span className="block text-pine/75 dark:text-offwhite/75 mt-0.5">
                            {inv.alasan_potongan_deposit}
                          </span>
                        )}
                      </div>

                      {/* Riwayat Pembayaran Invoice */}
                      {inv.payments && inv.payments.length > 0 && (
                        <div className="pt-2 border-t border-pine/10 text-xs space-y-2">
                          <span className="font-bold uppercase block">Catatan pembayaran & bukti transaksi:</span>
                          {inv.payments.map((p: any) => (
                            <div
                              key={p.id}
                              className="p-2 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/10 space-y-1.5"
                            >
                              <div className="flex justify-between tabular-nums text-pine/85 dark:text-offwhite/85 gap-2">
                                <span>
                                  {formatTanggalIndo(p.tanggal)} ({p.metode}){' '}
                                  {p.catatan ? `- ${p.catatan}` : ''}
                                </span>
                                <strong className="shrink-0">{formatRupiah(p.nominal)}</strong>
                              </div>
                              {p.bukti_bayar && (
                                <div className="pt-1">
                                  <img
                                    src={p.bukti_bayar}
                                    alt="Bukti transaksi pembayaran"
                                    className="max-h-36 rounded border border-pine/20 object-contain"
                                  />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Tombol Aksi Invoice */}
                      <div className="pt-2 border-t border-pine/15 flex flex-wrap items-center gap-2">
                        <Link
                          to={`/invoice/${encodeURIComponent(
                            inv.nomor
                          )}?token=${encodeURIComponent(inv.token_publik)}`}
                          className="min-h-[38px] px-3 py-1.5 rounded bg-pine text-offwhite dark:bg-offwhite dark:text-pine font-bold text-xs inline-flex items-center"
                        >
                          Pratinjau & Cetak A4
                        </Link>
                        <Link
                          to={`/invoice/${encodeURIComponent(
                            inv.nomor
                          )}?token=${encodeURIComponent(inv.token_publik)}&print=1`}
                          className="min-h-[38px] px-3 py-1.5 rounded border border-pine dark:border-offwhite font-bold text-xs inline-flex items-center"
                        >
                          Unduh PDF
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(publicUrl);
                            setCopiedLink(inv.nomor);
                            setTimeout(() => setCopiedLink(null), 2500);
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded border border-pine/30 dark:border-offwhite/30 font-bold text-xs"
                        >
                          {copiedLink === inv.nomor ? 'Tautan disalin' : 'Salin link invoice'}
                        </button>
                        <a
                          href={buildWhatsAppUrl(
                            order.customer?.whatsapp || '',
                            settings.wa_template_invoice ||
                            'Halo {nama}, berikut invoice {kode} sebesar {total}: {link_invoice}',
                            {
                              ...waVars,
                              total: formatRupiah(summary.total),
                              link_invoice: publicUrl,
                            }
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[38px] px-3 py-1.5 rounded bg-brandgreen text-offwhite font-bold text-xs inline-flex items-center"
                        >
                          Kirim via WhatsApp
                        </a>

                        {isAdmin && (
                          <>
                            {summary.sisa_tagihan > 0 && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPaymentModalInvoice(inv);
                                    setPayNominal(summary.sisa_tagihan);
                                    setPayCatatan('Pembayaran tagihan sewa');
                                  }}
                                  className="min-h-[38px] px-3 py-1.5 rounded bg-amber text-pine font-extrabold text-xs"
                                >
                                  Catat pembayaran
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMarkInvoicePaid(inv, summary.sisa_tagihan)}
                                  className="min-h-[38px] px-3 py-1.5 rounded bg-brandgreen text-offwhite font-bold text-xs"
                                >
                                  Tandai Lunas
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setReviseModalInvoice(inv);
                                setRevBiayaAntar(inv.biaya_antar);
                                setRevDiskon(inv.diskon);
                                setRevDenda(inv.denda);
                                setRevBiayaKerusakan(inv.biaya_kerusakan);
                                setRevAlasan('');
                              }}
                              className="min-h-[38px] px-3 py-1.5 rounded border border-pine/30 dark:border-offwhite/30 font-semibold text-xs"
                            >
                              Revisi invoice
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Kolom Kanan: Data Pelanggan, Balas via WhatsApp, dan Log Aktivitas */}
        <div className="lg:col-span-5 space-y-6">
          <section className="p-5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 space-y-3 text-sm">
            <h2 className="font-heading font-bold uppercase text-2xl">
              Data pelanggan & jadwal
            </h2>
            <div>
              <span className="text-xs text-pine/70 dark:text-offwhite/70 block">Nama penyewa</span>
              <strong className="text-base">{order.customer?.nama}</strong>
            </div>
            <div>
              <span className="text-xs text-pine/70 dark:text-offwhite/70 block">
                Nomor WhatsApp
              </span>
              <strong className="tabular-nums">{order.customer?.whatsapp}</strong>
            </div>
            <div>
              <span className="text-xs text-pine/70 dark:text-offwhite/70 block">
                Metode penerimaan
              </span>
              <strong>
                {order.metode_penerimaan === 'ANTAR_KE_LOKASI'
                  ? 'Antar ke lokasi'
                  : 'Ambil di toko (Basecamp)'}
              </strong>
              {order.metode_penerimaan === 'ANTAR_KE_LOKASI' && order.alamat_pengantaran && (
                <p className="mt-1 text-xs p-2 rounded bg-offwhite dark:bg-pine-dark border border-pine/15 break-words">
                  <span className="font-bold block text-[11px] uppercase text-pine/70 dark:text-offwhite/70">
                    Alamat tujuan pengantaran:
                  </span>
                  {order.alamat_pengantaran}
                </p>
              )}
            </div>
            <div>
              <span className="text-xs text-pine/70 dark:text-offwhite/70 block">
                Dokumen jaminan
              </span>
              <strong>{order.jenis_jaminan || 'KTP Asli'}</strong>
            </div>
            <div>
              <span className="text-xs text-pine/70 dark:text-offwhite/70 block">
                Metode pembayaran pelanggan
              </span>
              <strong>
                {order.opsi_pembayaran === 'QRIS'
                  ? 'QRIS'
                  : order.opsi_pembayaran === 'LUNAS'
                    ? 'Bayar Lunas (100%)'
                    : 'Bayar DP (50%)'}
              </strong>
            </div>
            <div>
              <span className="text-xs text-pine/70 dark:text-offwhite/70 block">
                Persetujuan Syarat &amp; Ketentuan
              </span>
              <strong>{order.setuju_sk ? 'Disetujui pelanggan' : 'Belum tercatat'}</strong>
            </div>
            {order.bukti_pembayaran && (
              <div className="p-3 rounded bg-offwhite dark:bg-pine-dark border border-pine/15 space-y-1.5">
                <span className="text-xs font-bold uppercase block">
                  Bukti transaksi dari pelanggan:
                </span>
                <img
                  src={order.bukti_pembayaran}
                  alt="Bukti transfer pelanggan"
                  className="max-h-48 rounded border border-pine/20 object-contain"
                />
              </div>
            )}
            {order.catatan && (
              <div className="p-3 rounded bg-offwhite dark:bg-pine-dark border border-pine/15">
                <span className="text-xs font-bold uppercase block">Catatan pesanan:</span>
                <p className="mt-0.5">{order.catatan}</p>
              </div>
            )}
            {order.alasan_penolakan && (
              <div className="p-3 rounded bg-brandred/15 border border-brandred text-brandred dark:text-offwhite">
                <span className="text-xs font-bold uppercase block">Alasan penolakan/batal:</span>
                <p className="mt-0.5 font-medium">{order.alasan_penolakan}</p>
              </div>
            )}

            {/* Riwayat Sewa Pelanggan Sebelumnya */}
            {order.customer?.orders && order.customer.orders.length > 0 && (
              <div className="pt-3 border-t border-pine/15">
                <span className="text-xs font-bold uppercase block mb-1.5">
                  Riwayat pesanan pelanggan ini ({order.customer.orders.length}):
                </span>
                <ul className="space-y-1 text-xs">
                  {order.customer.orders.map((prev: any) => (
                    <li key={prev.id} className="flex justify-between tabular-nums">
                      <Link
                        to={`/admin/pesanan/${prev.id}`}
                        className="font-bold hover:underline"
                      >
                        {prev.kode}
                      </Link>
                      <span>
                        {formatTanggalIndo(prev.tanggal_ambil)} ({prev.status})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Tombol Balas via WhatsApp dengan 5 Template */}
          <section className="p-5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
            <h2 className="font-heading font-bold uppercase text-2xl">
              Balas via WhatsApp (Template siap kirim)
            </h2>
            <p className="text-xs text-pine/75 dark:text-offwhite/75 mt-1 mb-3">
              Membuka tautan wa.me ke nomor pelanggan ({order.customer?.whatsapp}) dengan variabel
              pesanan yang sudah terisi otomatis.
            </p>
            <div className="grid grid-cols-1 gap-2">
              <a
                href={buildWhatsAppUrl(
                  order.customer?.whatsapp || '',
                  settings.wa_template_dikonfirmasi ||
                  'Halo {nama}, pesanan *{kode}* telah DIKONFIRMASI untuk tanggal ambil {tanggal_ambil}. Total: {total}.',
                  waVars
                )}
                target="_blank"
                rel="noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded bg-brandgreen text-offwhite text-xs font-bold flex items-center justify-between hover:opacity-95"
              >
                <span>1. Pesanan dikonfirmasi</span>
                <span>Kirim WA</span>
              </a>
              <a
                href={buildWhatsAppUrl(
                  order.customer?.whatsapp || '',
                  settings.wa_template_ditolak ||
                  'Halo {nama}, pesanan *{kode}* belum dapat kami proses karena: {alasan}.',
                  waVars
                )}
                target="_blank"
                rel="noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded bg-brandred text-offwhite text-xs font-bold flex items-center justify-between hover:opacity-95"
              >
                <span>2. Pesanan ditolak</span>
                <span>Kirim WA</span>
              </a>
              <a
                href={buildWhatsAppUrl(
                  order.customer?.whatsapp || '',
                  settings.wa_template_pengingat_ambil ||
                  'Halo {nama}, pengingat pengambilan alat pesanan *{kode}* besok ({tanggal_ambil}). Total: {total}.',
                  waVars
                )}
                target="_blank"
                rel="noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded bg-pine text-offwhite dark:bg-pine-dark border border-offwhite/20 text-xs font-bold flex items-center justify-between hover:opacity-95"
              >
                <span>3. Pengingat pengambilan (H-1)</span>
                <span>Kirim WA</span>
              </a>
              <a
                href={buildWhatsAppUrl(
                  order.customer?.whatsapp || '',
                  settings.wa_template_pengingat_kembali ||
                  'Halo {nama}, pengingat pengembalian alat pesanan *{kode}* hari ini ({tanggal_kembali}).',
                  waVars
                )}
                target="_blank"
                rel="noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded bg-pine text-offwhite dark:bg-pine-dark border border-offwhite/20 text-xs font-bold flex items-center justify-between hover:opacity-95"
              >
                <span>4. Pengingat pengembalian</span>
                <span>Kirim WA</span>
              </a>
              <a
                href={buildWhatsAppUrl(
                  order.customer?.whatsapp || '',
                  settings.wa_template_invoice ||
                  'Halo {nama}, berikut tautan invoice resmi pesanan *{kode}* sebesar {total}: {link_invoice}',
                  waVars
                )}
                target="_blank"
                rel="noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded bg-amber text-pine text-xs font-extrabold flex items-center justify-between hover:opacity-95"
              >
                <span>5. Tagihan & tautan invoice</span>
                <span>Kirim WA</span>
              </a>
            </div>
          </section>

          {/* Riwayat Aktivitas (order_logs) */}
          <section className="p-5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15">
            <h2 className="font-heading font-bold uppercase text-2xl mb-3">
              Riwayat aktivitas pesanan
            </h2>
            <ul className="space-y-2.5 text-xs">
              {order.order_logs?.map((log: any) => (
                <li
                  key={log.id}
                  className="p-3 rounded bg-offwhite dark:bg-pine-dark border border-pine/10"
                >
                  <div className="flex justify-between gap-2">
                    <strong>{log.aksi}</strong>
                    <span className="tabular-nums opacity-70 shrink-0">
                      {formatWaktuIndo(log.waktu)}
                    </span>
                  </div>
                  {log.user && (
                    <p className="text-[11px] font-semibold text-pine/70 dark:text-amber mt-0.5">
                      Oleh: {log.user.nama} ({log.user.role})
                    </p>
                  )}
                  {log.catatan && <p className="mt-1 opacity-85">{log.catatan}</p>}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {/* Modal Konfirmasi Pesanan */}
      {isConfirmModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded bg-offwhite dark:bg-pine-dark p-6 border border-pine/25 shadow-2xl space-y-4">
            <h2 className="font-heading font-extrabold uppercase text-2xl">
              Konfirmasi pesanan {order.kode}
            </h2>
            <p className="text-sm">
              Stok untuk {order.order_items.length} jenis alat akan dikunci pada tanggal{' '}
              <strong>{formatTanggalIndo(order.tanggal_ambil)}</strong> s/d{' '}
              <strong>{formatTanggalIndo(order.tanggal_kembali)}</strong>.
            </p>
            <div>
              <label htmlFor="confirm-note" className="block text-xs font-bold uppercase mb-1">
                Catatan untuk pelanggan (opsional)
              </label>
              <textarea
                id="confirm-note"
                rows={3}
                value={confirmNote}
                onChange={(e) => setConfirmNote(e.target.value)}
                className="w-full px-3 py-2 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(false)}
                className="min-h-[40px] px-4 py-1.5 rounded border border-pine/30 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmOrder}
                className="min-h-[40px] px-5 py-1.5 rounded bg-brandgreen text-offwhite text-xs font-bold uppercase"
              >
                {submitting ? 'Mengunci stok...' : 'Konfirmasi pesanan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tolak Pesanan */}
      {isRejectModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleRejectOrder}
            className="w-full max-w-md rounded bg-offwhite dark:bg-pine-dark p-6 border border-pine/25 shadow-2xl space-y-4"
          >
            <h2 className="font-heading font-extrabold uppercase text-2xl text-brandred dark:text-amber">
              Tolak pesanan {order.kode}
            </h2>
            <div className="space-y-1.5">
              <span className="block text-xs font-bold uppercase">Pilihan alasan cepat:</span>
              {QUICK_REJECT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRejectReason(r)}
                  className="block w-full text-left px-3 py-1.5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/20 text-xs hover:border-pine"
                >
                  {r}
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="reject-reason" className="block text-xs font-bold uppercase mb-1">
                Alasan penolakan (tampil ke pelanggan) *
              </label>
              <textarea
                id="reject-reason"
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full px-3 py-2 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsRejectModalOpen(false)}
                className="min-h-[40px] px-4 py-1.5 rounded border border-pine/30 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[40px] px-5 py-1.5 rounded bg-brandred text-offwhite text-xs font-bold uppercase"
              >
                Simpan penolakan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Ubah Pesanan Sebelum Dikonfirmasi */}
      {isEditModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-edit-order-title"
        >
          <form
            onSubmit={handleSaveEditOrder}
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded bg-offwhite dark:bg-pine-dark border border-pine/25 shadow-2xl overflow-hidden my-auto"
          >
            <div className="shrink-0 px-5 sm:px-6 py-4 border-b border-pine/15 bg-offwhite dark:bg-pine-dark flex items-center justify-between gap-3">
              <h2
                id="modal-edit-order-title"
                className="font-heading font-extrabold uppercase text-2xl"
              >
                Ubah rincian pesanan {order.kode}
              </h2>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="min-h-[36px] px-3 py-1 rounded border border-pine/25 text-xs font-bold hover:bg-pine/10 dark:hover:bg-offwhite/10"
              >
                Tutup
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase mb-1">
                    Tanggal ambil
                  </label>
                  <input
                    type="date"
                    value={editTanggalAmbil}
                    onChange={(e) => setEditTanggalAmbil(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase mb-1">
                    Tanggal kembali
                  </label>
                  <input
                    type="date"
                    value={editTanggalKembali}
                    onChange={(e) => setEditTanggalKembali(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase mb-1">
                  Jenis dokumen jaminan
                </label>
                <select
                  value={editJenisJaminan}
                  onChange={(e) => setEditJenisJaminan(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-medium"
                >
                  {JAMINAN_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                  {!JAMINAN_OPTIONS.includes(editJenisJaminan as (typeof JAMINAN_OPTIONS)[number]) &&
                    editJenisJaminan && (
                      <option value={editJenisJaminan}>{editJenisJaminan}</option>
                    )}
                </select>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="block text-xs font-bold uppercase">
                    Daftar alat &amp; jumlah sewa
                  </span>
                  <button
                    type="button"
                    disabled={catalogItems.length === 0}
                    onClick={() => {
                      const nextItem =
                        catalogItems.find(
                          (c) => !editItems.some((row) => row.item_id === c.id)
                        ) || catalogItems[0];
                      if (!nextItem) return;
                      setEditItems((prev) => [
                        ...prev,
                        {
                          item_id: nextItem.id,
                          nama: nextItem.nama,
                          qty: 1,
                          harga: nextItem.harga_per_hari,
                          harga_hari_2: nextItem.harga_hari_2 ?? null,
                          harga_hari_3_dst: nextItem.harga_hari_3_dst ?? null,
                        },
                      ]);
                    }}
                    className="min-h-[36px] px-3 py-1 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold uppercase hover:opacity-90 disabled:opacity-40"
                  >
                    + Tambah alat lain
                  </button>
                </div>

                {editItems.map((it, idx) => {
                  const selectedCatalog = catalogItems.find((c) => c.id === it.item_id);
                  return (
                    <div
                      key={`${it.item_id}-${idx}`}
                      className="p-3 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 text-sm space-y-2.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <div className="flex-1 min-w-0">
                          <label className="block text-[11px] font-bold uppercase text-pine/70 dark:text-offwhite/70 mb-1">
                            Pilih / ganti alat
                          </label>
                          <select
                            value={it.item_id}
                            onChange={(e) => {
                              const nextId = Number(e.target.value);
                              const chosen = catalogItems.find((c) => c.id === nextId);
                              if (!chosen) return;
                              setEditItems((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? {
                                      ...row,
                                      item_id: chosen.id,
                                      nama: chosen.nama,
                                      harga: chosen.harga_per_hari,
                                      harga_hari_2: chosen.harga_hari_2 ?? null,
                                      harga_hari_3_dst: chosen.harga_hari_3_dst ?? null,
                                    }
                                    : row
                                )
                              );
                            }}
                            className="w-full min-h-[38px] px-2.5 py-1.5 rounded border border-pine/30 bg-white dark:bg-pine-dark text-sm font-medium"
                          >
                            {!selectedCatalog && (
                              <option value={it.item_id}>
                                {it.nama} ({formatRupiah(it.harga)}/hari)
                              </option>
                            )}
                            {catalogItems.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.nama} ({formatRupiah(c.harga_per_hari)}/hari | Sisa {c.stok_tersedia})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-end justify-between sm:justify-end gap-2 pt-1 sm:pt-4">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label="Kurangi jumlah"
                              disabled={it.qty <= 1}
                              onClick={() =>
                                setEditItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, qty: Math.max(1, row.qty - 1) } : row
                                  )
                                )
                              }
                              className="min-h-[36px] min-w-[36px] px-2 rounded border border-pine/30 bg-white dark:bg-pine-dark font-bold disabled:opacity-40"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min={1}
                              aria-label={`Jumlah ${it.nama}`}
                              value={it.qty}
                              onChange={(e) => {
                                const raw = Number(e.target.value);
                                if (!Number.isFinite(raw) || raw < 1) return;
                                setEditItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, qty: Math.floor(raw) } : row
                                  )
                                );
                              }}
                              className="w-16 min-h-[36px] px-2 py-1 rounded border border-pine/30 bg-white dark:bg-pine-dark text-center font-bold tabular-nums"
                            />
                            <button
                              type="button"
                              aria-label="Tambah jumlah"
                              onClick={() =>
                                setEditItems((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, qty: row.qty + 1 } : row
                                  )
                                )
                              }
                              className="min-h-[36px] min-w-[36px] px-2 rounded border border-pine/30 bg-white dark:bg-pine-dark font-bold"
                            >
                              +
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={editItems.length <= 1}
                            onClick={() =>
                              setEditItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="min-h-[36px] px-3 py-1 rounded border border-danger/50 text-danger dark:text-red-300 text-xs font-bold hover:bg-danger/10 disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            Hapus
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-pine/75 dark:text-offwhite/75 tabular-nums">
                        <span>
                          Tarif: {formatRupiah(it.harga)}/hari x {it.qty} unit
                        </span>
                        <strong>
                          Subtotal item: {formatRupiah(it.harga * it.qty * editDuration)}
                        </strong>
                      </div>
                    </div>
                  );
                })}
                <p className="text-[11px] text-pine/70 dark:text-offwhite/70">
                  Jika alat yang sama dipilih lebih dari satu baris, jumlah unit akan digabung otomatis saat disimpan.
                </p>
              </div>

              <div className="p-3 rounded bg-offwhite-muted dark:bg-pine-surface text-xs space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span>Durasi baru:</span>
                  <strong>{editDuration} hari</strong>
                </div>
                <div className="flex justify-between">
                  <span>Subtotal baru:</span>
                  <strong>{formatRupiah(editSubtotal)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Deposit baru:</span>
                  <strong>{formatRupiah(editDeposit)}</strong>
                </div>
              </div>
            </div>

            <div className="shrink-0 px-5 sm:px-6 py-4 border-t border-pine/15 bg-offwhite dark:bg-pine-dark flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="min-h-[40px] px-4 py-1.5 rounded border border-pine/30 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[40px] px-5 py-1.5 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold uppercase"
              >
                Simpan perubahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Buat Invoice Utama */}
      {isCreateInvoiceOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateInvoice}
            className="w-full max-w-md rounded bg-offwhite dark:bg-pine-dark p-6 border border-pine/25 shadow-2xl space-y-4"
          >
            <h2 className="font-heading font-extrabold uppercase text-2xl">
              Terbitkan invoice pesanan {order.kode}
            </h2>
            <div>
              <label className="block text-xs font-bold uppercase mb-1">
                Biaya pengantaran (Rp, opsional)
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                value={invBiayaAntar}
                onChange={(e) => setInvBiayaAntar(Number(e.target.value || 0))}
                className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm tabular-nums"
              />
            </div>

            <div className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-5">
                <label className="block text-xs font-bold uppercase mb-1">Tipe diskon</label>
                <select
                  value={invDiskonTipe}
                  onChange={(e) => setInvDiskonTipe(e.target.value as any)}
                  className="w-full min-h-[40px] px-2 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-xs font-bold"
                >
                  <option value="nominal">Nominal (Rp)</option>
                  <option value="persen">Persentase (%)</option>
                </select>
              </div>
              <div className="col-span-7">
                <label className="block text-xs font-bold uppercase mb-1">Nilai diskon</label>
                <input
                  type="number"
                  min={0}
                  value={invDiskonInput}
                  onChange={(e) => setInvDiskonInput(Number(e.target.value || 0))}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase mb-1">Tanggal jatuh tempo</label>
              <input
                type="date"
                value={invJatuhTempo}
                onChange={(e) => setInvJatuhTempo(e.target.value)}
                className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm tabular-nums"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCreateInvoiceOpen(false)}
                className="min-h-[40px] px-4 py-1.5 rounded border border-pine/30 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[40px] px-5 py-1.5 rounded bg-amber text-pine text-xs font-extrabold uppercase"
              >
                Terbitkan invoice
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Catat Pembayaran */}
      {paymentModalInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleRecordPayment}
            className="w-full max-w-md rounded bg-offwhite dark:bg-pine-dark p-6 border border-pine/25 shadow-2xl space-y-4"
          >
            <h2 className="font-heading font-extrabold uppercase text-2xl">
              Catat pembayaran ({paymentModalInvoice.nomor})
            </h2>
            <div>
              <label className="block text-xs font-bold uppercase mb-1">
                Nominal pembayaran (Rp) *
              </label>
              <input
                type="number"
                required
                min={1}
                value={payNominal}
                onChange={(e) => setPayNominal(Number(e.target.value || 0))}
                className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-bold tabular-nums"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase mb-1">Metode *</label>
                <select
                  value={payMetode}
                  onChange={(e) => setPayMetode(e.target.value as any)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-semibold"
                >
                  <option value="TUNAI">Tunai</option>
                  <option value="TRANSFER">Transfer Bank</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase mb-1">Tanggal bayar *</label>
                <input
                  type="date"
                  value={payTanggal}
                  onChange={(e) => setPayTanggal(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase mb-1">Catatan</label>
              <input
                type="text"
                value={payCatatan}
                onChange={(e) => setPayCatatan(e.target.value)}
                placeholder="Contoh: DP via BCA / Pelunasan tunai di toko"
                className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPaymentModalInvoice(null)}
                className="min-h-[40px] px-4 py-1.5 rounded border border-pine/30 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[40px] px-5 py-1.5 rounded bg-brandgreen text-offwhite text-xs font-bold uppercase"
              >
                Simpan pembayaran
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Revisi Invoice */}
      {reviseModalInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleReviseInvoice}
            className="w-full max-w-md rounded bg-offwhite dark:bg-pine-dark p-6 border border-pine/25 shadow-2xl space-y-3.5"
          >
            <h2 className="font-heading font-extrabold uppercase text-2xl">
              Revisi invoice {reviseModalInvoice.nomor}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase mb-1">Biaya antar (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={revBiayaAntar}
                  onChange={(e) => setRevBiayaAntar(Number(e.target.value || 0))}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase mb-1">Diskon (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={revDiskon}
                  onChange={(e) => setRevDiskon(Number(e.target.value || 0))}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase mb-1">Denda (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={revDenda}
                  onChange={(e) => setRevDenda(Number(e.target.value || 0))}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase mb-1">
                  Biaya kerusakan (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={revBiayaKerusakan}
                  onChange={(e) => setRevBiayaKerusakan(Number(e.target.value || 0))}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase mb-1">
                Alasan revisi (wajib untuk log audit) *
              </label>
              <input
                type="text"
                required
                value={revAlasan}
                onChange={(e) => setRevAlasan(e.target.value)}
                placeholder="Contoh: Penyesuaian diskon rombongan / ongkir"
                className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviseModalInvoice(null)}
                className="min-h-[40px] px-4 py-1.5 rounded border border-pine/30 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[40px] px-5 py-1.5 rounded bg-pine text-offwhite dark:bg-amber dark:text-pine text-xs font-bold uppercase"
              >
                Simpan revisi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Layar Pengembalian Alat & Perhitungan Denda (E5) */}
      {isReturnModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleProcessReturn}
            className="w-full max-w-2xl rounded bg-offwhite dark:bg-pine-dark p-6 border border-pine/25 shadow-2xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-pine/15 pb-3">
              <h2 className="font-heading font-extrabold uppercase text-3xl">
                Pemeriksaan pengembalian alat ({order.kode})
              </h2>
              <button
                type="button"
                onClick={() => setIsReturnModalOpen(false)}
                className="px-3 py-1 rounded border border-pine/30 text-xs font-bold"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15">
                <span className="text-xs opacity-75 block">Jadwal kembali seharusnya:</span>
                <strong className="tabular-nums">{formatTanggalIndo(order.tanggal_kembali)}</strong>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase mb-1">
                  Tanggal kembali aktual *
                </label>
                <input
                  type="date"
                  required
                  value={retTanggalAktual}
                  onChange={(e) => setRetTanggalAktual(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded bg-white dark:bg-pine-surface border border-pine/30 text-sm font-bold tabular-nums"
                />
              </div>
            </div>

            {/* Daftar Pemeriksaan Per Item */}
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {retItems.map((rit, idx) => (
                <div
                  key={rit.item_id}
                  className="p-3.5 rounded bg-offwhite-card dark:bg-pine-surface border border-pine/15 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 font-bold text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rit.checked}
                        onChange={(e) =>
                          setRetItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, checked: e.target.checked } : row
                            )
                          )
                        }
                        className="w-4 h-4 accent-pine"
                      />
                      <span>
                        {rit.nama} ({rit.qty} unit)
                      </span>
                    </label>

                    <select
                      value={rit.kondisi}
                      onChange={(e) =>
                        setRetItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, kondisi: e.target.value as any } : row
                          )
                        )
                      }
                      className="px-3 py-1 rounded border border-pine/30 bg-white dark:bg-pine-dark text-xs font-bold"
                    >
                      <option value="BAIK">Kondisi: Baik</option>
                      <option value="RUSAK">Kondisi: Rusak</option>
                      <option value="HILANG">Kondisi: Hilang</option>
                    </select>
                  </div>

                  {(rit.kondisi === 'RUSAK' || rit.kondisi === 'HILANG') && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold uppercase mb-0.5">
                          Catatan kerusakan / kehilangan
                        </label>
                        <input
                          type="text"
                          value={rit.catatan}
                          onChange={(e) =>
                            setRetItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, catatan: e.target.value } : row
                              )
                            )
                          }
                          placeholder="Contoh: Frame tenda patah 1 batang"
                          className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-pine-dark border border-pine/30 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold uppercase mb-0.5">
                          Biaya perbaikan / ganti rugi (Rp)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={5000}
                          value={rit.biaya_kerusakan}
                          onChange={(e) =>
                            setRetItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, biaya_kerusakan: Number(e.target.value || 0) }
                                  : row
                              )
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-pine-dark border border-pine/30 text-xs font-bold tabular-nums"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Ringkasan Denda, Biaya Kerusakan, & Perhitungan Deposit */}
            <div className="p-4 rounded bg-offwhite-muted dark:bg-pine-surface border border-pine/20 space-y-1.5 text-xs sm:text-sm tabular-nums">
              <div className="flex justify-between">
                <span>
                  Keterlambatan ({returnLateDays} hari x {persentaseDenda}% tarif harian):
                </span>
                <strong className={returnLateFee > 0 ? 'text-brandred dark:text-amber' : ''}>
                  {formatRupiah(returnLateFee)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Total biaya kerusakan / kehilangan:</span>
                <strong className={returnDamageFee > 0 ? 'text-brandred dark:text-amber' : ''}>
                  {formatRupiah(returnDamageFee)}
                </strong>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-pine/15">
                <span>Uang deposit pelanggan yang ditahan:</span>
                <strong>{formatRupiah(order.deposit)}</strong>
              </div>
              {returnDepositCalc && (
                <>
                  <div className="flex justify-between">
                    <span>Deposit dipotong untuk denda/kerusakan:</span>
                    <strong>{formatRupiah(returnDepositCalc.potongan_deposit)}</strong>
                  </div>
                  <div className="flex justify-between text-brandgreen dark:text-amber font-bold">
                    <span>Deposit yang dikembalikan ke pelanggan:</span>
                    <span>{formatRupiah(returnDepositCalc.deposit_dikembalikan)}</span>
                  </div>
                  {returnDepositCalc.tagihan_tambahan_bersih > 0 && (
                    <div className="flex justify-between text-brandred dark:text-amber font-bold">
                      <span>Kekurangan bayar (masuk Invoice Tambahan):</span>
                      <span>{formatRupiah(returnDepositCalc.tagihan_tambahan_bersih)}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsReturnModalOpen(false)}
                className="min-h-[42px] px-4 py-2 rounded border border-pine/30 text-xs font-bold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[42px] px-5 py-2 rounded bg-brandgreen text-offwhite text-xs font-bold uppercase tracking-wider"
              >
                {submitting ? 'Menyimpan...' : 'Simpan pengembalian & selesaikan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
