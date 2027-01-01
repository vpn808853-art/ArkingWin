import { ReactNode, useEffect, useState } from 'react';
import { ArrowLeft, Plus, Volume2, VolumeX, Wallet } from 'lucide-react';
import { isSoundMuted, toggleSoundMuted } from '../services/soundService';

interface FullscreenGameShellProps {
  title: string;
  subtitle: string;
  themeClass: string;
  balance: number;
  onClose: () => void;
  onRecharge: () => void;
  children: ReactNode;
}

export function FullscreenGameShell({
  title,
  subtitle,
  themeClass,
  balance,
  onClose,
  onRecharge,
  children,
}: FullscreenGameShellProps) {
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`fixed inset-0 z-[55] flex flex-col text-white ${themeClass}`}
    >
      {/* Sticky Full-Screen Top Bar: Back + Title + Live Wallet */}
      <header className="shrink-0 h-14 px-3 sm:px-5 bg-black/30 backdrop-blur-md border-b border-white/12 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Home"
            className="w-9 h-9 rounded-xl bg-white/12 hover:bg-white/20 ring-1 ring-white/15 flex items-center justify-center text-white shrink-0 cursor-pointer active:scale-95 transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0 leading-tight">
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
              {title}
            </h1>
            <p className="text-[10px] sm:text-[11px] text-white/70 font-semibold truncate">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMuted(toggleSoundMuted())}
            aria-label={muted ? 'Unmute game sound' : 'Mute game sound'}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 ring-1 ring-white/15 flex items-center justify-center text-white shrink-0 cursor-pointer active:scale-95 transition-all"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-300" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-300" />
            )}
          </button>

          <button
            type="button"
            onClick={onRecharge}
            aria-label="Wallet balance and recharge"
            className="min-h-[38px] max-w-[152px] sm:max-w-[200px] pl-2 pr-1.5 py-1 rounded-xl bg-white/12 hover:bg-white/18 ring-1 ring-emerald-300/40 flex items-center gap-1.5 shrink-0 cursor-pointer transition-all shadow-[0_2px_10px_-2px_rgba(16,185,129,0.35)]"
          >
            <Wallet className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <div className="text-left leading-none min-w-0">
              <p className="text-[9px] font-bold text-emerald-200 uppercase tracking-wide">
                Wallet
              </p>
              <p className="text-[11px] sm:text-xs font-extrabold font-mono tabular-nums text-white truncate mt-0.5">
                ₹{balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
            <span className="w-6 h-6 rounded-lg bg-emerald-400 text-slate-950 flex items-center justify-center shrink-0">
              <Plus className="w-3.5 h-3.5" strokeWidth={2.8} />
            </span>
          </button>
        </div>
      </header>

      {/* Full-Screen Scrollable Game Canvas */}
      <div className="flex-1 overflow-y-auto overscroll-contain">
        <div className="min-h-full w-full max-w-lg mx-auto px-3 sm:px-5 py-3 sm:py-5 pb-safe flex flex-col justify-between gap-3">
          {children}
        </div>
      </div>
    </div>
  );
}
