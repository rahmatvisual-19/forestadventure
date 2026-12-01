import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bot,
  Compass,
  ExternalLink,
  RotateCcw,
  Send,
  X,
  ArrowRight,
} from 'lucide-react';
import { useGuidedTour } from './GuidedTour';
import { CatalogItemDTO } from '../../shared/types';
import { apiFetch } from '../lib/api';
import { readFastCache, writeFastCache } from '../lib/fastCache';
import { useCart } from '../lib/cart';
import { MpProduct, mpFetch } from './marketplace/marketplaceApi';
import {
  AssistantAction,
  AssistantContext,
  AssistantPublicSettings,
  buildWelcomeMessage,
  generateAssistantReply,
  QUICK_TOPICS,
} from '../lib/assistantKnowledge';

interface ChatMessage {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  actions?: AssistantAction[];
}

interface SmartAssistantWidgetProps {
  settings: AssistantPublicSettings;
  whatsappUrl: string;
  hidden?: boolean;
}

/**
 * Merender teks jawaban asisten dengan dukungan **tebal**, *miring*, dan `kode`
 * secara aman tanpa dangerouslySetInnerHTML.
 */
function FormattedAssistantText({ text }: { text: string }) {
  const lines = text.split('\n');

  const renderInline = (line: string, lineIdx: number) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
    return tokens.map((token, idx) => {
      if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
        return (
          <strong key={`${lineIdx}-${idx}`} className="font-bold text-pine dark:text-offwhite">
            {token.slice(2, -2)}
          </strong>
        );
      }
      if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
        return (
          <em key={`${lineIdx}-${idx}`} className="italic">
            {token.slice(1, -1)}
          </em>
        );
      }
      if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
        return (
          <code
            key={`${lineIdx}-${idx}`}
            className="px-1 py-0.5 rounded bg-pine/10 dark:bg-offwhite/15 font-mono text-[11px]"
          >
            {token.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={`${lineIdx}-${idx}`}>{token}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-1 text-xs sm:text-[13px] leading-relaxed break-words">
      {lines.map((line, idx) =>
        line.trim() === '' ? (
          <div key={idx} className="h-1.5" />
        ) : (
          <p key={idx}>{renderInline(line, idx)}</p>
        )
      )}
    </div>
  );
}

export function SmartAssistantWidget({
  settings,
  whatsappUrl,
  hidden = false,
}: SmartAssistantWidgetProps) {
  const navigate = useNavigate();
  const { startTour } = useGuidedTour();
  const { tanggalAmbil, tanggalKembali, durasiHari, cart } = useCart();
  const totalCartUnits = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty, 0),
    [cart]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Lazy load katalog live hanya saat chat dibuka (memanfaatkan cache React Query & fastCache)
  const catalogCacheKey = `catalog:${tanggalAmbil}:${tanggalKembali}`;
  const catalogQuery = useQuery({
    queryKey: ['catalog', tanggalAmbil, tanggalKembali],
    queryFn: async () => {
      const data = await apiFetch<{
        items: CatalogItemDTO[];
      }>(`/api/catalog?tanggal_ambil=${tanggalAmbil}&tanggal_kembali=${tanggalKembali}`);
      writeFastCache(catalogCacheKey, data, 120_000);
      return data;
    },
    initialData: () => readFastCache<{ items: CatalogItemDTO[] }>(catalogCacheKey),
    enabled: isOpen,
    staleTime: 60_000,
  });

  // Lazy load produk jual beli hanya saat chat dibuka
  const marketplaceQuery = useQuery({
    queryKey: ['assistant-marketplace-products'],
    queryFn: async () => {
      const data = await mpFetch<{ items: MpProduct[] }>('/api/products?limit=40&sort=terbaru');
      writeFastCache('assistant-mp-items', data.items, 120_000);
      return data.items;
    },
    initialData: () =>
      readFastCache<MpProduct[]>('assistant-mp-items') ||
      readFastCache<MpProduct[]>('mp-products:default'),
    enabled: isOpen,
    staleTime: 60_000,
  });

  const context = useMemo<AssistantContext>(
    () => ({
      settings,
      catalogItems: catalogQuery.data?.items || [],
      marketplaceProducts: marketplaceQuery.data || [],
      tanggalAmbil,
      tanggalKembali,
      durasiHari,
      cartCount: totalCartUnits,
      whatsappUrl,
    }),
    [
      settings,
      catalogQuery.data?.items,
      marketplaceQuery.data,
      tanggalAmbil,
      tanggalKembali,
      durasiHari,
      totalCartUnits,
      whatsappUrl,
    ]
  );

  // Inisialisasi pesan sambutan pertama kali saat dibuka
  useEffect(() => {
    if (isOpen && messages.length === 0) {
      const welcome = buildWelcomeMessage(context);
      setMessages([
        {
          id: 'welcome-0',
          sender: 'assistant',
          text: welcome.text,
          actions: welcome.actions,
        },
      ]);
    }
  }, [isOpen, messages.length, context]);

  // Auto-scroll ke pesan terbaru
  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isOpen]);

  // Tutup dengan tombol Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleSend = (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;

    const reply = generateAssistantReply(trimmed, context);
    const now = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `u-${now}`, sender: 'user', text: trimmed },
      {
        id: `a-${now + 1}`,
        sender: 'assistant',
        text: reply.text,
        actions: reply.actions,
      },
    ]);
    setInputValue('');
  };

  const handleReset = () => {
    const welcome = buildWelcomeMessage(context);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        sender: 'assistant',
        text: welcome.text,
        actions: welcome.actions,
      },
    ]);
  };

  const handleActionClick = (action: AssistantAction) => {
    if (action.type === 'tour') {
      const startIdx = Number(action.target) || 0;
      setIsOpen(false);
      startTour(startIdx);
    } else if (action.type === 'route') {
      setIsOpen(false);
      navigate(action.target);
    } else if (action.type === 'prompt') {
      handleSend(action.target);
    }
  };

  if (hidden) return null;

  const storeName = settings.nama_usaha?.trim() || 'Forest Adventure';

  return (
    <>
      {/* Tombol Ikon Chatbot Melayang di kiri bawah (menggantikan tombol WA bawah) */}
      {!isOpen && (
        <button
          type="button"
          data-tour="assistant-launcher"
          onClick={() => setIsOpen(true)}
          title={`Buka Asisten Pintar ${storeName}`}
          aria-label={`Buka Asisten Pintar ${storeName}`}
          className="no-print fixed left-3 bottom-4 sm:left-5 sm:bottom-5 z-[var(--z-floating)] inline-flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-pine hover:bg-pine-light dark:bg-amber dark:hover:bg-amber/90 text-amber dark:text-pine shadow-[var(--shadow-lg)] border-2 border-amber/60 dark:border-pine/25 transition-transform duration-200 hover:scale-105"
        >
          <Bot className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true" />
        </button>
      )}

      {/* Panel Jendela Chatbot */}
      {isOpen && (
        <section
          role="dialog"
          aria-modal="false"
          aria-label={`Asisten Pintar ${storeName}`}
          className="no-print fixed inset-x-3 bottom-3 top-16 sm:inset-auto sm:left-5 sm:bottom-5 sm:w-[400px] sm:h-[580px] sm:max-h-[82vh] z-[60] flex flex-col rounded-2xl bg-offwhite dark:bg-pine-dark text-pine dark:text-offwhite border border-pine/25 dark:border-amber/35 shadow-2xl overflow-hidden"
        >
          {/* Header Chatbot */}
          <div className="shrink-0 px-4 py-3 bg-pine text-offwhite border-b border-offwhite/15 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-amber text-pine flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="font-heading font-extrabold uppercase text-base sm:text-lg leading-tight truncate">
                  Asisten {storeName}
                </h2>
                <p className="text-[11px] text-offwhite/80 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" aria-hidden="true" />
                  <span>Online · Data Toko Live</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleReset}
                title="Mulai ulang percakapan"
                aria-label="Mulai ulang percakapan"
                className="w-9 h-9 rounded-lg hover:bg-offwhite/10 inline-flex items-center justify-center transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Tutup asisten"
                aria-label="Tutup asisten"
                className="w-9 h-9 rounded-lg hover:bg-offwhite/10 inline-flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Area Pesan */}
          <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 bg-offwhite dark:bg-pine-dark">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 ${
                    msg.sender === 'user'
                      ? 'bg-pine text-offwhite dark:bg-amber dark:text-pine rounded-br-sm text-xs sm:text-[13px] font-medium'
                      : 'bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-offwhite/15 rounded-bl-sm'
                  }`}
                >
                  {msg.sender === 'user' ? (
                    <p className="leading-relaxed break-words">{msg.text}</p>
                  ) : (
                    <FormattedAssistantText text={msg.text} />
                  )}
                </div>

                {/* Tombol Aksi di bawah bubble asisten */}
                {msg.sender === 'assistant' && msg.actions && msg.actions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[92%]">
                    {msg.actions.map((act, idx) =>
                      act.type === 'external' ? (
                        <a
                          key={idx}
                          href={act.target}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brandgreen hover:bg-brandgreen-dark text-white text-[11px] font-bold transition-colors"
                        >
                          <span>{act.label}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleActionClick(act)}
                          className={
                            act.type === 'tour'
                              ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber text-pine hover:bg-amber/90 text-[11px] font-extrabold shadow-sm transition-colors'
                              : 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-pine/25 dark:border-amber/40 bg-offwhite-card dark:bg-pine-surface hover:bg-pine hover:text-offwhite dark:hover:bg-amber dark:hover:text-pine text-[11px] font-bold transition-colors'
                          }
                        >
                          {act.type === 'tour' && <Compass className="w-3.5 h-3.5 shrink-0" />}
                          <span>{act.label}</span>
                          <ArrowRight className="w-3 h-3 shrink-0" />
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            ))}
            <div ref={scrollEndRef} />
          </div>

          {/* Strip Pertanyaan Cepat */}
          <div className="shrink-0 px-3 py-2 bg-offwhite-card dark:bg-pine-surface border-t border-pine/10 dark:border-offwhite/10">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {QUICK_TOPICS.map((topic) => (
                <button
                  key={topic.label}
                  type="button"
                  onClick={() => {
                    if (topic.startTour) {
                      setIsOpen(false);
                      startTour(0);
                    } else {
                      handleSend(topic.prompt);
                    }
                  }}
                  className={
                    topic.startTour
                      ? 'shrink-0 px-2.5 py-1.5 rounded-full bg-amber text-pine hover:bg-amber/90 text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors'
                      : 'shrink-0 px-2.5 py-1.5 rounded-full border border-pine/20 dark:border-offwhite/20 bg-offwhite dark:bg-pine-dark hover:bg-pine hover:text-offwhite dark:hover:bg-amber dark:hover:text-pine text-[11px] font-bold transition-colors'
                  }
                >
                  {topic.startTour && <Compass className="w-3 h-3 shrink-0" />}
                  <span>{topic.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Form Input Pesan */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend(inputValue);
              inputRef.current?.focus();
            }}
            className="shrink-0 p-2.5 bg-offwhite-card dark:bg-pine-surface border-t border-pine/15 dark:border-offwhite/15 flex items-center gap-2"
          >
            <label htmlFor="input-asisten-lokal" className="sr-only">
              Tanyakan sesuatu tentang website ini
            </label>
            <input
              ref={inputRef}
              id="input-asisten-lokal"
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Tanya harga tenda, DP 50%, cara sewa..."
              className="flex-1 min-w-0 min-h-[40px] px-3 py-2 rounded-xl bg-offwhite dark:bg-pine-dark border border-pine/25 dark:border-offwhite/25 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber"
            />
            <button
              type="submit"
              disabled={!inputValue.trim()}
              aria-label="Kirim pertanyaan"
              className="min-w-[40px] min-h-[40px] rounded-xl bg-pine text-offwhite dark:bg-amber dark:text-pine inline-flex items-center justify-center disabled:opacity-40 hover:opacity-90 transition-opacity shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
