import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { CartProvider } from './lib/cart';
import { GlobalLoadingBar } from './components/ui';
import { GuidedTourProvider } from './components/GuidedTour';
import { LandingPage } from './pages/LandingPage';

// Lazy-load halaman katalog, marketplace, & seluruh panel admin agar initial bundle tetap ringan
const CatalogPage = lazy(() =>
  import('./pages/CatalogPage').then((m) => ({ default: m.CatalogPage }))
);
const MarketplacePage = lazy(() =>
  import('./pages/MarketplacePage').then((m) => ({ default: m.MarketplacePage }))
);
const OrderCheckPage = lazy(() =>
  import('./pages/OrderCheckPage').then((m) => ({ default: m.OrderCheckPage }))
);
const PublicInvoicePage = lazy(() =>
  import('./pages/PublicInvoicePage').then((m) => ({ default: m.PublicInvoicePage }))
);
const AdminLoginPage = lazy(() =>
  import('./pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);
const AdminLayout = lazy(() =>
  import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminOrdersPage = lazy(() =>
  import('./pages/admin/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage }))
);
const AdminOrderDetailPage = lazy(() =>
  import('./pages/admin/AdminOrderDetailPage').then((m) => ({ default: m.AdminOrderDetailPage }))
);
const AdminInvoicesPage = lazy(() =>
  import('./pages/admin/AdminInvoicesPage').then((m) => ({ default: m.AdminInvoicesPage }))
);
const AdminItemsPage = lazy(() =>
  import('./pages/admin/AdminItemsPage').then((m) => ({ default: m.AdminItemsPage }))
);
const AdminMarketplacePage = lazy(() =>
  import('./pages/admin/AdminMarketplacePage').then((m) => ({ default: m.AdminMarketplacePage }))
);
const AdminCustomersPage = lazy(() =>
  import('./pages/admin/AdminCustomersPage').then((m) => ({ default: m.AdminCustomersPage }))
);
const AdminReportsPage = lazy(() =>
  import('./pages/admin/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage }))
);
const AdminUsersPage = lazy(() =>
  import('./pages/admin/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage }))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 p-6 text-pine dark:text-offwhite">
      <div className="w-8 h-8 rounded-full border-4 border-pine/20 dark:border-white/20 border-t-amber animate-spin" />
      <p className="text-xs font-bold uppercase tracking-wider opacity-75">Memuat halaman...</p>
    </div>
  );
}

export function App() {
  return (
    <CartProvider>
      <GlobalLoadingBar />
      <BrowserRouter>
        <GuidedTourProvider>
          <Suspense fallback={<RouteLoadingFallback />}>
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
          </Suspense>
        </GuidedTourProvider>
      </BrowserRouter>
    </CartProvider>
  );
}
