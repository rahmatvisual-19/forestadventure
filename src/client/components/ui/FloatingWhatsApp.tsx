import React from 'react';
import { MessageCircle } from 'lucide-react';

interface FloatingWhatsAppProps {
  href: string;
  hidden?: boolean;
}

/**
 * Tombol WhatsApp melayang di kiri bawah agar tidak bertabrakan dengan tombol aksi utama
 * maupun watermark Netlify di kanan bawah, serta tersembunyi otomatis saat Checkout aktif.
 */
export function FloatingWhatsApp({ href, hidden = false }: FloatingWhatsAppProps) {
  if (hidden || !href) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat WhatsApp Forest Adventure"
      className="no-print fixed left-3 bottom-4 sm:left-5 sm:bottom-5 z-[var(--z-floating)] inline-flex items-center gap-2 min-h-[44px] px-3.5 sm:px-4 py-2 rounded-full bg-brandgreen hover:bg-brandgreen-dark text-white text-xs sm:text-sm font-bold shadow-[var(--shadow-md)] border border-white/15 transition-colors duration-200"
    >
      <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span className="sm:hidden">Chat WA</span>
      <span className="hidden sm:inline">Chat WhatsApp</span>
    </a>
  );
}
