import { BookOpen, PlusCircle, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';

interface WalletCardProps {
  balance: number;
  isSandbox: boolean;
  onRecharge: () => void;
  onOpenRules: () => void;
  onReload: () => void;
}

export function WalletCard({
  balance,
  isSandbox,
  onRecharge,
  onOpenRules,
  onReload,
}: WalletCardProps) {
  const formatted = balance.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0A1628] via-[#0F2537] to-[#0A3431] text-white p-5 sm:p-6 shadow-[0_14px_34px_-12px_rgba(10,22,40,0.45)] ring-1 ring-white/10">
      {/* Subtle ambient highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-12 h-44 w-44 rounded-full bg-emerald-400/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-10 h-36 w-36 rounded-full bg-teal-300/10 blur-2xl"
      />

      <div className="relative z-10">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-emerald-200/90 font-medium">
            <Wallet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Available Balance</span>
            <span aria-hidden="true" className="text-white/30">·</span>
            <span className="text-slate-300">
              {isSandbox ? 'Guest View' : 'Synced'}
            </span>
          </div>
          <ShieldCheck className="w-4 h-4 text-emerald-400/80 shrink-0" />
        </div>

        <p className="mt-2 text-[2rem] sm:text-4xl font-extrabold tracking-tight font-mono tabular-nums text-white truncate">
          ₹{formatted}
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={onRecharge}
            className="min-h-[46px] px-3 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 active:scale-[0.98] text-slate-950 text-xs sm:text-sm font-extrabold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap shadow-[0_6px_18px_-6px_rgba(16,185,129,0.7)]"
          >
            <PlusCircle className="w-4 h-4 shrink-0" />
            <span>Recharge</span>
          </button>

          <button
            type="button"
            onClick={onOpenRules}
            className="min-h-[46px] px-3 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap backdrop-blur-xs"
          >
            <BookOpen className="w-4 h-4 shrink-0 text-emerald-300" />
            <span>Rules</span>
          </button>

          <button
            type="button"
            onClick={onReload}
            className="min-h-[46px] px-3 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap backdrop-blur-xs"
          >
            <RefreshCw className="w-4 h-4 shrink-0 text-slate-200" />
            <span>Reload</span>
          </button>
        </div>
      </div>
    </section>
  );
}
