import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Infinity as InfinityIcon,
  Pause,
  Plane,
  Play,
  Rocket,
  Save,
  Zap,
} from 'lucide-react';
import {
  adminUpdateAviatorControl,
  AVIATOR_BETTING_MS,
  AVIATOR_DEFAULT_PACE,
  AVIATOR_MAX_MULTIPLIER,
  computeLiveAviatorRound,
  elapsedSecForMultiplier,
  formatFlightDuration,
  LiveAviatorControl,
  loadAviatorCrashHistory,
  loadLocalAviatorControl,
  subscribeAviatorControl,
} from '../services/liveAviatorService';
import { ToastKind } from '../types/game';

interface AdminAviatorTabProps {
  adminUid: string | null;
  isFirebaseAdmin: boolean;
  onToast: (kind: ToastKind, title: string, description?: string) => void;
}

const PRESET_CRASHES = [1, 1.5, 2, 5, 10, 50, 100, 500, 1000, 2000, 10000, 50000];
const PACE_OPTIONS = [
  { label: 'Slow (Long)', value: 0.06, note: '1000× ≈ 1m 55s' },
  { label: 'Normal', value: AVIATOR_DEFAULT_PACE, note: '1000× ≈ 1m 0s' },
  { label: 'Fast', value: 0.2, note: '1000× ≈ 35s' },
];

export function AdminAviatorTab({
  adminUid,
  isFirebaseAdmin,
  onToast,
}: AdminAviatorTabProps) {
  const [control, setControl] = useState<LiveAviatorControl>(() => loadLocalAviatorControl());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [targetInput, setTargetInput] = useState('1000');
  const [minBetInput, setMinBetInput] = useState(String(control.minBet));
  const [maxBetInput, setMaxBetInput] = useState(String(control.maxBet));
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    return subscribeAviatorControl((c) => {
      setControl(c);
      setMinBetInput(String(c.minBet));
      setMaxBetInput(String(c.maxBet));
    });
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 120);
    return () => window.clearInterval(id);
  }, []);

  const round = useMemo(() => computeLiveAviatorRound(nowMs, control), [nowMs, control]);

  const parsedTarget = Math.min(
    AVIATOR_MAX_MULTIPLIER,
    Math.max(1.0, Number(targetInput) || 10)
  );
  const estFlightSec = elapsedSecForMultiplier(
    parsedTarget,
    control.flightPace || AVIATOR_DEFAULT_PACE
  );

  const launchTargetFlight = async (mult: number, forceFresh = false) => {
    const safeMult = Math.min(
      AVIATOR_MAX_MULTIPLIER,
      Math.max(1.0, Math.round(mult * 100) / 100)
    );
    const pace = control.flightPace || AVIATOR_DEFAULT_PACE;
    const now = Date.now();
    const curRound = computeLiveAviatorRound(now, control);
    setBusy('target');
    try {
      // If flying right now and admin picks a target ALREADY passed -> crash immediately!
      if (!forceFresh && curRound.phase === 'flying' && safeMult <= curRound.multiplier) {
        await adminUpdateAviatorControl(
          curRound.isCustomRound
            ? {
                customCrashAtMs: now,
                customCrashMult: curRound.multiplier,
              }
            : {
                crashNowRoundId: curRound.roundId,
              },
          adminUid,
          isFirebaseAdmin
        );
        onToast(
          'warning',
          `Crashed @ ${curRound.multiplier.toLocaleString('en-IN', { maximumFractionDigits: 2 })}×!`,
          `Target ${safeMult}× se upar tha, turant crash kar diya.`
        );
        return;
      }

      // Compute seamless startMs so active flight/countdown doesn't jump or shift roundId
      let startMs = now;
      let modeNote = `New round in 6s`;
      if (!forceFresh && curRound.isCustomRound && (curRound.phase === 'flying' || curRound.phase === 'betting') && control.customStartMs) {
        startMs = control.customStartMs;
        if (curRound.phase === 'flying') {
          const curFlightSec = elapsedSecForMultiplier(Math.max(1.0, curRound.multiplier), pace);
          const remSec = Math.max(0, elapsedSecForMultiplier(safeMult, pace) - curFlightSec);
          modeNote = `Active flight updated to ${safeMult}× (~${formatFlightDuration(remSec)} left)`;
        } else {
          modeNote = `Current betting round locked to ${safeMult}×`;
        }
      } else if (!forceFresh && curRound.phase === 'flying') {
        const curFlightSec = elapsedSecForMultiplier(Math.max(1.0, curRound.multiplier), pace);
        startMs = Math.round(now - AVIATOR_BETTING_MS - curFlightSec * 1000);
        const remSec = Math.max(0, elapsedSecForMultiplier(safeMult, pace) - curFlightSec);
        modeNote = `Live flight will crash at ${safeMult}× (~${formatFlightDuration(remSec)} left)`;
      } else if (!forceFresh && curRound.phase === 'betting') {
        const elapsedBetMs = Math.max(0, AVIATOR_BETTING_MS - curRound.bettingSecondsLeft * 1000);
        startMs = Math.round(now - elapsedBetMs);
        modeNote = `Current betting round locked to ${safeMult}×`;
      } else {
        const est = elapsedSecForMultiplier(safeMult, pace);
        modeNote = `Takeoff in 6s · Fly time ~${formatFlightDuration(est)}`;
      }

      await adminUpdateAviatorControl(
        {
          customMode: 'target',
          customTarget: safeMult,
          customStartMs: startMs,
          customCrashAtMs: null,
          customCrashMult: null,
          nextCrashMultiplier: safeMult,
          nextCrashRoundId: null,
          crashNowRoundId: null,
          paused: false,
        },
        adminUid,
        isFirebaseAdmin
      );
      onToast('success', `Active Target: ${safeMult.toLocaleString('en-IN')}×`, modeNote);
    } catch (err) {
      onToast('error', 'Failed to set target', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const launchUnlimitedFlight = async () => {
    const pace = control.flightPace || AVIATOR_DEFAULT_PACE;
    const now = Date.now();
    const curRound = computeLiveAviatorRound(now, control);
    let startMs = now;
    let desc = 'Plane tab tak udega jab tak aap CRASH NOW na dabao!';
    if (curRound.isCustomRound && (curRound.phase === 'flying' || curRound.phase === 'betting') && control.customStartMs) {
      startMs = control.customStartMs;
      desc = 'Active flight Unlimited mode mein switch ho gayi!';
    } else if (curRound.phase === 'flying') {
      const curFlightSec = elapsedSecForMultiplier(Math.max(1.0, curRound.multiplier), pace);
      startMs = Math.round(now - AVIATOR_BETTING_MS - curFlightSec * 1000);
      desc = 'Current live flight Unlimited mode mein switch ho gayi!';
    } else if (curRound.phase === 'betting') {
      const elapsedBetMs = Math.max(0, AVIATOR_BETTING_MS - curRound.bettingSecondsLeft * 1000);
      startMs = Math.round(now - elapsedBetMs);
      desc = 'Takeoff ke baad plane tab tak udega jab tak aap CRASH NOW na dabao!';
    }
    setBusy('unlimited');
    try {
      await adminUpdateAviatorControl(
        {
          customMode: 'unlimited',
          customTarget: AVIATOR_MAX_MULTIPLIER,
          customStartMs: startMs,
          customCrashAtMs: null,
          customCrashMult: null,
          nextCrashMultiplier: null,
          nextCrashRoundId: null,
          crashNowRoundId: null,
          paused: false,
        },
        adminUid,
        isFirebaseAdmin
      );
      onToast('success', 'UNLIMITED FLIGHT ACTIVE (∞)!', desc);
    } catch (err) {
      onToast('error', 'Failed to start unlimited', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const handleCrashNow = async () => {
    const now = Date.now();
    const curRound = computeLiveAviatorRound(now, control);
    setBusy('crash_now');
    try {
      await adminUpdateAviatorControl(
        curRound.isCustomRound
          ? {
              customCrashAtMs: now,
              customCrashMult: curRound.multiplier,
            }
          : { crashNowRoundId: curRound.roundId },
        adminUid,
        isFirebaseAdmin
      );
      onToast(
        'warning',
        `CRASHED @ ${curRound.multiplier.toLocaleString('en-IN', { maximumFractionDigits: 2 })}×!`,
        'Live plane turant crash kar diya gaya.'
      );
    } catch (err) {
      onToast('error', 'Crash Now failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const handleResetAuto = async () => {
    setBusy('auto');
    try {
      await adminUpdateAviatorControl(
        {
          customMode: 'auto',
          customTarget: null,
          customStartMs: null,
          customCrashAtMs: null,
          customCrashMult: null,
          nextCrashMultiplier: null,
          nextCrashRoundId: null,
          crashNowRoundId: null,
          paused: false,
        },
        adminUid,
        isFirebaseAdmin
      );
      onToast('success', 'Auto Live Mode Restored');
    } catch (err) {
      onToast('error', 'Failed to reset', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const handleSetPace = async (pace: number) => {
    setBusy('pace');
    try {
      await adminUpdateAviatorControl({ flightPace: pace }, adminUid, isFirebaseAdmin);
      onToast('success', 'Flight Speed Updated');
    } catch (err) {
      onToast('error', 'Failed to update speed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const handleTogglePause = async () => {
    setBusy('pause');
    try {
      await adminUpdateAviatorControl(
        { paused: !control.paused },
        adminUid,
        isFirebaseAdmin
      );
      onToast('info', control.paused ? 'Live Aviator Resumed' : 'Live Aviator Paused');
    } catch (err) {
      onToast('error', 'Update failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const handleSaveLimits = async () => {
    setBusy('limits');
    try {
      await adminUpdateAviatorControl(
        {
          minBet: Number(minBetInput) || 10,
          maxBet: Number(maxBetInput) || 50000,
        },
        adminUid,
        isFirebaseAdmin
      );
      onToast('success', 'Bet Limits Updated');
    } catch (err) {
      onToast('error', 'Failed to save limits', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Live Monitor Card */}
      <section className="rounded-3xl bg-gradient-to-br from-[#23060E] via-[#3A0C18] to-[#0F172A] border-b-[4px] border-rose-600 text-white p-4 shadow-[0_12px_26px_-10px_rgba(20,6,14,0.58)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-md">
              <Plane className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                Live JetX / Aviator Control
              </p>
              <p className="text-sm font-extrabold font-mono">
                Round #{round.roundId % 100000} · {formatFlightDuration(round.elapsedFlightSec)}
              </p>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded-xl text-[10px] font-black uppercase ${
              round.phase === 'flying'
                ? 'bg-emerald-500 text-slate-950'
                : round.phase === 'betting'
                  ? 'bg-amber-400 text-slate-950'
                  : round.phase === 'paused'
                    ? 'bg-slate-600 text-white'
                    : 'bg-rose-600 text-white'
            }`}
          >
            {round.phase}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-white/10 p-2.5">
            <p className="text-[10px] text-slate-300 font-bold">Live Mult</p>
            <p className="text-base font-black font-mono text-white truncate">
              {round.multiplier.toLocaleString('en-IN', { maximumFractionDigits: 2 })}×
            </p>
          </div>
          <div className="rounded-2xl bg-rose-500/20 ring-1 ring-rose-400/35 p-2.5">
            <p className="text-[10px] text-rose-200 font-bold">Target</p>
            <p className="text-base font-black font-mono text-rose-300 truncate">
              {round.isUnlimitedFlight
                ? '∞ LIVE'
                : `${round.crashPoint.toLocaleString('en-IN', { maximumFractionDigits: 2 })}×`}
            </p>
          </div>
          <div className="rounded-2xl bg-amber-400/15 ring-1 ring-amber-300/30 p-2.5">
            <p className="text-[10px] text-amber-200 font-bold">Mode</p>
            <p className="text-xs font-black text-amber-300 mt-1 uppercase">
              {round.isCustomRound
                ? round.isUnlimitedFlight
                  ? 'UNLIMITED'
                  : 'CUSTOM ×'
                : 'AUTO RNG'}
            </p>
          </div>
        </div>

        {/* Emergency Instant Controls */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy === 'crash_now' || round.phase !== 'flying'}
            onClick={() => void handleCrashNow()}
            className="min-h-[44px] rounded-2xl bg-gradient-to-b from-rose-500 to-red-700 border-b-[4px] border-red-950 text-xs font-black text-white flex items-center justify-center gap-1.5 active:translate-y-[2px] cursor-pointer disabled:opacity-45"
          >
            <Zap className="w-4 h-4" />
            <span>CRASH NOW</span>
          </button>

          <button
            type="button"
            disabled={busy === 'pause'}
            onClick={() => void handleTogglePause()}
            className="min-h-[44px] rounded-2xl bg-white/15 hover:bg-white/25 border-b-[4px] border-black/40 text-xs font-black text-white flex items-center justify-center gap-1.5 active:translate-y-[2px] cursor-pointer disabled:opacity-50"
          >
            {control.paused ? (
              <Play className="w-4 h-4 text-emerald-300" />
            ) : (
              <Pause className="w-4 h-4 text-amber-300" />
            )}
            <span>{control.paused ? 'Resume Live' : 'Pause Live'}</span>
          </button>
        </div>

        {/* Unlimited Non-Stop Flight Launcher */}
        <button
          type="button"
          disabled={busy === 'unlimited'}
          onClick={() => void launchUnlimitedFlight()}
          className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-400 text-slate-950 font-black text-xs border-b-[4px] border-amber-700 active:translate-y-[2px] cursor-pointer flex items-center justify-center gap-2 shadow-md"
        >
          <InfinityIcon className="w-4 h-4" />
          <span>START UNLIMITED FLIGHT (Jab tak Crash na dabao)</span>
        </button>
      </section>

      {/* High / Unlimited Target Multiplier Controls */}
      <section className="rounded-3xl bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            <span>Custom Multiplier (1× – 1,00,000×)</span>
          </h4>
          {control.customMode !== 'auto' && (
            <button
              type="button"
              onClick={() => void handleResetAuto()}
              className="text-[11px] font-bold text-rose-600 underline cursor-pointer"
            >
              Back to Auto
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {PRESET_CRASHES.map((m) => {
            const isSelected =
              round.isCustomRound &&
              !round.isUnlimitedFlight &&
              Math.abs((control.customTarget || 0) - m) < 0.01;
            return (
              <button
                key={m}
                type="button"
                disabled={busy === 'target'}
                onClick={() => {
                  setTargetInput(String(m));
                  void launchTargetFlight(m, false);
                }}
                className={`min-h-[38px] rounded-xl text-[11px] font-black font-mono border-b-[3px] active:translate-y-[1px] cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-emerald-500 text-white border-emerald-800 ring-2 ring-emerald-300 scale-[1.03]'
                    : m >= 1000
                      ? 'bg-amber-400 hover:bg-amber-500 text-slate-950 border-amber-700'
                      : 'bg-slate-900 hover:bg-rose-600 text-white border-slate-950'
                }`}
              >
                {m >= 1000 ? `${m / 1000}K×` : `${m}×`}
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <input
              type="number"
              step="any"
              min="1"
              max={AVIATOR_MAX_MULTIPLIER}
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              placeholder="e.g. 1, 2, 1000, 50000"
              className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-sm font-bold"
            />
            <button
              type="button"
              disabled={busy === 'target'}
              onClick={() => void launchTargetFlight(parsedTarget, false)}
              className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold border-b-[3px] border-emerald-800 cursor-pointer shrink-0 flex items-center gap-1.5"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>Set Live</span>
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500 font-semibold">
              {parsedTarget.toLocaleString('en-IN')}× time:{' '}
              <span className="font-mono text-slate-900 font-black">
                ~{formatFlightDuration(estFlightSec)}
              </span>
            </p>
            <button
              type="button"
              disabled={busy === 'target'}
              onClick={() => void launchTargetFlight(parsedTarget, true)}
              className="text-[11px] font-extrabold text-indigo-700 hover:text-indigo-900 underline cursor-pointer shrink-0"
            >
              Start Fresh 6s Round
            </button>
          </div>
        </div>
      </section>

      {/* Flight Speed / Duration Control */}
      <section className="rounded-3xl bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 p-4 space-y-2.5">
        <h4 className="text-sm font-extrabold text-slate-900">Flight Speed (Duration Control)</h4>
        <div className="grid grid-cols-3 gap-2">
          {PACE_OPTIONS.map((opt) => {
            const active = Math.abs((control.flightPace || AVIATOR_DEFAULT_PACE) - opt.value) < 0.02;
            return (
              <button
                key={opt.label}
                type="button"
                disabled={busy === 'pace'}
                onClick={() => void handleSetPace(opt.value)}
                className={`p-2 rounded-xl border text-center cursor-pointer transition-all ${
                  active
                    ? 'bg-slate-900 text-white border-emerald-500 border-b-[3px]'
                    : 'bg-white text-slate-700 border-slate-200 border-b-[3px] border-b-slate-300'
                }`}
              >
                <p className="text-xs font-extrabold">{opt.label}</p>
                <p className="text-[9px] opacity-80 font-mono mt-0.5">{opt.note}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bet Limits */}
      <section className="rounded-3xl bg-gradient-to-b from-white to-slate-50 border border-slate-200 border-b-[4px] border-b-slate-300 p-4 space-y-2.5">
        <h4 className="text-sm font-extrabold text-slate-900">Aviator Bet Limits</h4>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-bold text-slate-500">Min Bet (₹)</label>
            <input
              type="number"
              min="10"
              max="10000"
              value={minBetInput}
              onChange={(e) => setMinBetInput(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs font-bold mt-0.5"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-500">Max Bet (₹)</label>
            <input
              type="number"
              min="100"
              max="100000"
              value={maxBetInput}
              onChange={(e) => setMaxBetInput(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs font-bold mt-0.5"
            />
          </div>
        </div>
        <button
          type="button"
          disabled={busy === 'limits'}
          onClick={() => void handleSaveLimits()}
          className="w-full min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Save Aviator Limits</span>
        </button>
      </section>

      {/* Recent Crashes */}
      <section className="rounded-3xl bg-white border border-slate-200 p-4 space-y-2">
        <h4 className="text-xs font-extrabold text-slate-700">Recent Live Crash History</h4>
        <div className="flex flex-wrap gap-1.5">
          {(() => {
            const seen = new Set<number>();
            const list = [...loadAviatorCrashHistory(), ...round.recentCrashes].filter((r) => {
              if (seen.has(r.roundId)) return false;
              seen.add(r.roundId);
              return true;
            });
            return list.slice(0, 12).map((r) => (
              <span
                key={r.roundId}
                className={`px-2 py-1 rounded-lg text-[11px] font-mono font-black ${
                  r.crash >= 10
                    ? 'bg-amber-100 text-amber-900'
                    : r.crash >= 2
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                }`}
              >
                {r.crash.toLocaleString('en-IN', { maximumFractionDigits: 2 })}×
              </span>
            ));
          })()}
        </div>
      </section>
    </div>
  );
}
