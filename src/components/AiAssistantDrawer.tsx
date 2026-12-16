import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, ShoppingBag, Sparkles, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  buildWhatsAppUrl,
  formatPriceKgs,
  OFFICIAL_WHATSAPP_NUMBER,
} from '../utils/commerce';
import { t, loc, tr } from '../utils/i18n';
import { photoSources } from '../utils/images';
import type { Product } from '../types/store';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  recommendedProductIds?: string[];
}

export function AiAssistantDrawer() {
  const {
    lang,
    isAiOpen,
    setIsAiOpen,
    isCartOpen,
    products,
    rememberProducts,
    settings,
    addToCart,
    navigate,
  } = useStore();
  const labels = t(lang);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'greeting',
      role: 'assistant',
      text: labels.aiGreeting,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].id === 'greeting'
        ? [{ id: 'greeting', role: 'assistant', text: labels.aiGreeting }]
        : prev
    );
  }, [labels.aiGreeting]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: lang,
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        recommendedProductIds?: string[];
        recommendedProducts?: Product[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Не удалось получить ответ от AI-консультанта.');
      }
      // Recommended items may not be among the products loaded so far.
      rememberProducts((data.recommendedProducts || []).filter(Boolean));

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply || '',
          recommendedProductIds: data.recommendedProductIds || [],
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка соединения с AI-сервисом.');
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = tr(lang, {
    ru: [
      'Помогите определить тип кожи и подобрать утренний и вечерний уход',
      'Какие корейские витамины и маски сейчас в наличии?',
      'Адреса магазинов в Бишкеке и условия доставки',
    ],
    kg: [
      'Кургак териге эртең мененки жана кечки кам көрүү тандап бериңиз',
      'Кандай витаминдер бар?',
      'Дүкөндөрдүн даректери жана жеткирүү шарттары',
    ],
    en: [
      'Help me identify my skin type and build a morning and evening routine',
      'Which Korean vitamins and masks are in stock right now?',
      'Store addresses in Bishkek and delivery terms',
    ],
    ko: [
      '피부 타입을 알려 주시고 아침·저녁 루틴을 추천해 주세요',
      '지금 재고가 있는 한국 비타민과 마스크는 무엇인가요?',
      '비슈케크 매장 주소와 배송 조건이 궁금해요',
    ],
  });

  const activeWhatsapp = settings.whatsappNumber || OFFICIAL_WHATSAPP_NUMBER;
  const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.text;
  const managerChatHref =
    buildWhatsAppUrl(
      activeWhatsapp,
      lastUserMessage
        ? tr(lang, {
            ru: `Здравствуйте, менеджер NOVANTÉ! Мой вопрос после подбора ухода: ${lastUserMessage}`,
            kg: `Саламатсызбы, NOVANTÉ менеджери! Менин суроом: ${lastUserMessage}`,
            en: `Hello, NOVANTÉ manager! My question after the skincare consultation: ${lastUserMessage}`,
            ko: `안녕하세요, NOVANTÉ 매니저님! 상담 후 질문이 있습니다: ${lastUserMessage}`,
          })
        : tr(lang, {
            ru: 'Здравствуйте, NOVANTÉ! Нужна консультация менеджера по уходу за кожей.',
            kg: 'Саламатсызбы, NOVANTÉ! Кам көрүү боюнча менеджердин кеңеши керек эле.',
            en: "Hello, NOVANTÉ! I'd like a manager's advice on skincare.",
            ko: '안녕하세요, NOVANTÉ! 스킨케어 관련 매니저 상담을 받고 싶습니다.',
          })
    ) || 'https://wa.me/996777660601';

  const floatingWhatsappHref =
    buildWhatsAppUrl(
      activeWhatsapp,
      tr(lang, {
        ru: 'Здравствуйте, NOVANTÉ Skincare! Хочу проконсультироваться по выбору косметики.',
        kg: 'Саламатсызбы, NOVANTÉ Skincare! Косметика боюнча кеңеш алгым келет.',
        en: "Hello, NOVANTÉ Skincare! I'd like advice on choosing cosmetics.",
        ko: '안녕하세요, NOVANTÉ Skincare! 화장품 선택에 대해 상담받고 싶습니다.',
      })
    ) || 'https://wa.me/996777660601';

  return (
    <>
      {/* Floating WhatsApp + AI Concierge Stack */}
      {!isAiOpen && !isCartOpen && (
        <div className="fixed right-3 bottom-3 z-40 flex flex-col items-end gap-2 sm:right-6 sm:bottom-6 sm:gap-2.5">
          <a
            href={floatingWhatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`WhatsApp ${activeWhatsapp}`}
            className="inline-flex items-center gap-2 border border-[#153E38] bg-white px-4 py-2 text-xs font-semibold text-[#153E38] shadow-lg transition-transform hover:-translate-y-0.5 hover:bg-[#E9EFEA] sm:px-5 sm:py-2.5"
          >
            <MessageCircle className="h-4 w-4 text-[#153E38]" />
            <span>WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={() => setIsAiOpen(true)}
            className="inline-flex items-center gap-2 border border-[#D9C7A0]/70 bg-[#153E38] px-4 py-2.5 text-xs font-semibold text-white shadow-xl transition-transform hover:-translate-y-0.5 hover:bg-[#10312C] sm:gap-2.5 sm:px-5 sm:py-3"
          >
            <Sparkles className="h-4 w-4 text-[#D9C7A0]" />
            <span>{labels.aiFloatingLabel}</span>
          </button>
        </div>
      )}

      {/* AI Chat Drawer */}
      {isAiOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0E2B26]/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={labels.aiTitle}
        >
          <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#153E38]/15 bg-[#153E38] px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-5 w-5 text-[#D9C7A0]" />
                <div>
                  <h2 className="text-sm font-semibold tracking-wider text-white">
                    {labels.aiTitle}
                  </h2>
                  <p className="text-[11px] text-[#B7CBB8]">{labels.brandTagline}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAiOpen(false)}
                aria-label={tr(lang, { ru: "Закрыть AI-консультант", kg: "AI-консультантты жабуу", en: "Close AI assistant", ko: "AI 상담 닫기" })}
                className="p-1.5 text-white/80 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto bg-[#F3F6F4] px-5 py-5">
              {messages.map((msg) => {
                const recommended = (msg.recommendedProductIds || [])
                  .map((id) => products.find((p) => p.id === id))
                  .filter((p): p is NonNullable<typeof p> => Boolean(p));

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] whitespace-pre-wrap px-4 py-3 text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-[#153E38] text-white'
                          : 'border border-[#153E38]/12 bg-white text-[#0E2B26]'
                      }`}
                    >
                      {msg.text}
                    </div>

                    {recommended.length > 0 && (
                      <div className="mt-2.5 w-full max-w-[92%] space-y-2">
                        {recommended.map((prod) => (
                          <div
                            key={prod.id}
                            className="flex items-center justify-between gap-3 border border-[#153E38]/15 bg-white p-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                {...photoSources(prod.imageUrl, '48px')}
                                alt={loc(prod.name, lang)}
                                referrerPolicy="no-referrer"
                                className="h-12 w-12 shrink-0 object-cover bg-[#EEF2EF]"
                              />
                              <div className="min-w-0">
                                <p className="text-[10px] font-semibold uppercase text-[#153E38]">
                                  {prod.brandName}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsAiOpen(false);
                                    navigate(`/product/${prod.slug}`);
                                  }}
                                  className="truncate block max-w-full text-left text-xs font-medium text-[#0E2B26] hover:underline"
                                >
                                  {loc(prod.name, lang)}
                                </button>
                                <p className="tabular-nums text-xs font-semibold text-[#153E38]">
                                  {formatPriceKgs(prod.priceKgs, lang)} ·{' '}
                                  {prod.stock > 0 ? labels.inStock : labels.outOfStock}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={prod.stock <= 0}
                              onClick={() => addToCart(prod.id, 1)}
                              aria-label={`${labels.addToCart}: ${loc(prod.name, lang)}`}
                              className="shrink-0 bg-[#153E38] p-2 text-white hover:bg-[#10312C] disabled:opacity-40"
                            >
                              <ShoppingBag className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {loading && (
                <div className="inline-block border border-[#153E38]/12 bg-white px-4 py-2.5 text-xs text-[#153E38]">
                  {labels.aiThinking}
                </div>
              )}

              {error && (
                <div className="border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
                  {error}
                </div>
              )}

              {messages.length === 1 && (
                <div className="pt-2 space-y-2">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="block w-full border border-[#153E38]/20 bg-white px-3.5 py-2.5 text-left text-xs text-[#0E2B26] transition-colors hover:border-[#153E38] hover:bg-[#B7CBB8]/15"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              <div ref={endRef} />
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[#153E38]/10 bg-[#E9EFEA] px-4 py-2.5">
              <span className="text-[11px] font-medium text-[#0E2B26]/75">
                {activeWhatsapp}
              </span>
              <a
                href={managerChatHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#153E38] hover:underline"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>{labels.contactManagerWhatsapp}</span>
              </a>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="flex items-center gap-2 border-t border-[#153E38]/15 bg-white p-4"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={labels.aiPlaceholder}
                aria-label={labels.aiPlaceholder}
                className="flex-1 border border-[#153E38]/20 px-3.5 py-2.5 text-sm text-[#0E2B26] focus:border-[#153E38] focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label={labels.aiSend}
                className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#153E38] text-white hover:bg-[#10312C] disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
