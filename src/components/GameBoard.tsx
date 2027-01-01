import { Clock, Lock, Trophy } from 'lucide-react';
import { BetSelectionType, ColorChoice } from '../types/game';
import { PeriodClockState } from '../services/gameEngine';

interface GameBoardProps {
  clock: PeriodClockState;
  onSelectBet: (type: BetSelectionType, value: string) => void;
}

const NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function getNumberButtonClasses(num: number): string {
  if (num === 0) {
    return 'bg-[linear-gradient(135deg,#e11d48_50%,#7c3aed_50%)] text-white shadow-[0_6px_14px_-6px_rgba(225,29,72,0.55)]';
  }
  if (num === 5) {
    return 'bg-[linear-gradient(135deg,#059669_50%,#7c3aed_50%)] text-white shadow-[0_6px_14px_-6px_rgba(5,150,105,0.55)]';
  }
  if (num % 2 === 1) {
    return 'bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white shadow-[0_6px_14px_-6px_rgba(5,150,105,0.55)]';
  }
  return 'bg-gradient-to-b from-rose-500 to-rose-600 hover:from-rose-400 hover:to-rose-500 text-white shadow-[0_6px_14px_-6px_rgba(225,29,72,0.55)]';
}

export function GameBoard({
  clock,
  onSelectBet,
}: GameBoardProps) {
  const digits = clock.formattedTime.split('');
  const isLocked = clock.isLocked;

  const colorButtons: {
    id: ColorChoice;
    label: string;
    ratio: string;
    classes: string;
  }[] = [
    {
      id: 'green',
      label: 'Join Green',
      ratio: '2x · 1.5x on 5',
      classes:
        'bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white shadow-[0_8px_18px_-8px_rgba(5,150,105,0.7)]',
    },
    {
      id: 'violet',
      label: 'Join Violet',
      ratio: '4.5x on 0 / 5',
      classes:
        'bg-gradient-to-b from-violet-500 to-violet-600 hover:from-violet-400 hover:to-violet-500 text-white shadow-[0_8px_18px_-8px_rgba(124,58,237,0.7)]',
    },
    {
      id: 'red',
      label: 'Join Red',
      ratio: '2x · 1.5x on 0',
      classes:
        'bg-gradient-to-b from-rose-500 to-rose-600 hover:from-rose-400 hover:to-rose-500 text-white shadow-[0_8px_18px_-8px_rgba(225,29,72,0.7)]',
    },
  ];

  return (
    <section className="bg-white rounded-3xl overflow-hidden shadow-[0_6px_22px_-10px_rgba(15,23,42,0.12)] ring-1 ring-slate-200/80">
      {/* Active Mode Header */}
      <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="text-sm font-extrabold text-slate-900">Parity</span>
        </div>
        <span className="text-xs font-semibold text-slate-500">1 Min Fast</span>
      </div>

      {/* Period ID & Live Countdown */}
      <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">Active Period</p>
          <p className="mt-1 text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-slate-900 tracking-tight truncate">
            {clock.displayPeriod}
          </p>
        </div>

        <div className="text-right shrink-0">
          <div className="flex items-center justify-end gap-1.5 text-xs font-medium text-slate-500">
            {isLocked ? (
              <Lock className="w-3.5 h-3.5 text-amber-600" />
            ) : (
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
            )}
            <span className={isLocked ? 'text-amber-700 font-semibold' : ''}>
              {isLocked ? 'Locked' : 'Count Down'}
            </span>
          </div>

          <div className="mt-1.5 flex items-center justify-end gap-1 font-mono tabular-nums">
            {digits.map((char, idx) =>
              char === ':' ? (
                <span key={idx} className="text-lg font-bold text-slate-400 px-0.5">
                  :
                </span>
              ) : (
                <span
                  key={idx}
                  className={`inline-flex items-center justify-center w-7 h-9 rounded-lg text-lg font-extrabold shadow-xs ${
                    isLocked
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-[#0F2537] text-white'
                  }`}
                >
                  {char}
                </span>
              )
            )}
          </div>
        </div>
      </div>

      {/* Prediction Controls */}
      <div className="p-5 space-y-5">
        {isLocked && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900 font-semibold">
            <span className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Round locked for final 10s while result settles.</span>
            </span>
            <span className="font-mono tabular-nums font-extrabold">
              {clock.remainingSeconds}s
            </span>
          </div>
        )}

        {/* Color Join Buttons */}
        <div className="grid grid-cols-3 gap-2.5">
          {colorButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              disabled={isLocked}
              onClick={() => onSelectBet('color', btn.id)}
              className={`min-h-[58px] px-2 py-2.5 rounded-2xl font-semibold transition-all active:scale-[0.97] disabled:opacity-45 disabled:cursor-not-allowed flex flex-col items-center justify-center text-center ${btn.classes}`}
            >
              <span className="text-sm font-extrabold whitespace-nowrap">{btn.label}</span>
              <span className="text-[11px] opacity-90 font-medium mt-0.5 whitespace-nowrap">
                {btn.ratio}
              </span>
            </button>
          ))}
        </div>

        {/* 0-9 Number Grid */}
        <div>
          <div className="flex items-center justify-between text-xs text-slate-500 mb-2.5">
            <span className="font-semibold text-slate-700">Exact Number</span>
            <span className="font-mono tabular-nums font-bold text-slate-600">
              9x Payout
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2.5">
            {NUMBERS.map((num) => (
              <button
                key={num}
                type="button"
                disabled={isLocked}
                onClick={() => onSelectBet('number', String(num))}
                aria-label={`Select number ${num}`}
                className={`min-h-[50px] rounded-2xl text-lg font-extrabold font-mono tabular-nums transition-all active:scale-[0.95] disabled:opacity-45 disabled:cursor-not-allowed flex items-center justify-center ${getNumberButtonClasses(num)}`}
              >
                {num}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
