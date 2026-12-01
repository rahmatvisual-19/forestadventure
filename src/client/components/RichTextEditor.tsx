import React, { useEffect, useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react';
import { normalizeAndSanitizeRichText } from '../lib/richText';

interface RichTextEditorProps {
  id?: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

interface ToolbarBtn {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  command: string;
  arg?: string;
}

const TOOLBAR_GROUPS: ToolbarBtn[][] = [
  [
    { label: 'Undo (Ctrl+Z)', icon: Undo2, command: 'undo' },
    { label: 'Redo (Ctrl+Y)', icon: Redo2, command: 'redo' },
  ],
  [
    { label: 'Tebal / Bold (Ctrl+B)', icon: Bold, command: 'bold' },
    { label: 'Miring / Italic (Ctrl+I)', icon: Italic, command: 'italic' },
    { label: 'Garis Bawah / Underline (Ctrl+U)', icon: Underline, command: 'underline' },
    { label: 'Coret / Strikethrough', icon: Strikethrough, command: 'strikeThrough' },
  ],
  [
    { label: 'Judul Besar (H2)', icon: Heading2, command: 'formatBlock', arg: 'H2' },
    { label: 'Sub Judul (H3)', icon: Heading3, command: 'formatBlock', arg: 'H3' },
    { label: 'Kutipan / Catatan Penting', icon: Quote, command: 'formatBlock', arg: 'BLOCKQUOTE' },
  ],
  [
    { label: 'Daftar Poin (Bullet)', icon: List, command: 'insertUnorderedList' },
    { label: 'Daftar Bernomor (1, 2, 3)', icon: ListOrdered, command: 'insertOrderedList' },
  ],
  [
    { label: 'Rata Kiri', icon: AlignLeft, command: 'justifyLeft' },
    { label: 'Rata Tengah', icon: AlignCenter, command: 'justifyCenter' },
    { label: 'Rata Kanan', icon: AlignRight, command: 'justifyRight' },
  ],
  [{ label: 'Bersihkan Format', icon: RemoveFormatting, command: 'removeFormat' }],
];

export function RichTextEditor({
  id,
  value,
  onChange,
  placeholder = 'Ketik Syarat & Ketentuan sewa di sini...',
  disabled = false,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastHtmlRef = useRef<string>('');

  // Sinkronkan konten eksternal (saat data awal selesai dimuat dari server)
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const normalized = normalizeAndSanitizeRichText(value);
    if (normalized !== lastHtmlRef.current && el.innerHTML !== normalized) {
      el.innerHTML = normalized;
      lastHtmlRef.current = normalized;
    }
  }, [value]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const html = el.innerHTML;
    lastHtmlRef.current = html;
    onChange(html);
  };

  const execCommand = (command: string, arg?: string) => {
    if (disabled) return;
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, arg);
    emitChange();
  };

  return (
    <div className="rounded-lg border border-pine/25 dark:border-white/15 bg-white dark:bg-[#0c1b12] overflow-hidden focus-within:ring-2 focus-within:ring-amber/60">
      {/* Toolbar ala Google Docs */}
      <div
        role="toolbar"
        aria-label="Toolbar format dokumen"
        className="flex flex-wrap items-center gap-1 px-2.5 py-2 bg-offwhite-muted dark:bg-[#12261b] border-b border-pine/15 dark:border-white/10"
      >
        {TOOLBAR_GROUPS.map((group, gIdx) => (
          <React.Fragment key={gIdx}>
            {gIdx > 0 && (
              <span
                aria-hidden="true"
                className="w-px h-5 bg-pine/15 dark:bg-white/15 mx-0.5 hidden sm:inline-block"
              />
            )}
            <div className="flex items-center gap-0.5">
              {group.map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.label}
                    type="button"
                    disabled={disabled}
                    title={btn.label}
                    aria-label={btn.label}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      execCommand(btn.command, btn.arg);
                    }}
                    className="w-8 h-8 rounded flex items-center justify-center text-pine/80 dark:text-offwhite/85 hover:bg-pine/10 dark:hover:bg-white/10 active:bg-amber/30 disabled:opacity-40 transition-colors"
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </React.Fragment>
        ))}

        <button
          type="button"
          disabled={disabled}
          title="Paragraf Normal"
          onMouseDown={(e) => {
            e.preventDefault();
            execCommand('formatBlock', 'P');
          }}
          className="ml-auto px-2 h-8 rounded text-[11px] font-bold text-pine/75 dark:text-offwhite/75 hover:bg-pine/10 dark:hover:bg-white/10 transition-colors"
        >
          Normal
        </button>
      </div>

      {/* Area Ketik Dokumen WYSIWYG */}
      <div className="relative">
        <div
          id={id}
          ref={editorRef}
          contentEditable={!disabled}
          suppressContentEditableWarning
          onInput={emitChange}
          onBlur={emitChange}
          data-placeholder={placeholder}
          className="rich-doc-content min-h-[220px] max-h-[420px] overflow-y-auto px-4 py-3.5 text-sm leading-relaxed text-pine dark:text-offwhite outline-none"
        />
      </div>

      <div className="px-3 py-1.5 bg-offwhite-muted/60 dark:bg-[#12261b]/70 border-t border-pine/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-pine/65 dark:text-offwhite/60">
        <span>
          Tampilan yang Anda ketik di sini (tebal, miring, judul, daftar poin/nomor, rata teks)
          akan muncul persis sama di Modal S&amp;K &amp; Invoice.
        </span>
        <span className="font-mono text-[10px] opacity-80">Ctrl+B · Ctrl+I · Ctrl+U</span>
      </div>
    </div>
  );
}
