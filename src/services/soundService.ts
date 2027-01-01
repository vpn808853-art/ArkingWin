export type GameSoundKind =
  | 'tap'
  | 'bet'
  | 'win'
  | 'jackpot'
  | 'lose'
  | 'cashout'
  | 'flip'
  | 'spin'
  | 'tick'
  | 'boom'
  | 'takeoff'
  | 'card'
  | 'kick'
  | 'pop'
  | 'splash'
  | 'bell';

const MUTE_KEY = 'arkingwin_sound_muted_v1';

let sharedCtx: AudioContext | null = null;

export function isSoundMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
  if (muted) {
    stopJetEngineSound();
  }
}

export function toggleSoundMuted(): boolean {
  const next = !isSoundMuted();
  setSoundMuted(next);
  if (!next) {
    playRichSound('tap');
  }
  return next;
}

function getCtx(): AudioContext | null {
  try {
    if (!sharedCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      sharedCtx = new AudioCtx();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => undefined);
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function tone(
  ctx: AudioContext,
  freq: number,
  endFreq: number,
  duration: number,
  delay: number,
  volume: number,
  type: OscillatorType = 'sine'
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  const t0 = ctx.currentTime + delay;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export function playRichSound(kind: GameSoundKind): void {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;

  switch (kind) {
    case 'tap':
      tone(ctx, 560, 420, 0.06, 0, 0.055, 'sine');
      break;
    case 'tick':
      tone(ctx, 900, 680, 0.04, 0, 0.04, 'triangle');
      break;
    case 'bet':
      tone(ctx, 440, 620, 0.09, 0, 0.06, 'triangle');
      tone(ctx, 660, 880, 0.08, 0.06, 0.045, 'sine');
      break;
    case 'card':
      tone(ctx, 780, 260, 0.065, 0, 0.055, 'triangle');
      break;
    case 'flip':
      tone(ctx, 520, 1080, 0.14, 0, 0.055, 'sine');
      tone(ctx, 1080, 640, 0.11, 0.13, 0.045, 'sine');
      break;
    case 'spin':
      for (let i = 0; i < 6; i++) {
        tone(ctx, 620 + i * 55, 500, 0.045, i * 0.09, 0.04, 'triangle');
      }
      break;
    case 'takeoff':
      tone(ctx, 180, 540, 0.36, 0, 0.06, 'sawtooth');
      tone(ctx, 320, 760, 0.32, 0.05, 0.04, 'triangle');
      break;
    case 'kick':
      tone(ctx, 160, 55, 0.14, 0, 0.11, 'sine');
      tone(ctx, 380, 190, 0.08, 0.02, 0.05, 'triangle');
      break;
    case 'pop':
      tone(ctx, 420, 90, 0.09, 0, 0.1, 'square');
      break;
    case 'splash':
      tone(ctx, 420, 180, 0.18, 0, 0.06, 'sine');
      tone(ctx, 620, 240, 0.16, 0.06, 0.04, 'triangle');
      break;
    case 'bell':
      tone(ctx, 880, 880, 0.28, 0, 0.065, 'sine');
      tone(ctx, 1320, 1320, 0.24, 0.02, 0.04, 'triangle');
      break;
    case 'cashout':
      tone(ctx, 587, 587, 0.09, 0, 0.075, 'triangle');
      tone(ctx, 784, 784, 0.09, 0.07, 0.075, 'triangle');
      tone(ctx, 1046, 1046, 0.22, 0.14, 0.085, 'sine');
      break;
    case 'win':
      tone(ctx, 523, 523, 0.11, 0, 0.07, 'triangle');
      tone(ctx, 659, 659, 0.11, 0.09, 0.07, 'triangle');
      tone(ctx, 784, 784, 0.22, 0.18, 0.08, 'sine');
      break;
    case 'jackpot':
      tone(ctx, 523, 523, 0.1, 0, 0.08, 'triangle');
      tone(ctx, 659, 659, 0.1, 0.08, 0.08, 'triangle');
      tone(ctx, 784, 784, 0.1, 0.16, 0.08, 'triangle');
      tone(ctx, 1046, 1046, 0.14, 0.24, 0.09, 'sine');
      tone(ctx, 1318, 1318, 0.3, 0.34, 0.09, 'sine');
      break;
    case 'boom':
      tone(ctx, 150, 38, 0.35, 0, 0.12, 'sawtooth');
      tone(ctx, 90, 32, 0.3, 0.04, 0.1, 'square');
      break;
    case 'lose':
      tone(ctx, 290, 175, 0.18, 0, 0.06, 'sawtooth');
      tone(ctx, 195, 115, 0.24, 0.12, 0.055, 'triangle');
      break;
  }
}

interface ActiveJetAudio {
  oscLow: OscillatorNode;
  oscHigh: OscillatorNode;
  gainMain: GainNode;
  filter: BiquadFilterNode;
  noiseSrc: AudioBufferSourceNode | null;
}

let activeJet: ActiveJetAudio | null = null;

export function startJetEngineSound(): void {
  if (isSoundMuted()) return;
  if (activeJet) return;
  const ctx = getCtx();
  if (!ctx) return;

  try {
    const oscLow = ctx.createOscillator();
    const oscHigh = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gainMain = ctx.createGain();

    oscLow.type = 'sawtooth';
    oscHigh.type = 'triangle';
    oscLow.frequency.setValueAtTime(92, ctx.currentTime);
    oscHigh.frequency.setValueAtTime(184, ctx.currentTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, ctx.currentTime);
    filter.Q.setValueAtTime(2.4, ctx.currentTime);

    gainMain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gainMain.gain.linearRampToValueAtTime(0.032, ctx.currentTime + 0.35);

    oscLow.connect(filter);
    oscHigh.connect(filter);

    // Subtle filtered jet air rush noise
    let noiseSrc: AudioBufferSourceNode | null = null;
    try {
      const bufLen = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.22;
      }
      noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buf;
      noiseSrc.loop = true;
      noiseSrc.connect(filter);
      noiseSrc.start();
    } catch {
      noiseSrc = null;
    }

    filter.connect(gainMain);
    gainMain.connect(ctx.destination);
    oscLow.start();
    oscHigh.start();

    activeJet = { oscLow, oscHigh, gainMain, filter, noiseSrc };
  } catch {
    activeJet = null;
  }
}

export function updateJetEnginePitch(multiplier: number): void {
  if (isSoundMuted()) {
    stopJetEngineSound();
    return;
  }
  if (!activeJet) {
    startJetEngineSound();
    if (!activeJet) return;
  }
  const ctx = getCtx();
  if (!ctx) return;

  // Smooth logarithmic pitch rise so 1x -> 10x -> 1000x sounds exciting without piercing
  const climb = Math.min(1, Math.log10(Math.max(1, multiplier)) / 3.2);
  const baseFreq = 92 + climb * 165;
  const highFreq = 184 + climb * 340;
  const cutoff = 340 + climb * 1550;
  const vol = 0.028 + climb * 0.022;

  const now = ctx.currentTime;
  try {
    activeJet.oscLow.frequency.setTargetAtTime(baseFreq, now, 0.08);
    activeJet.oscHigh.frequency.setTargetAtTime(highFreq, now, 0.08);
    activeJet.filter.frequency.setTargetAtTime(cutoff, now, 0.08);
    activeJet.gainMain.gain.setTargetAtTime(vol, now, 0.1);
  } catch {
    stopJetEngineSound();
  }
}

export function stopJetEngineSound(): void {
  if (!activeJet) return;
  const jet = activeJet;
  activeJet = null;
  const ctx = getCtx();
  try {
    if (ctx) {
      jet.gainMain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
    }
    setTimeout(() => {
      try {
        jet.oscLow.stop();
        jet.oscHigh.stop();
        if (jet.noiseSrc) jet.noiseSrc.stop();
        jet.oscLow.disconnect();
        jet.oscHigh.disconnect();
        jet.filter.disconnect();
        jet.gainMain.disconnect();
      } catch {
        // Already stopped
      }
    }, 180);
  } catch {
    // Ignore cleanup errors
  }
}

export function playCountdownBeep(secondsLeft: number): void {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  if (secondsLeft <= 1) {
    tone(ctx, 1046, 1175, 0.16, 0, 0.075, 'triangle');
  } else if (secondsLeft <= 3) {
    tone(ctx, 784, 740, 0.11, 0, 0.06, 'triangle');
  } else {
    tone(ctx, 560, 520, 0.075, 0, 0.042, 'sine');
  }
}

// === CHICKEN ROAD: Chicken Clucks, Rooster Crow, Car Horn & Engine Whoosh ===

export function playChickenCluck(intensity = 1): void {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const g = Math.min(1.2, Math.max(0.5, intensity));
  // Realistic playful "buk-buk-BAWK" pitch-formant clucks
  tone(ctx, 520, 760, 0.055, 0, 0.065 * g, 'triangle');
  tone(ctx, 740, 410, 0.045, 0.045, 0.05 * g, 'sawtooth');
  tone(ctx, 560, 880, 0.06, 0.11, 0.07 * g, 'triangle');
  tone(ctx, 860, 480, 0.05, 0.16, 0.055 * g, 'sawtooth');
}

export function playRoosterCrow(): void {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  // Joyful "Kuk-du-koo!" rooster victory call
  tone(ctx, 640, 860, 0.09, 0, 0.075, 'sawtooth');
  tone(ctx, 820, 620, 0.07, 0.11, 0.065, 'triangle');
  tone(ctx, 700, 1180, 0.13, 0.2, 0.085, 'sawtooth');
  tone(ctx, 1180, 980, 0.36, 0.32, 0.08, 'triangle');
  // Sparkling win chord tail
  tone(ctx, 1046, 1046, 0.22, 0.52, 0.055, 'sine');
  tone(ctx, 1318, 1318, 0.28, 0.62, 0.06, 'sine');
}

export function playCarHorn(double = true): void {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const honk = (delay: number, dur: number) => {
    tone(ctx, 415, 405, dur, delay, 0.055, 'sawtooth');
    tone(ctx, 523, 512, dur, delay, 0.05, 'triangle');
  };
  honk(0, 0.12);
  if (double) {
    honk(0.18, 0.18);
  }
}

export function playCarWhoosh(loud = 1): void {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const dur = 0.42;
    const bufLen = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.8, ctx.currentTime);
    filter.frequency.setValueAtTime(280, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(920, ctx.currentTime + dur * 0.42);
    filter.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + dur);

    const gain = ctx.createGain();
    const peak = 0.065 * Math.min(1.5, Math.max(0.3, loud));
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(peak, ctx.currentTime + dur * 0.4);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    src.stop(ctx.currentTime + dur + 0.02);

    // Subtle Doppler engine hum passing by
    tone(ctx, 185, 95, dur * 0.9, 0.02, 0.032 * loud, 'sawtooth');
  } catch {
    // Ignore audio errors
  }
}

export function playChickenCrash(): void {
  if (isSoundMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;
  // Car horn + tire screech + frantic squawk + impact thud
  playCarHorn(false);
  tone(ctx, 1850, 1180, 0.19, 0.04, 0.032, 'square'); // brake screech
  tone(ctx, 1280, 620, 0.16, 0.09, 0.08, 'sawtooth'); // panicked chicken squawk
  tone(ctx, 980, 380, 0.22, 0.18, 0.075, 'triangle');
  tone(ctx, 145, 36, 0.34, 0.12, 0.12, 'sawtooth'); // bumper impact thud
}
