import { useState } from 'react';
import {
  ArrowRight,
  Coins,
  Dices,
  ShieldCheck,
  Trophy,
  Wallet,
} from 'lucide-react';
import { GAME_MODES, PeriodClockState } from '../services/gameEngine';
import { recordUserGameOpened } from '../services/adminUserService';
import { BetOrder, GameMode, ToastKind } from '../types/game';
import { CoinTossGame } from './CoinTossGame';
import { LuckyDiceGame } from './LuckyDiceGame';

type InstantGameKey = 'coin' | 'dice' | null;

interface HomeViewProps {
  uid: string | null;
  memberId: string | null;
  balance: number;
  serviceFeePercent: number;
  bets: BetOrder[];
  clock: PeriodClockState;
  onPlayMode: (mode: GameMode) => void;
  onRecharge: () => void;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

export function HomeView({
  uid,
  memberId,
  balance,
  serviceFeePercent,
  bets,
  clock,
  onPlayMode,
  onRecharge,
  onToast,
}: HomeViewProps) {
  const [activeInstantGame, setActiveInstantGame] = useState<InstantGameKey>(null);

  const openInstantGame = (key: 'coin' | 'dice') => {
    setActiveInstantGame(key);
    void recordUserGameOpened(
      uid,
      memberId,
      key === 'coin' ? 'coin_toss' : 'lucky_dice'
    );
  };

  return (
    <div className="space-y-5">
      {/* Wallet Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0A1628] via-[#0F2537] to-[#0A3431] text-white p-4 sm:p-6 shadow-[0_14px_34px_-12px_rgba(10,22,40,0.42)] ring-1 ring-white/10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 right-6 h-52 w-52 rounded-full bg-emerald-400/18 blur-3xl"
        />
        <div className="relative z-10 bg-white/10 border border-white/15 backdrop-blur-xs rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-200 font-medium">
            <span>Wallet Balance</span>
            <Wallet className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-3xl font-extrabold font-mono tabular-nums tracking-tight">
            ₹{balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRecharge}
              className="min-h-[44px] px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-xs sm:text-sm font-extrabold text-slate-950 transition-all shadow-xs cursor-pointer"
            >
              Recharge
            </button>
            <button
              type="button"
              onClick={() => onPlayMode('parity')}
              className="min-h-[44px] px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              Play Win
            </button>
          </div>
        </div>
      </section>

      {/* Prediction Arena — Clean 3D Game Launchers */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-extrabold text-slate-900">Prediction Arena</h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            #{clock.displayPeriod} · {clock.formattedTime}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {/* Parity Launcher */}
          {GAME_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onPlayMode(mode.id)}
              className="text-left bg-white hover:bg-slate-50/80 rounded-3xl p-4 sm:p-5 border-b-[4px] border-slate-200 shadow-[0_8px_22px_-10px_rgba(15,23,42,0.14)] ring-1 ring-slate-200/80 transition-all flex items-center justify-between gap-4 group active:translate-y-[2px] active:border-b-[2px] cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-slate-950 flex items-center justify-center shrink-0 border-b-[3px] border-teal-800 shadow-[0_6px_14px_-4px_rgba(16,185,129,0.45)]">
                  <Trophy className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-base font-extrabold text-slate-900">{mode.label}</p>
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 text-[10px] font-extrabold">
                      UP TO 9×
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {mode.subtitle} · Green, Violet, Red &amp; 0–9
                  </p>
                </div>
              </div>
              <div className="w-10 h-10 rounded-2xl bg-[#0F2537] group-hover:bg-emerald-600 text-white flex items-center justify-center transition-colors shrink-0 shadow-xs">
                <ArrowRight className="w-4 h-4" />
              </div>
            </button>
          ))}

          {/* Head / Tail · Coin Toss Full-Screen Launcher */}
          <button
            type="button"
            onClick={() => openInstantGame('coin')}
            className="relative overflow-hidden text-left bg-gradient-to-br from-[#07111F] via-[#0D2133] to-[#082E2B] text-white rounded-3xl p-4 sm:p-5 border-b-[4px] border-[#040A12] shadow-[0_12px_26px_-10px_rgba(7,17,31,0.5)] ring-1 ring-white/12 transition-all flex items-center justify-between gap-4 group active:translate-y-[2px] active:border-b-[2px] cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shrink-0 border-b-[3px] border-amber-700 shadow-[0_6px_14px_-4px_rgba(245,158,11,0.55)]">
                <Coins className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-base font-extrabold text-white truncate">
                    Head / Tail · Coin Toss
                  </p>
                  <span className="px-2 py-0.5 rounded-lg bg-amber-400/20 text-amber-200 ring-1 ring-amber-300/40 text-[10px] font-extrabold shrink-0">
                    2.0×
                  </span>
                </div>
                <p className="text-xs text-emerald-300/90 mt-0.5 truncate">
                  Sikka Uchhalo · Full Screen Play
                </p>
              </div>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-white/12 group-hover:bg-amber-400 group-hover:text-slate-950 text-white flex items-center justify-center transition-colors shrink-0">
              <ArrowRight className="w-4 h-4" />
            </div>
          </button>

          {/* Lucky Dice · 7 Up Down Full-Screen Launcher */}
          <button
            type="button"
            onClick={() => openInstantGame('dice')}
            className="relative overflow-hidden text-left bg-gradient-to-br from-[#14102E] via-[#1E1B4B] to-[#312E81] text-white rounded-3xl p-4 sm:p-5 border-b-[4px] border-[#0C091F] shadow-[0_12px_26px_-10px_rgba(20,16,46,0.52)] ring-1 ring-white/12 transition-all flex items-center justify-between gap-4 group active:translate-y-[2px] active:border-b-[2px] cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-300 via-violet-500 to-fuchsia-600 text-white flex items-center justify-center shrink-0 border-b-[3px] border-violet-900 shadow-[0_6px_14px_-4px_rgba(139,92,246,0.6)]">
                <Dices className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-base font-extrabold text-white truncate">
                    Lucky Dice · 7 Up Down
                  </p>
                  <span className="px-2 py-0.5 rounded-lg bg-fuchsia-400/20 text-fuchsia-200 ring-1 ring-fuchsia-300/40 text-[10px] font-extrabold shrink-0">
                    4.5×
                  </span>
                </div>
                <p className="text-xs text-amber-300/90 mt-0.5 truncate">
                  Chhota 2× · Lucky 7 pe 4.5× · Full Screen
                </p>
              </div>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-white/12 group-hover:bg-fuchsia-400 group-hover:text-slate-950 text-white flex items-center justify-center transition-colors shrink-0">
              <ArrowRight className="w-4 h-4" />
            </div>
          </button>
        </div>
      </section>

      {/* Parity Payout Matrix */}
      <section className="bg-white rounded-3xl p-5 shadow-[0_6px_20px_-10px_rgba(15,23,42,0.12)] ring-1 ring-slate-200/80">
        <div className="flex items-center gap-2 mb-4">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <h2 className="text-sm font-extrabold text-slate-900">Parity Payout Multipliers</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          <div className="rounded-2xl bg-emerald-50/80 p-3.5 ring-1 ring-emerald-100">
            <p className="text-xs font-bold text-emerald-900">Green (1,3,7,9)</p>
            <p className="mt-1 text-xl font-extrabold font-mono tabular-nums text-emerald-700">2.0x</p>
            <p className="text-[11px] text-emerald-700/80 mt-0.5">1.5x when 5 hits</p>
          </div>
          <div className="rounded-2xl bg-rose-50/80 p-3.5 ring-1 ring-rose-100">
            <p className="text-xs font-bold text-rose-900">Red (2,4,6,8)</p>
            <p className="mt-1 text-xl font-extrabold font-mono tabular-nums text-rose-700">2.0x</p>
            <p className="text-[11px] text-rose-700/80 mt-0.5">1.5x when 0 hits</p>
          </div>
          <div className="rounded-2xl bg-violet-50/80 p-3.5 ring-1 ring-violet-100">
            <p className="text-xs font-bold text-violet-900">Violet (0 or 5)</p>
            <p className="mt-1 text-xl font-extrabold font-mono tabular-nums text-violet-700">4.5x</p>
            <p className="text-[11px] text-violet-700/80 mt-0.5">Dual-color bonus</p>
          </div>
          <div className="rounded-2xl bg-slate-100/80 p-3.5 ring-1 ring-slate-200/70">
            <p className="text-xs font-bold text-slate-900">Exact Digit (0–9)</p>
            <p className="mt-1 text-xl font-extrabold font-mono tabular-nums text-slate-900">9.0x</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Single digit match</p>
          </div>
        </div>
      </section>

      {/* Full-Screen Instant Games */}
      {activeInstantGame === 'coin' && (
        <CoinTossGame
          uid={uid}
          balance={balance}
          serviceFeePercent={serviceFeePercent}
          bets={bets}
          onClose={() => setActiveInstantGame(null)}
          onRecharge={onRecharge}
          onToast={onToast}
        />
      )}

      {activeInstantGame === 'dice' && (
        <LuckyDiceGame
          uid={uid}
          balance={balance}
          serviceFeePercent={serviceFeePercent}
          bets={bets}
          onClose={() => setActiveInstantGame(null)}
          onRecharge={onRecharge}
          onToast={onToast}
        />
      )}
    </div>
  );
}
