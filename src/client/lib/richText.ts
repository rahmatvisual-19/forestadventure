const ALLOWED_TAGS = new Set([
  'P',
  'BR',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'UL',
  'OL',
  'LI',
  'H2',
  'H3',
  'H4',
  'BLOCKQUOTE',
  'DIV',
  'SPAN',
  'HR',
]);

const ALLOWED_TEXT_ALIGN = new Set(['left', 'center', 'right', 'justify']);

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isSafeColor(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed || /url\(|expression|javascript:/i.test(trimmed)) return false;
  return /^(#[0-9a-f]{3,8}|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)|rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*[\d.]+\s*\)|[a-z]{3,20})$/i.test(
    trimmed
  );
}

/**
 * Mengubah plain text lama (baris dipisah newline) menjadi HTML paragraf rapi,
 * atau mensanitasi HTML dari rich text editor agar aman dari XSS.
 */
export function normalizeAndSanitizeRichText(raw: string | undefined | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';

  const hasHtmlTag = /<[a-z][\s\S]*>/i.test(trimmed);
  if (!hasHtmlTag) {
    return trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => `<p>${escapeHtml(line)}</p>`)
      .join('');
  }

  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return trimmed;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'text/html');

  const cleanNode = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT') {
      return null;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      const frag = document.createDocumentFragment();
      Array.from(el.childNodes).forEach((child) => {
        const cleaned = cleanNode(child);
        if (cleaned) frag.appendChild(cleaned);
      });
      return frag;
    }

    const nextEl = document.createElement(tag.toLowerCase());

    const align = el.style?.textAlign?.trim().toLowerCase();
    if (align && ALLOWED_TEXT_ALIGN.has(align)) {
      nextEl.style.textAlign = align;
    }

    const color = el.style?.color;
    if (color && isSafeColor(color)) {
      nextEl.style.color = color;
    }

    const bg = el.style?.backgroundColor;
    if (bg && isSafeColor(bg)) {
      nextEl.style.backgroundColor = bg;
    }

    Array.from(el.childNodes).forEach((child) => {
      const cleaned = cleanNode(child);
      if (cleaned) nextEl.appendChild(cleaned);
    });

    return nextEl;
  };

  const container = document.createElement('div');
  Array.from(doc.body.childNodes).forEach((child) => {
    const cleaned = cleanNode(child);
    if (cleaned) container.appendChild(cleaned);
  });

  return container.innerHTML;
}

export const DEFAULT_TERMS_HTML = [
  '<ol>',
  '<li>Penyewa wajib meninggalkan <strong>1 identitas asli</strong> (KTP/SIM/Paspor/KTM) sesuai pilihan dokumen jaminan saat pengambilan alat.</li>',
  '<li>Pembayaran dilakukan penuh melalui <strong>QRIS</strong> sesuai total biaya sewa dan dibuktikan dengan unggah bukti transaksi.</li>',
  '<li>Identitas jaminan dikembalikan saat seluruh alat kembali tepat waktu dalam kondisi baik dan lengkap.</li>',
  '<li>Keterlambatan pengembalian dikenakan <strong>denda 50%</strong> dari harga sewa harian per hari keterlambatan.</li>',
  '<li>Untuk opsi <strong>Antar ke Lokasi</strong>, pastikan alamat pengantaran jelas dan nomor WhatsApp aktif saat kurir menuju lokasi.</li>',
  '</ol>',
].join('');
