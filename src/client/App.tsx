import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { CartProvider } from './lib/cart';
import { LandingPage } from './pages/LandingPage';
import { CatalogPage } from './pages/CatalogPage';
import { MarketplacePage } from './pages/MarketplacePage';
import { OrderCheckPage } from './pages/OrderCheckPage';
import { PublicInvoicePage } from './pages/PublicInvoicePage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminOrdersPage } from './pages/admin/AdminOrdersPage';
import { AdminOrderDetailPage } from './pages/admin/AdminOrderDetailPage';
import { AdminInvoicesPage } from './pages/admin/AdminInvoicesPage';
import { AdminItemsPage } from './pages/admin/AdminItemsPage';
import { AdminMarketplacePage } from './pages/admin/AdminMarketplacePage';
import { AdminCustomersPage } from './pages/admin/AdminCustomersPage';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';

export function App() {
  return (
    <CartProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/katalog" element={<CatalogPage />} />
          <Route path="/marketplace" element={<MarketplacePage />} />
          <Route path="/cek-pesanan" element={<OrderCheckPage />} />
          <Route path="/invoice/:kode" element={<PublicInvoicePage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboardPage />} />
            <Route path="pesanan" element={<AdminOrdersPage />} />
            <Route path="pesanan/:id" element={<AdminOrderDetailPage />} />
            <Route path="invoice" element={<AdminInvoicesPage />} />
            <Route path="alat" element={<AdminItemsPage />} />
            <Route path="jual-beli" element={<AdminMarketplacePage />} />
            <Route path="pelanggan" element={<AdminCustomersPage />} />
            <Route path="laporan" element={<AdminReportsPage />} />
            <Route path="pengguna" element={<AdminUsersPage />} />
            <Route path="pengaturan" element={<AdminSettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </CartProvider>
  );
}
