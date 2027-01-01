import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Bot,
  Check,
  Copy,
  ExternalLink,
  Headphones,
  Mail,
  MessageCircle,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CustomerSupportConfig,
  GameSettings,
  ToastKind,
  UpiDeposit,
  UpiWithdrawal,
  UserWallet,
} from '../types/game';
import {
  createInitialGreeting,
  generateSupportAiReply,
  SUPPORT_QUICK_QUESTIONS,
  SupportActionKind,
  SupportAiContext,
  SupportChatMessage,
} from '../services/supportAiService';

interface SupportModalProps {
  isOpen: boolean;
  supportConfig: CustomerSupportConfig;
  wallet: UserWallet;
  deposits: UpiDeposit[];
  withdrawals: UpiWithdrawal[];
  gameSettings: GameSettings;
  isAdmin: boolean;
  onOpenRecharge?: () => void;
  onOpenRules?: () => void;
  onClose: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

// Safely render **bold** highlights as React <strong> elements without raw HTML injection.
function renderRichText(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-extrabold text-inherit">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function SupportModal({
  isOpen,
  supportConfig,
  wallet,
  deposits,
  withdrawals,
  gameSettings,
  isAdmin,
  onOpenRecharge,
  onOpenRules,
  onClose,
  onToast,
}: SupportModalProps) {
  const [activeTab, setActiveTab] = useState<'ai' | 'contact'>('ai');
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const aiContext: SupportAiContext = useMemo(
    () => ({
      wallet,
      deposits,
      withdrawals,
      gameSettings,
      supportConfig,
      isAdmin,
    }),
    [wallet, deposits, withdrawals, gameSettings, supportConfig, isAdmin]
  );

  const [messages, setMessages] = useState<SupportChatMessage[]>(() => [
    createInitialGreeting(aiContext),
  ]);

  const hasAny =
    Boolean(supportConfig.telegramLink) ||
    Boolean(supportConfig.whatsappLink) ||
    Boolean(supportConfig.supportEmail);

  // Refresh greeting if chat only has the welcome message and modal reopens
  useEffect(() => {
    if (isOpen && messages.length === 1 && messages[0].id === 'welcome_bot') {
      setMessages([createInitialGreeting(aiContext)]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Auto-scroll chat to bottom
  useEffect(() => {
    if (activeTab === 'ai' && isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isTyping, activeTab, isOpen]);

  // Cleanup typing timer
  useEffect(() => {
    return () => {
      if (typingTimerRef.current) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  const handleCopyEmail = async () => {
    if (!supportConfig.supportEmail) return;
    try {
      await navigator.clipboard.writeText(supportConfig.supportEmail);
      setCopiedEmail(true);
      onToast('success', 'Support email copied', supportConfig.supportEmail);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      onToast('error', 'Copy failed', 'Please copy the email address manually.');
    }
  };

  const handleSendQuestion = (textRaw: string) => {
    const query = textRaw.trim();
    if (!query || isTyping) return;

    const userMsg: SupportChatMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setIsTyping(true);

    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
    }

    typingTimerRef.current = window.setTimeout(() => {
      const reply = generateSupportAiReply(query, aiContext);
      const botMsg: SupportChatMessage = {
        id: `b_${Date.now()}`,
        sender: 'bot',
        text: reply.text,
        action: reply.action,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, botMsg]);
      setIsTyping(false);
    }, 320);
  };

  const handleActionClick = (kind: SupportActionKind) => {
    if (kind === 'contact') {
      setActiveTab('contact');
      return;
    }
    if (kind === 'recharge') {
      onClose();
      onOpenRecharge?.();
      return;
    }
    if (kind === 'rules') {
      onClose();
      onOpenRules?.();
    }
  };

  const handleClearChat = () => {
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
    }
    setIsTyping(false);
    setMessages([createInitialGreeting(aiContext)]);
    inputRef.current?.focus();
  };

  const hasUserMessages = messages.some((m) => m.sender === 'user');

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="relative z-10 w-full sm:max-w-md h-[88vh] sm:h-[660px] max-h-[92vh] bg-[#F4F7FA] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col"
          >
            {/* Royal Obsidian & Emerald Header */}
            <div className="relative bg-gradient-to-br from-[#0A1628] via-[#0F2537] to-[#0A3431] px-5 pt-4 pb-3.5 text-white shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                    {activeTab === 'ai' ? (
                      <Sparkles className="w-5 h-5" />
                    ) : (
                      <Headphones className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold tracking-tight leading-tight truncate">
                      Customer Support
                    </h3>
                    <p className="text-[11px] text-emerald-200/85 truncate mt-0.5">
                      {activeTab === 'ai'
                        ? 'AI Assistant · Instant 24×7 Help'
                        : 'Telegram, WhatsApp & Email'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close support modal"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white/90 flex items-center justify-center transition-colors shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Segmented Tab Switcher */}
              <div className="mt-3.5 grid grid-cols-2 gap-1 p-1 rounded-2xl bg-white/10 backdrop-blur-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab('ai')}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition-all ${
                    activeTab === 'ai'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5 shrink-0" />
                  <span>AI Assistant</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('contact')}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition-all ${
                    activeTab === 'contact'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5 shrink-0" />
                  <span>Contact Support</span>
                </button>
              </div>
            </div>

            {/* AI ASSISTANT TAB */}
            {activeTab === 'ai' ? (
              <div className="flex-1 min-h-0 flex flex-col">
                {/* Helper sub-bar */}
                <div className="px-4 py-2 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
                  <p className="text-[11px] font-semibold text-slate-500 truncate">
                    Ask in Hindi, Hinglish, English — or paste 12-digit UTR
                  </p>
                  {hasUserMessages && (
                    <button
                      type="button"
                      onClick={handleClearChat}
                      className="text-[11px] font-bold text-slate-500 hover:text-slate-900 flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                {/* Scrollable Chat Thread */}
                <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
                  {messages.map((msg) => {
                    const isBot = msg.sender === 'bot';
                    return (
                      <div
                        key={msg.id}
                        className={`flex items-end gap-2 ${
                          isBot ? 'justify-start' : 'justify-end'
                        }`}
                      >
                        {isBot && (
                          <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#0A1628] to-[#0A3431] text-emerald-300 flex items-center justify-center shrink-0 mb-0.5 shadow-xs">
                            <Bot className="w-3.5 h-3.5" />
                          </div>
                        )}
                        <div
                          className={`max-w-[84%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-line shadow-xs ${
                            isBot
                              ? 'bg-white text-slate-800 border border-slate-200/80 rounded-bl-md'
                              : 'bg-gradient-to-r from-[#0A1628] to-[#0A3431] text-white rounded-br-md'
                          }`}
                        >
                          {renderRichText(msg.text)}
                          {isBot && msg.action && (
                            <button
                              type="button"
                              onClick={() => handleActionClick(msg.action!.kind)}
                              className="mt-2.5 min-h-[34px] px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-extrabold flex items-center gap-1.5 transition-colors"
                            >
                              <span>{msg.action.label}</span>
                              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {isTyping && (
                    <div className="flex items-end gap-2 justify-start">
                      <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#0A1628] to-[#0A3431] text-emerald-300 flex items-center justify-center shrink-0">
                        <Bot className="w-3.5 h-3.5" />
                      </div>
                      <div className="bg-white border border-slate-200/80 rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-1.5 shadow-xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-bounce [animation-delay:0ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-bounce [animation-delay:120ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-bounce [animation-delay:240ms]" />
                      </div>
                    </div>
                  )}

                  <div ref={chatEndRef} />
                </div>

                {/* Quick Question Chips */}
                <div className="px-4 pt-2 pb-1.5 bg-white border-t border-slate-200/80 shrink-0">
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {SUPPORT_QUICK_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={isTyping}
                        onClick={() => handleSendQuestion(q)}
                        className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200 border border-slate-200 text-[11px] font-bold text-slate-700 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Input Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendQuestion(inputText);
                  }}
                  className="px-3.5 pt-1.5 pb-3.5 bg-white flex items-center gap-2 shrink-0 pb-safe"
                >
                  <input
                    ref={inputRef}
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Apna sawal ya 12-digit UTR likhein..."
                    className="flex-1 min-h-[44px] px-4 rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 text-sm text-slate-900 placeholder:text-slate-400"
                  />
                  <button
                    type="submit"
                    disabled={!inputText.trim() || isTyping}
                    aria-label="Send message"
                    className="min-h-[44px] min-w-[44px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 disabled:text-slate-400 text-white flex items-center justify-center shrink-0 transition-colors shadow-xs"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            ) : (
              /* CONTACT SUPPORT TAB */
              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 pb-safe">
                {supportConfig.supportNote && (
                  <p className="text-xs text-slate-700 leading-relaxed bg-white border border-slate-200/80 rounded-2xl px-4 py-3 shadow-xs">
                    {supportConfig.supportNote}
                  </p>
                )}

                {!hasAny ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 px-5 text-center space-y-2">
                    <p className="text-sm font-extrabold text-slate-800">
                      Support links coming soon
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Customer Support team has not added Telegram, WhatsApp, or Email links yet. Use the AI Assistant tab for instant help.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('ai')}
                      className="mt-2 min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-[#0A1628] to-[#0A3431] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>Ask AI Assistant</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {supportConfig.telegramLink && (
                      <a
                        href={supportConfig.telegramLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[60px] w-full px-4 rounded-2xl border border-sky-200 bg-white hover:bg-sky-50/70 text-sky-950 flex items-center justify-between gap-3 transition-colors shadow-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-sky-500 text-white flex items-center justify-center shrink-0">
                            <Send className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900">
                              Telegram Support
                            </p>
                            <p className="text-[11px] text-sky-700 truncate">
                              {supportConfig.telegramLink}
                            </p>
                          </div>
                        </div>
                        <ExternalLink className="w-4 h-4 text-sky-600 shrink-0" />
                      </a>
                    )}

                    {supportConfig.whatsappLink && (
                      <a
                        href={supportConfig.whatsappLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[60px] w-full px-4 rounded-2xl border border-emerald-200 bg-white hover:bg-emerald-50/70 text-emerald-950 flex items-center justify-between gap-3 transition-colors shadow-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                            <MessageCircle className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900">
                              WhatsApp Support
                            </p>
                            <p className="text-[11px] text-emerald-700 truncate">
                              {supportConfig.whatsappLink}
                            </p>
                          </div>
                        </div>
                        <ExternalLink className="w-4 h-4 text-emerald-600 shrink-0" />
                      </a>
                    )}

                    {supportConfig.supportEmail && (
                      <div className="min-h-[60px] w-full px-4 py-2.5 rounded-2xl border border-slate-200 bg-white flex items-center justify-between gap-2 shadow-xs">
                        <a
                          href={`mailto:${supportConfig.supportEmail}`}
                          className="flex items-center gap-3 min-w-0 flex-1"
                        >
                          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0A1628] to-[#0A3431] text-white flex items-center justify-center shrink-0">
                            <Mail className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900">
                              Email Support
                            </p>
                            <p className="text-[11px] text-slate-600 truncate">
                              {supportConfig.supportEmail}
                            </p>
                          </div>
                        </a>
                        <button
                          type="button"
                          onClick={handleCopyEmail}
                          className="min-h-[36px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 flex items-center gap-1 shrink-0 transition-colors"
                        >
                          {copiedEmail ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedEmail ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="rounded-2xl bg-emerald-50/70 border border-emerald-100 px-4 py-3 text-[11px] text-emerald-900 leading-relaxed">
                  <strong>Tip:</strong> Message karte waqt apni <strong>User ID</strong>, deposit issue ke liye <strong>12-digit UTR</strong>, ya withdrawal issue ke liye <strong>UPI ID</strong> zaroor bhejein.
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
