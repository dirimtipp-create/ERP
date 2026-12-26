import React, { useState, useEffect, useRef } from 'react';
import { Send, Trash2, AlertCircle } from 'lucide-react';
import type { ChatMessage } from '../types/market';
import { formatDateTime } from '../utils/format';
import { MarkdownReport, SourcesList } from './MarkdownReport';

interface ChatViewProps {
  messages: ChatMessage[];
  onAddMessage: (msg: ChatMessage) => void;
  onClearMessages: () => void;
  prefillPrompt: string | null;
  onClearPrefill: () => void;
}

const STARTER_QUESTIONS = [
  'BIST 100’de temel analizle güçlü şirket seçerken hangi 4 orana bakmalıyım?',
  'THYAO ile PGSUS’u risk, borçluluk ve büyüme açısından karşılaştır.',
  'Stop-loss seviyemi rastgele yüzde yerine nasıl daha doğru belirlerim?',
  'Aylık düzenli yatırımla (DCA) riski nasıl azaltabilirim?',
];

export function ChatView({
  messages,
  onAddMessage,
  onClearMessages,
  prefillPrompt,
  onClearPrefill,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefillPrompt) {
      setInput(prefillPrompt);
      onClearPrefill();
    }
  }, [prefillPrompt, onClearPrefill]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, loading]);

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: prompt,
      createdAt: new Date().toISOString(),
    };

    onAddMessage(userMsg);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const historyPayload = messages.slice(-8).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: prompt,
          history: historyPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Yanıt alınamadı.');

      onAddMessage({
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: data.content,
        sources: Array.isArray(data.sources) ? data.sources : [],
        createdAt: data.generatedAt || new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bağlantı hatası oluştu.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl flex flex-col min-h-[600px] max-h-[calc(100vh-140px)]">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Strateji ve Araştırma Sohbeti</h2>
          <p className="text-xs text-slate-500">
            Hisse karşılaştırması, risk yönetimi ve güncel piyasa sorularınızı web destekli sorabilirsiniz.
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearMessages}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-xs font-medium text-slate-600 transition-colors shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Temizle</span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
        {messages.length === 0 ? (
          <div className="py-10 text-center max-w-xl mx-auto">
            <h3 className="text-base font-semibold text-slate-900">Ajanla Stratejinizi Test Edin</h3>
            <p className="text-sm text-slate-600 mt-1">
              Bir yatırım fikrinizi veya hisse karşılaştırmasını yazın; ajan güncel haberlerle hem fırsatları hem riskleri özetlesin.
            </p>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              {STARTER_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-100 hover:border-slate-300 text-xs leading-relaxed text-slate-800 transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={
                  msg.role === 'user'
                    ? 'max-w-[85%] sm:max-w-[70%] rounded-xl px-4 py-3 bg-slate-900 text-white text-sm leading-relaxed'
                    : 'w-full max-w-[92%] rounded-xl px-5 py-4 bg-slate-50 border border-slate-200 text-slate-800'
                }
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                ) : (
                  <>
                    <MarkdownReport content={msg.text} compact />
                    {msg.sources && msg.sources.length > 0 && <SourcesList sources={msg.sources} />}
                  </>
                )}
                <p
                  className={`text-[11px] mt-2 tabular-nums ${
                    msg.role === 'user' ? 'text-slate-400 text-right' : 'text-slate-400'
                  }`}
                >
                  {formatDateTime(msg.createdAt)}
                </p>
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="rounded-xl px-5 py-4 bg-slate-50 border border-slate-200 max-w-md space-y-2">
            <p className="text-xs text-slate-500">Web kaynakları kontrol edilip yanıt hazırlanıyor...</p>
            <div className="h-3.5 w-3/4 bg-slate-200 rounded animate-pulse" />
            <div className="h-3.5 w-1/2 bg-slate-200 rounded animate-pulse" />
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 flex items-start gap-2 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="px-4 py-3 border-t border-slate-200 bg-slate-50/60 flex items-center gap-2.5 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Bir hisse, sektör veya strateji sorusu yazın..."
          className="flex-1 h-10 px-3.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
        >
          <Send className="w-4 h-4" />
          <span>Gönder</span>
        </button>
      </form>
    </div>
  );
}
