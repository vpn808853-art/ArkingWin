import { useState } from 'react';
import { History, Wallet } from 'lucide-react';
import { BetOrder } from '../../types/game';
import {
  calculateArcadeFee,
  calculateCappedPayout,
  MAX_ARCADE_BET,
  MIN_ARCADE_BET,
} from '../../services/instantGameService';

const QUICK_AMOUNTS = [10, 50, 100, 500];

interface StakePanelProps {
  amountInput: string;
  onAmountChange: (value: string) => void;
  balance: number;
  serviceFeePercent: number;
  multiplier: number;
  disabled: boolean;
  onRecharge: () => void;
  ctaLabel: string;
  ctaClass: string;
  ctaIcon?: React.ReactNode;
  onAction: () => void;
  showAction?: boolean;
  winLabel?: string;
}

export function ArcadeStakePanel({
  amountInput,
  onAmountChange,
  balance,
  serviceFeePercent,
  multiplier,
  disabled,
  onRecharge,
  ctaLabel,
  ctaClass,
  ctaIcon,
  onAction,
  showAction = true,
  winLabel,
}: StakePanelProps) {
  const num = Number(amountInput);
  const parsedAmount = Number.isFinite(num) && num > 0 ? Math.floor(num * 100) / 100 : 0;
  const { totalAmount, fee, deliveryAmount } = calculateArcadeFee(
    parsedAmount,
    serviceFeePercent
  );
  const potentialWin = calculateCappedPayout(totalAmount, deliveryAmount, multiplier);
  const insufficientBalance = parsedAmount > 0 && parsedAmount > balance;
  const isInvalid = parsedAmount < MIN_ARCADE_BET || parsedAmount > MAX_ARCADE_BET;

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-4 gap-2">
        {QUICK_AMOUNTS.map((amt) => {
          const active = parsedAmount === amt;
          return (
            <button
              key={amt}
              type="button"
              disabled={disabled}
              onClick={() => onAmountChange(String(amt))}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold font-mono tabular-nums transition-all cursor-pointer ${
                active
                  ? 'bg-white text-slate-950 border-b-[3px] border-slate-300 shadow-xs -translate-y-[1px]'
                  : 'bg-white/10 hover:bg-white/16 text-white ring-1 ring-white/12 border-b-[3px] border-black/30'
              } active:translate-y-[1px] disabled:opacity-60`}
            >
              ₹{amt}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-extrabold text-amber-300">
            ₹
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={MIN_ARCADE_BET}
            max={MAX_ARCADE_BET}
            value={amountInput}
            disabled={disabled}
            onChange={(e) => onAmountChange(e.target.value)}
            placeholder="Amount"
            aria-label="Bet amount in rupees"
            className="w-full min-h-[44px] pl-7 pr-3 rounded-xl bg-black/35 border border-white/15 focus:border-amber-400 focus:outline-none text-sm font-extrabold font-mono tabular-nums text-white placeholder:text-slate-400"
          />
        </div>

        <div className="rounded-xl bg-amber-400/15 ring-1 ring-amber-300/35 px-3 py-1.5 text-right shrink-0 min-w-[116px]">
          <p className="text-[10px] font-semibold text-amber-100/90 leading-tight whitespace-nowrap">
            {winLabel || `Win (${multiplier.toFixed(1)}×)`}
          </p>
          <p className="text-sm font-extrabold font-mono tabular-nums text-amber-300 leading-tight mt-0.5">
            ₹{potentialWin.toFixed(2)}
          </p>
        </div>
      </div>

      {parsedAmount >= MIN_ARCADE_BET && serviceFeePercent > 0 && (
        <p className="text-[10px] text-slate-300/75 text-right">
          Min ₹{MIN_ARCADE_BET} · Fee ({serviceFeePercent}%): ₹{fee.toFixed(2)}
        </p>
      )}

      {showAction &&
        (insufficientBalance ? (
          <button
            type="button"
            onClick={onRecharge}
            className="w-full min-h-[50px] rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 text-slate-950 font-black text-sm border-b-[4px] border-amber-700 active:translate-y-[2px] active:border-b-[1px] transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <Wallet className="w-4 h-4" />
            <span>Balance Kam Hai — Recharge</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={disabled || isInvalid}
            onClick={onAction}
            className={`w-full min-h-[50px] rounded-2xl font-black text-sm border-b-[4px] active:translate-y-[2px] active:border-b-[1px] transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed flex items-center justify-center gap-2 ${ctaClass}`}
          >
            {ctaIcon}
            <span className="truncate">{ctaLabel}</span>
          </button>
        ))}
    </div>
  );
}

interface ArcadeHistoryBarProps {
  bets: BetOrder[];
  emptyText?: string;
  recentChips?: React.ReactNode;
  formatPick?: (selectionValue: string) => string;
}

export function ArcadeHistoryBar({
  bets,
  emptyText = 'No plays yet',
  recentChips,
  formatPick,
}: ArcadeHistoryBarProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="pt-2.5 border-t border-white/10">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
          <History className="w-3.5 h-3.5 text-amber-300" />
          <span>{bets.length > 0 ? 'Last Results' : emptyText}</span>
        </div>
        {bets.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="text-[11px] font-bold text-amber-300 hover:text-amber-200 underline underline-offset-4 cursor-pointer whitespace-nowrap"
          >
            {open ? 'Hide' : `History (${bets.length})`}
          </button>
        )}
      </div>

      {recentChips && <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">{recentChips}</div>}

      {open && bets.length > 0 && (
        <div className="mt-2 space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
          {bets.slice(0, 12).map((b) => {
            const won = b.status === 'won';
            const pending = b.status === 'pending';
            return (
              <div
                key={b.betId}
                className="rounded-xl bg-white/8 ring-1 ring-white/10 px-3 py-2 flex items-center justify-between text-[11px] gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-bold text-slate-100 truncate">
                    {formatPick ? formatPick(b.selectionValue) : b.selectionValue}
                  </span>
                  <span className="text-slate-300/80 font-mono shrink-0">
                    ₹{b.totalAmount.toFixed(0)}
                  </span>
                </div>
                <span
                  className={`font-mono tabular-nums font-extrabold shrink-0 ${
                    pending
                      ? 'text-amber-300'
                      : won
                        ? 'text-emerald-300'
                        : 'text-rose-300'
                  }`}
                >
                  {pending ? 'LIVE' : won ? `+₹${b.payout.toFixed(2)}` : 'Lost'}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
