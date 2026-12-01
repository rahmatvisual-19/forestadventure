import React from 'react';
import { parseItemImages } from '../lib/image';

interface Props {
  fotoUrl?: string;
  kategori: string;
  nama: string;
  className?: string;
  priority?: boolean;
}

function isSingleImageSrc(src?: string): boolean {
  if (!src) return false;
  return (
    src.startsWith('http://') ||
    src.startsWith('https://') ||
    src.startsWith('data:image/') ||
    src.startsWith('/')
  );
}

export function isUploadedOrExternalImageUrl(fotoUrl?: string): boolean {
  const list = parseItemImages(fotoUrl);
  return list.length > 0 && isSingleImageSrc(list[0]);
}

export const EquipmentIllustration = React.memo(function EquipmentIllustration({
  fotoUrl,
  kategori,
  nama,
  className = 'w-full h-44',
  priority = false,
}: Props) {
  const images = parseItemImages(fotoUrl);
  const coverSrc = images[0];

  if (coverSrc && isSingleImageSrc(coverSrc)) {
    return (
      <div className={`${className} relative overflow-hidden bg-pine/5 dark:bg-pine-light`}>
        <img
          src={coverSrc}
          alt={nama}
          width={640}
          height={480}
          className="w-full h-full object-cover"
          loading={priority ? 'eager' : 'lazy'}
          decoding={priority ? 'sync' : 'async'}
          fetchPriority={priority ? 'high' : 'auto'}
        />
        {images.length > 1 && (
          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/65 text-white text-[10px] font-bold tabular-nums backdrop-blur-sm">
            +{images.length - 1} foto
          </span>
        )}
      </div>
    );
  }

  const key = (fotoUrl || kategori || '').toLowerCase();
  const isKnownBuiltIn = ['Tenda', 'Tas', 'Tidur', 'Masak', 'Cahaya', 'Aksesori'].includes(
    kategori
  );

  return (
    <div
      className={`${className} flex flex-col items-center justify-center bg-[#e9ece4] dark:bg-[#173323] text-pine dark:text-offwhite p-4 relative overflow-hidden select-none`}
      role="img"
      aria-label={`Ilustrasi ${nama}`}
    >
      {/* Siluet kontur halus di latar kartu */}
      <svg
        viewBox="0 0 200 120"
        className="w-28 h-28 stroke-current"
        fill="none"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {(key.includes('tenda-family') || (kategori === 'Tenda' && key.includes('family'))) && (
          <>
            <path d="M15 95 L55 35 L145 35 L185 95 Z" fill="currentColor" fillOpacity="0.1" />
            <path d="M15 95 L55 35 L145 35 L185 95" />
            <path d="M100 35 L100 95" />
            <path d="M55 35 L80 95" />
            <path d="M145 35 L120 95" />
            <line x1="5" y1="95" x2="195" y2="95" />
          </>
        )}

        {key.includes('flysheet') && (
          <>
            <polygon points="20,65 100,25 180,65 100,85" fill="currentColor" fillOpacity="0.12" />
            <line x1="100" y1="25" x2="100" y2="100" />
            <line x1="20" y1="65" x2="10" y2="98" />
            <line x1="180" y1="65" x2="190" y2="98" />
            <line x1="8" y1="100" x2="192" y2="100" />
          </>
        )}

        {!key.includes('tenda-family') && !key.includes('flysheet') && kategori === 'Tenda' && (
          <>
            <path d="M25 95 L100 22 L175 95 Z" fill="currentColor" fillOpacity="0.1" />
            <path d="M25 95 L100 22 L175 95" />
            <path d="M100 22 L100 95" />
            <path d="M72 95 L100 50 L128 95" fill="currentColor" fillOpacity="0.18" />
            <line x1="12" y1="95" x2="188" y2="95" />
          </>
        )}

        {kategori === 'Tas' && (
          <>
            <rect
              x="62"
              y="22"
              width="76"
              height="74"
              rx="14"
              fill="currentColor"
              fillOpacity="0.1"
            />
            <path d="M62 42 H138" />
            <rect x="76" y="54" width="48" height="28" rx="6" />
            <path d="M84 22 V14 C84 10 116 10 116 14 V22" />
            <path d="M52 38 H62 V80 H52 Z" />
            <path d="M138 38 H148 V80 H138 Z" />
          </>
        )}

        {kategori === 'Tidur' && key.includes('matras') && (
          <>
            <ellipse cx="65" cy="60" rx="22" ry="30" fill="currentColor" fillOpacity="0.15" />
            <ellipse cx="65" cy="60" rx="10" ry="15" />
            <path d="M65 30 H150 C162 30 170 43 170 60 C170 77 162 90 150 90 H65" />
            <line x1="105" y1="30" x2="105" y2="90" />
            <line x1="135" y1="30" x2="135" y2="90" />
          </>
        )}

        {kategori === 'Tidur' && !key.includes('matras') && (
          <>
            <rect
              x="55"
              y="18"
              width="90"
              height="84"
              rx="26"
              fill="currentColor"
              fillOpacity="0.1"
            />
            <circle cx="100" cy="40" r="14" />
            <line x1="60" y1="58" x2="140" y2="58" />
            <line x1="62" y1="76" x2="138" y2="76" />
          </>
        )}

        {kategori === 'Masak' && key.includes('nesting') && (
          <>
            <rect
              x="52"
              y="46"
              width="84"
              height="46"
              rx="6"
              fill="currentColor"
              fillOpacity="0.12"
            />
            <path d="M46 46 H142" />
            <path d="M136 56 H162 V68 H136" />
            <rect x="64" y="28" width="60" height="18" rx="4" />
          </>
        )}

        {kategori === 'Masak' && !key.includes('nesting') && (
          <>
            <rect
              x="58"
              y="64"
              width="84"
              height="28"
              rx="6"
              fill="currentColor"
              fillOpacity="0.12"
            />
            <path d="M72 64 L82 48 H118 L128 64" />
            <path d="M92 42 C92 32 100 28 100 20 C105 28 110 32 108 42" stroke="#f2b01e" />
            <circle cx="100" cy="78" r="6" />
          </>
        )}

        {kategori === 'Cahaya' && key.includes('headlamp') && (
          <>
            <path
              d="M45 62 C45 40 155 40 155 62 C155 82 45 82 45 62 Z"
              fill="currentColor"
              fillOpacity="0.1"
            />
            <rect x="78" y="46" width="44" height="28" rx="8" fill="currentColor" fillOpacity="0.2" />
            <circle cx="100" cy="60" r="8" fill="#f2b01e" />
          </>
        )}

        {kategori === 'Cahaya' && !key.includes('headlamp') && (
          <>
            <path d="M82 28 H118 L128 84 H72 Z" fill="currentColor" fillOpacity="0.12" />
            <path d="M76 28 H124" />
            <path d="M68 84 H132" />
            <path d="M88 28 V18 C88 12 112 12 112 18 V28" />
            <circle cx="100" cy="56" r="12" fill="#f2b01e" fillOpacity="0.4" />
          </>
        )}

        {kategori === 'Aksesori' && (
          <>
            <path d="M64 26 L74 66 H132 L140 26 Z" fill="currentColor" fillOpacity="0.12" />
            <line x1="74" y1="66" x2="58" y2="98" />
            <line x1="132" y1="66" x2="144" y2="98" />
            <line x1="68" y1="66" x2="136" y2="98" />
            <line x1="134" y1="66" x2="64" y2="98" />
          </>
        )}

        {!isKnownBuiltIn && (
          <>
            <rect
              x="44"
              y="32"
              width="112"
              height="64"
              rx="10"
              fill="currentColor"
              fillOpacity="0.1"
            />
            <path d="M44 50 H156" />
            <circle cx="100" cy="70" r="14" stroke="#f2b01e" />
            <path d="M100 60 L105 70 L100 80 L95 70 Z" fill="currentColor" fillOpacity="0.25" />
          </>
        )}
      </svg>
      <span className="mt-1 text-[11px] font-semibold uppercase tracking-wider opacity-75">
        {kategori}
      </span>
    </div>
  );
});
