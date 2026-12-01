import React from 'react';
import { useIsFetching } from '@tanstack/react-query';

/**
 * Progress bar tipis di bagian atas layar yang muncul otomatis setiap kali
 * halaman sedang memuat atau menyinkronkan data dari server.
 */
export function GlobalLoadingBar() {
  const isFetching = useIsFetching();
  if (!isFetching) return null;

  return (
    <div
      role="progressbar"
      aria-label="Sedang memuat data"
      aria-busy="true"
      className="no-print fixed top-0 left-0 right-0 z-[80] h-1 bg-pine/20 dark:bg-white/10 overflow-hidden pointer-events-none"
    >
      <div className="h-full w-1/2 bg-amber fa-progress-bar rounded-r-full" />
    </div>
  );
}
