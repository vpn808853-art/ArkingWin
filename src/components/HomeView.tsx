import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Car,
  CircleDot,
  Coins,
  Crosshair,
  Crown,
  CupSoda,
  Dices,
  Fish,
  Flag,
  Flame,
  Gamepad2,
  Gem,
  Gift,
  Hash,
  Layers,
  Palette,
  Plane,
  RefreshCw,
  Rocket,
  Scissors,
  Shield,
  Spade,
  Sparkles,
  Swords,
  Target,
  Ticket,
  TrendingUp,
  Trophy,
  Wallet,
} from 'lucide-react';
import { GAME_MODES, PeriodClockState } from '../services/gameEngine';
import { recordUserGameOpened } from '../services/adminUserService';
import {
  ARCADE_CATEGORIES,
  ARCADE_GAMES,
  ArcadeGameCategory,
  ArcadeGameSlug,
} from '../services/instantGameCatalog';
import { BetOrder, GameMode, ToastKind } from '../types/game';
import { CoinTossGame } from './CoinTossGame';
import { LuckyDiceGame } from './LuckyDiceGame';
import { ArcadeGameRouter } from './games/ArcadeGameRouter';

type InstantGameKey = 'coin' | 'dice' | ArcadeGameSlug | null;

function ArcadeIcon({ slug }: { slug: ArcadeGameSlug }) {
  const cls = 'w-5 h-5';
  switch (slug) {
    case 'live_aviator':
      return <Plane className={cls} />;
    case 'chicken_road':
      return <Car className={cls} />;
    case 'aviator':
      return <Rocket className={cls} />;
    case 'mines':
      return <Gem className={cls} />;
    case 'wheel':
      return <RefreshCw className={cls} />;
    case 'dragon':
      return <Flame className={cls} />;
    case 'andar':
      return <Spade className={cls} />;
    case 'hilo':
      return <TrendingUp className={cls} />;
    case 'roulette':
      return <CircleDot className={cls} />;
    case 'rps':
      return <Scissors className={cls} />;
    case 'cups':
      return <CupSoda className={cls} />;
    case 'slots':
      return <Sparkles className={cls} />;
    case 'plinko':
      return <CircleDot className={cls} />;
    case 'tower':
      return <Layers className={cls} />;
    case 'keno':
      return <Hash className={cls} />;
    case 'hilo_dice':
      return <Dices className={cls} />;
    case 'triple_dice':
      return <Dices className={cls} />;
    case 'scratch':
      return <Ticket className={cls} />;
    case 'teen_patti':
      return <Crown className={cls} />;
    case 'baccarat':
      return <Spade className={cls} />;
    case 'lucky7_card':
      return <Sparkles className={cls} />;
    case 'color_card':
      return <Palette className={cls} />;
    case 'war':
      return <Swords className={cls} />;
    case 'blackjack':
      return <Shield className={cls} />;
    case 'limbo':
      return <TrendingUp className={cls} />;
    case 'goal':
      return <Target className={cls} />;
    case 'dart':
      return <Crosshair className={cls} />;
    case 'balloon':
      return <Flame className={cls} />;
    case 'treasure':
      return <Gift className={cls} />;
    case 'jhandi':
      return <Crown className={cls} />;
    case 'matka_pick':
      return <Hash className={cls} />;
    case 'color_blast':
      return <Palette className={cls} />;
    case 'horse_race':
      return <Flag className={cls} />;
    case 'fish_catch':
      return <Fish className={cls} />;
  }
}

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
  const [category, setCategory] = useState<ArcadeGameCategory>('all');

  const openInstantGame = (key: 'coin' | 'dice' | ArcadeGameSlug) => {
    setActiveInstantGame(key);
    void recordUserGameOpened(
      uid,
      memberId,
      key === 'coin' ? 'coin_toss' : key === 'dice' ? 'lucky_dice' : key
    );
  };

  const filteredGames = useMemo(() => {
    const gridPool = ARCADE_GAMES.filter(
      (g) => g.slug !== 'live_aviator' && g.slug !== 'chicken_road'
    );
    if (category === 'all') return gridPool;
    return gridPool.filter((g) => g.category === category);
  }, [category]);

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

      {/* Prediction Arena — Featured Live & 3D Game Launchers */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-extrabold text-slate-900">Prediction Arena</h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            #{clock.displayPeriod} · {clock.formattedTime}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {/* Featured Live Aviator Plane Crash Launcher */}
          <button
            type="button"
            onClick={() => openInstantGame('live_aviator')}
            className="relative overflow-hidden text-left bg-gradient-to-br from-[#2B0811] via-[#590F22] to-[#1A0D1F] text-white rounded-3xl p-4 sm:p-5 border-b-[4px] border-[#160408] shadow-[0_14px_30px_-10px_rgba(89,15,34,0.58)] ring-1 ring-rose-300/25 transition-all flex items-center justify-between gap-4 group active:translate-y-[2px] active:border-b-[2px] cursor-pointer"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-10 w-36 h-36 rounded-full bg-rose-500/25 blur-2xl"
            />
            <div className="relative flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-300 via-red-500 to-rose-700 text-white flex items-center justify-center shrink-0 border-b-[3px] border-red-950 shadow-[0_6px_16px_-4px_rgba(244,63,94,0.65)]">
                <Plane className="w-6 h-6 -rotate-12" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-base font-extrabold text-white truncate">
                    Live Aviator · Plane
                  </p>
                  <span className="px-2 py-0.5 rounded-lg bg-amber-400/25 text-amber-200 ring-1 ring-amber-300/45 text-[10px] font-extrabold shrink-0">
                    LIVE · ∞
                  </span>
                </div>
                <p className="text-xs text-rose-200/90 mt-0.5 truncate">
                  Dual Bet JetX · 1000×–2000×+ live sound
                </p>
              </div>
            </div>
            <div className="relative w-10 h-10 rounded-2xl bg-white/15 group-hover:bg-rose-400 group-hover:text-slate-950 text-white flex items-center justify-center transition-colors shrink-0">
              <ArrowRight className="w-4 h-4" />
            </div>
          </button>

          {/* Featured Chicken Road Highway Launcher */}
          <button
            type="button"
            onClick={() => openInstantGame('chicken_road')}
            className="relative overflow-hidden text-left bg-gradient-to-br from-[#162B1A] via-[#1F3A22] to-[#1F2937] text-white rounded-3xl p-4 sm:p-5 border-b-[4px] border-[#0C190F] shadow-[0_14px_30px_-10px_rgba(22,43,26,0.58)] ring-1 ring-amber-300/25 transition-all flex items-center justify-between gap-4 group active:translate-y-[2px] active:border-b-[2px] cursor-pointer"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-10 w-36 h-36 rounded-full bg-amber-400/20 blur-2xl"
            />
            <div className="relative flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-300 via-yellow-400 to-orange-500 text-slate-950 flex items-center justify-center shrink-0 border-b-[3px] border-amber-800 shadow-[0_6px_16px_-4px_rgba(250,204,21,0.55)]">
                <Car className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-base font-extrabold text-white truncate">
                    Chicken Road · Highway
                  </p>
                  <span className="px-2 py-0.5 rounded-lg bg-amber-400/25 text-amber-200 ring-1 ring-amber-300/45 text-[10px] font-extrabold shrink-0">
                    NEW · 9×
                  </span>
                </div>
                <p className="text-xs text-emerald-100/90 mt-0.5 truncate">
                  Gaadi &amp; murga sound · Road paar karo aur jeeto
                </p>
              </div>
            </div>
            <div className="relative w-10 h-10 rounded-2xl bg-white/15 group-hover:bg-amber-400 group-hover:text-slate-950 text-white flex items-center justify-center transition-colors shrink-0">
              <ArrowRight className="w-4 h-4" />
            </div>
          </button>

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

      {/* Instant Arcade Games Catalog (32 + Live Aviator = 33 arcade, 36 total) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Gamepad2 className="w-4 h-4 text-emerald-600" />
            <span>Instant Games ({filteredGames.length})</span>
          </h2>
          <span className="text-xs font-medium text-slate-500">Full Screen · Sound On</span>
        </div>

        {/* Category Filter Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {ARCADE_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all shrink-0 cursor-pointer border-b-[2px] ${
                  active
                    ? 'bg-[#0F2537] text-white border-emerald-500 shadow-xs'
                    : 'bg-white text-slate-600 hover:text-slate-900 border-slate-200 ring-1 ring-slate-200/80'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {filteredGames.map((game) => (
            <button
              key={game.slug}
              type="button"
              onClick={() => openInstantGame(game.slug)}
              className={`relative overflow-hidden text-left ${game.cardBgClass} text-white rounded-3xl p-3.5 border-b-[4px] ${game.borderClass} shadow-[0_10px_22px_-10px_rgba(10,16,30,0.48)] ring-1 ring-white/12 transition-all flex flex-col justify-between gap-3 min-h-[126px] active:translate-y-[2px] active:border-b-[2px] cursor-pointer group`}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`w-10 h-10 rounded-2xl ${game.iconBgClass} flex items-center justify-center shrink-0 border-b-[3px] shadow-md group-hover:scale-105 transition-transform`}
                >
                  <ArcadeIcon slug={game.slug} />
                </div>
                <span className="text-[11px] font-black font-mono tabular-nums text-amber-200">
                  {game.maxMultLabel}
                </span>
              </div>

              <div className="min-w-0">
                <p className="text-sm font-extrabold text-white truncate leading-tight">
                  {game.shortTitle}
                </p>
                <p className="text-[11px] text-slate-200/80 mt-0.5 truncate">
                  {game.tagline}
                </p>
              </div>
            </button>
          ))}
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

      {activeInstantGame &&
        activeInstantGame !== 'coin' &&
        activeInstantGame !== 'dice' && (
          <ArcadeGameRouter
            slug={activeInstantGame}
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
