import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../config/firebase';

export type LiveAviatorMode = 'auto' | 'target' | 'unlimited';

export interface LiveAviatorControl {
  nextCrashMultiplier: number | null;
  nextCrashRoundId: number | null;
  crashNowRoundId: number | null;
  customMode: LiveAviatorMode;
  customTarget: number | null;
  customStartMs: number | null;
  customCrashAtMs: number | null;
  customCrashMult: number | null;
  /** Exponential growth rate per second: multiplier = exp(flightPace * elapsedSec). Default 0.115 (~60s to 1000x!) */
  flightPace: number;
  paused: boolean;
  minBet: number;
  maxBet: number;
  updatedBy?: string;
  updatedAt: string;
}

export type LiveAviatorPhase = 'paused' | 'betting' | 'flying' | 'crashed';

export interface LiveAviatorRoundState {
  roundId: number;
  phase: LiveAviatorPhase;
  bettingSecondsLeft: number;
  multiplier: number;
  crashPoint: number;
  isUnlimitedFlight: boolean;
  elapsedFlightSec: number;
  recentCrashes: { roundId: number; crash: number }[];
  isAdminOverride: boolean;
  isCustomRound: boolean;
  customMode: LiveAviatorMode;
}

export const AVIATOR_BETTING_MS = 6500;
export const AVIATOR_CRASHED_MS = 3200;
export const AVIATOR_CYCLE_MS = 24000;
export const AVIATOR_MAX_MULTIPLIER = 100000;
export const AVIATOR_DEFAULT_PACE = 0.115; // 2x ~6s, 10x ~20s, 100x ~40s, 1000x ~60s, 2000x ~66s!

const LOCAL_KEY = 'arkingwin_live_aviator_control_v2';
const HISTORY_KEY = 'arkingwin_live_aviator_history_v1';

export interface AviatorCrashEntry {
  roundId: number;
  crash: number;
}

export function loadAviatorCrashHistory(): AviatorCrashEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AviatorCrashEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && Number.isFinite(x.roundId) && Number.isFinite(x.crash) && x.crash >= 1)
      .slice(0, 18);
  } catch {
    return [];
  }
}

export function recordAviatorCrashHistory(entry: AviatorCrashEntry): AviatorCrashEntry[] {
  const existing = loadAviatorCrashHistory();
  if (existing.some((x) => x.roundId === entry.roundId)) return existing;
  const next = [entry, ...existing].slice(0, 18);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

const DEFAULT_CONTROL: LiveAviatorControl = {
  nextCrashMultiplier: null,
  nextCrashRoundId: null,
  crashNowRoundId: null,
  customMode: 'auto',
  customTarget: null,
  customStartMs: null,
  customCrashAtMs: null,
  customCrashMult: null,
  flightPace: AVIATOR_DEFAULT_PACE,
  paused: false,
  minBet: 10,
  maxBet: 50000,
  updatedAt: new Date(0).toISOString(),
};

export function loadLocalAviatorControl(): LiveAviatorControl {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (!raw) return DEFAULT_CONTROL;
    const parsed = JSON.parse(raw) as Partial<LiveAviatorControl>;
    return {
      ...DEFAULT_CONTROL,
      ...parsed,
    };
  } catch {
    return DEFAULT_CONTROL;
  }
}

export function saveLocalAviatorControl(next: LiveAviatorControl): void {
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('arkingwin-aviator-control', { detail: next }));
  } catch {
    // Ignore storage errors
  }
}

export function subscribeAviatorControl(
  onData: (control: LiveAviatorControl) => void
): () => void {
  onData(loadLocalAviatorControl());

  const onLocal = (e: Event) => {
    const custom = e as CustomEvent<LiveAviatorControl>;
    onData(custom.detail || loadLocalAviatorControl());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_KEY) {
      onData(loadLocalAviatorControl());
    }
  };
  window.addEventListener('arkingwin-aviator-control', onLocal);
  window.addEventListener('storage', onStorage);

  let unsubFs: (() => void) | null = null;
  if (isFirebaseConfigured && db) {
    unsubFs = onSnapshot(
      doc(db, 'liveAviator', 'control'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<LiveAviatorControl>;
          const merged: LiveAviatorControl = {
            ...DEFAULT_CONTROL,
            ...data,
          };
          saveLocalAviatorControl(merged);
          onData(merged);
        }
      },
      (err) => {
        console.warn('Live Aviator control sync warning:', err);
      }
    );
  }

  return () => {
    window.removeEventListener('arkingwin-aviator-control', onLocal);
    window.removeEventListener('storage', onStorage);
    if (unsubFs) unsubFs();
  };
}

export async function adminUpdateAviatorControl(
  patch: Partial<LiveAviatorControl>,
  adminUid: string | null,
  isFirebaseAdmin: boolean
): Promise<LiveAviatorControl> {
  const cur = loadLocalAviatorControl();
  const next: LiveAviatorControl = {
    ...cur,
    ...patch,
    updatedBy: adminUid || 'admin',
    updatedAt: new Date().toISOString(),
  };

  if (next.nextCrashMultiplier !== null) {
    next.nextCrashMultiplier = Math.min(
      AVIATOR_MAX_MULTIPLIER,
      Math.max(1.0, Math.round(next.nextCrashMultiplier * 100) / 100)
    );
  }
  if (next.customTarget !== null) {
    next.customTarget = Math.min(
      AVIATOR_MAX_MULTIPLIER,
      Math.max(1.0, Math.round(next.customTarget * 100) / 100)
    );
  }
  if (next.customCrashMult !== null) {
    next.customCrashMult = Math.min(
      1000000,
      Math.max(1.0, Math.round(next.customCrashMult * 100) / 100)
    );
  }
  next.flightPace = Math.min(0.5, Math.max(0.03, Number(next.flightPace) || AVIATOR_DEFAULT_PACE));
  next.minBet = Math.max(10, Math.min(10000, Math.round(next.minBet)));
  next.maxBet = Math.max(next.minBet, Math.min(100000, Math.round(next.maxBet)));

  saveLocalAviatorControl(next);

  if (isFirebaseAdmin && isFirebaseConfigured && db) {
    const payload: Record<string, unknown> = {
      nextCrashMultiplier: next.nextCrashMultiplier,
      nextCrashRoundId: next.nextCrashRoundId,
      crashNowRoundId: next.crashNowRoundId,
      customMode: next.customMode,
      customTarget: next.customTarget,
      customStartMs: next.customStartMs,
      customCrashAtMs: next.customCrashAtMs,
      customCrashMult: next.customCrashMult,
      flightPace: next.flightPace,
      paused: Boolean(next.paused),
      minBet: next.minBet,
      maxBet: next.maxBet,
      updatedBy: next.updatedBy || 'admin',
      updatedAt: next.updatedAt,
    };
    await setDoc(doc(db, 'liveAviator', 'control'), payload);
  }

  return next;
}

/**
 * Deterministic exciting JetX-style crash distribution (1.00x .. 500x+)
 */
export function deterministicCrashForRound(roundId: number): number {
  let x = (roundId * 2654435761) >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  const u = (x >>> 0) / 4294967296;
  if (u < 0.06) return 1.0;
  const raw = 0.96 / (1 - Math.min(u, 0.998));
  return Math.min(500, Math.max(1.08, Math.round(raw * 100) / 100));
}

export function multiplierAtElapsedSec(
  elapsedSec: number,
  pace = AVIATOR_DEFAULT_PACE
): number {
  if (elapsedSec <= 0) return 1.0;
  const val = Math.exp(pace * elapsedSec);
  return Math.min(1000000, Math.round(val * 100) / 100);
}

export function elapsedSecForMultiplier(
  mult: number,
  pace = AVIATOR_DEFAULT_PACE
): number {
  if (mult <= 1.0) return 0;
  return Math.log(mult) / pace;
}

export function formatFlightDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${mins}m ${secs}s`;
}

/**
 * Anchor-based variable-length round schedule for smooth JetX auto rounds
 * where low crashes wrap quickly and big multipliers fly longer!
 */
function resolveAutoRound(nowMs: number, pace: number) {
  const hourAnchor = Math.floor(nowMs / 3600000) * 3600000;
  const baseRoundId = Math.floor(hourAnchor / 1000);
  let cursor = hourAnchor;
  let rId = baseRoundId;
  const history: { roundId: number; crash: number }[] = [];

  // Walk at most 600 rounds (~1 hour)
  for (let i = 0; i < 600; i++) {
    const crash = deterministicCrashForRound(rId);
    // Keep auto rounds crisp while still permitting big 20x-50x runs
    const autoCrash = Math.min(crash, 50);
    const flightMs = Math.max(800, elapsedSecForMultiplier(autoCrash, pace) * 1000);
    const durationMs = AVIATOR_BETTING_MS + flightMs + AVIATOR_CRASHED_MS;
    if (nowMs < cursor + durationMs) {
      return {
        roundId: rId,
        offsetMs: nowMs - cursor,
        crashPoint: autoCrash,
        flightMs,
        recentCrashes: history.slice(-12).reverse(),
      };
    }
    history.push({ roundId: rId, crash: autoCrash });
    cursor += durationMs;
    rId += 1;
  }

  return {
    roundId: Math.floor(nowMs / AVIATOR_CYCLE_MS),
    offsetMs: nowMs % AVIATOR_CYCLE_MS,
    crashPoint: deterministicCrashForRound(Math.floor(nowMs / AVIATOR_CYCLE_MS)),
    flightMs: 8000,
    recentCrashes: history.slice(-12).reverse(),
  };
}

export function computeLiveAviatorRound(
  nowMs: number,
  control: LiveAviatorControl
): LiveAviatorRoundState {
  const pace = control.flightPace || AVIATOR_DEFAULT_PACE;
  const autoInfo = resolveAutoRound(nowMs, pace);

  if (control.paused) {
    return {
      roundId: autoInfo.roundId,
      phase: 'paused',
      bettingSecondsLeft: 0,
      multiplier: 1.0,
      crashPoint: 1.0,
      isUnlimitedFlight: false,
      elapsedFlightSec: 0,
      recentCrashes: autoInfo.recentCrashes,
      isAdminOverride: false,
      isCustomRound: false,
      customMode: control.customMode,
    };
  }

  // === ADMIN CUSTOM LONG / UNLIMITED FLIGHT MODE ===
  if (
    (control.customMode === 'target' || control.customMode === 'unlimited') &&
    control.customStartMs
  ) {
    const customRoundId = Math.floor(control.customStartMs / 1000);
    const sinceStart = Math.max(0, nowMs - control.customStartMs);
    const isUnlimited = control.customMode === 'unlimited';
    const targetMult = isUnlimited
      ? AVIATOR_MAX_MULTIPLIER
      : Math.min(AVIATOR_MAX_MULTIPLIER, Math.max(1.0, control.customTarget || 1000));

    // If Admin clicked CRASH NOW during this custom flight
    if (control.customCrashAtMs && nowMs >= control.customCrashAtMs) {
      const crashedMult = control.customCrashMult || 1.0;
      const sinceCrash = nowMs - control.customCrashAtMs;
      if (sinceCrash < AVIATOR_CRASHED_MS + 1200) {
        return {
          roundId: customRoundId,
          phase: 'crashed',
          bettingSecondsLeft: 0,
          multiplier: crashedMult,
          crashPoint: crashedMult,
          isUnlimitedFlight: isUnlimited,
          elapsedFlightSec: Math.max(0, (control.customCrashAtMs - control.customStartMs - AVIATOR_BETTING_MS) / 1000),
          recentCrashes: [{ roundId: customRoundId, crash: crashedMult }, ...autoInfo.recentCrashes].slice(0, 12),
          isAdminOverride: true,
          isCustomRound: true,
          customMode: control.customMode,
        };
      }
      // After cooldown, fall through to normal auto rounds!
    } else if (sinceStart < AVIATOR_BETTING_MS) {
      return {
        roundId: customRoundId,
        phase: 'betting',
        bettingSecondsLeft: Math.max(0, Math.ceil((AVIATOR_BETTING_MS - sinceStart) / 1000)),
        multiplier: 1.0,
        crashPoint: targetMult,
        isUnlimitedFlight: isUnlimited,
        elapsedFlightSec: 0,
        recentCrashes: autoInfo.recentCrashes,
        isAdminOverride: true,
        isCustomRound: true,
        customMode: control.customMode,
      };
    } else {
      const flightSec = (sinceStart - AVIATOR_BETTING_MS) / 1000;
      const liveMult = multiplierAtElapsedSec(flightSec, pace);
      if (isUnlimited || liveMult < targetMult) {
        return {
          roundId: customRoundId,
          phase: 'flying',
          bettingSecondsLeft: 0,
          multiplier: liveMult,
          crashPoint: targetMult,
          isUnlimitedFlight: isUnlimited,
          elapsedFlightSec: flightSec,
          recentCrashes: autoInfo.recentCrashes,
          isAdminOverride: true,
          isCustomRound: true,
          customMode: control.customMode,
        };
      }
      // Hit saved target multiplier! Hold crashed banner briefly then auto-resume
      const targetDurationMs = elapsedSecForMultiplier(targetMult, pace) * 1000;
      const overMs = sinceStart - AVIATOR_BETTING_MS - targetDurationMs;
      if (overMs < AVIATOR_CRASHED_MS + 1200) {
        return {
          roundId: customRoundId,
          phase: 'crashed',
          bettingSecondsLeft: 0,
          multiplier: targetMult,
          crashPoint: targetMult,
          isUnlimitedFlight: false,
          elapsedFlightSec: targetDurationMs / 1000,
          recentCrashes: [{ roundId: customRoundId, crash: targetMult }, ...autoInfo.recentCrashes].slice(0, 12),
          isAdminOverride: true,
          isCustomRound: true,
          customMode: control.customMode,
        };
      }
    }
  }

  // === NORMAL AUTO SYNCHRONIZED ROUNDS ===
  const hasNextOverride =
    control.nextCrashRoundId === autoInfo.roundId &&
    control.nextCrashMultiplier !== null;
  const crashPoint = hasNextOverride
    ? Math.min(AVIATOR_MAX_MULTIPLIER, Math.max(1.0, control.nextCrashMultiplier!))
    : autoInfo.crashPoint;
  const flightDurationMs = Math.max(
    600,
    elapsedSecForMultiplier(crashPoint, pace) * 1000
  );

  // Betting window
  if (autoInfo.offsetMs < AVIATOR_BETTING_MS) {
    return {
      roundId: autoInfo.roundId,
      phase: 'betting',
      bettingSecondsLeft: Math.max(
        0,
        Math.ceil((AVIATOR_BETTING_MS - autoInfo.offsetMs) / 1000)
      ),
      multiplier: 1.0,
      crashPoint,
      isUnlimitedFlight: false,
      elapsedFlightSec: 0,
      recentCrashes: autoInfo.recentCrashes,
      isAdminOverride: hasNextOverride,
      isCustomRound: false,
      customMode: 'auto',
    };
  }

  const flightMs = autoInfo.offsetMs - AVIATOR_BETTING_MS;
  const elapsedFlightSec = flightMs / 1000;

  if (control.crashNowRoundId === autoInfo.roundId) {
    const frozen = Math.min(
      crashPoint,
      Math.max(1.0, multiplierAtElapsedSec(elapsedFlightSec, pace))
    );
    return {
      roundId: autoInfo.roundId,
      phase: 'crashed',
      bettingSecondsLeft: 0,
      multiplier: frozen,
      crashPoint: frozen,
      isUnlimitedFlight: false,
      elapsedFlightSec,
      recentCrashes: autoInfo.recentCrashes,
      isAdminOverride: true,
      isCustomRound: false,
      customMode: 'auto',
    };
  }

  if (flightMs < flightDurationMs) {
    return {
      roundId: autoInfo.roundId,
      phase: 'flying',
      bettingSecondsLeft: 0,
      multiplier: multiplierAtElapsedSec(elapsedFlightSec, pace),
      crashPoint,
      isUnlimitedFlight: false,
      elapsedFlightSec,
      recentCrashes: autoInfo.recentCrashes,
      isAdminOverride: hasNextOverride,
      isCustomRound: false,
      customMode: 'auto',
    };
  }

  return {
    roundId: autoInfo.roundId,
    phase: 'crashed',
    bettingSecondsLeft: 0,
    multiplier: crashPoint,
    crashPoint,
    isUnlimitedFlight: false,
    elapsedFlightSec: flightDurationMs / 1000,
    recentCrashes: autoInfo.recentCrashes,
    isAdminOverride: hasNextOverride,
    isCustomRound: false,
    customMode: 'auto',
  };
}
