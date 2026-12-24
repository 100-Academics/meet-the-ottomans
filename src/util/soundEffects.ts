/**
 * Zero-asset Web Audio synthesizer for combat SFX.
 *
 * Lazily creates an AudioContext on the first sound call so browsers don't
 * warn before a user gesture, and gracefully no-ops in headless/test
 * environments where AudioContext is unavailable.
 */

const MUTE_STORAGE_KEY = 'ottomans-sfx-muted';

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = readStoredMute();

function readStoredMute(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function isSfxMuted(): boolean {
  return muted;
}

export function setSfxMuted(value: boolean): void {
  muted = !!value;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MUTE_STORAGE_KEY, String(muted));
    }
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

function getAudioContext(): AudioContext | null {
  if (muted) return null;
  if (typeof window === 'undefined') return null;
  const Ctor = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
    ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume?.().catch(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

/** Pitch-swept bandpassed noise whoosh for melee sword swings. */
export function playSwordSwing(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1400, now);
  filter.frequency.exponentialRampToValueAtTime(280, now + 0.14);
  filter.Q.value = 1.6;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.24, now + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(now);
  src.stop(now + 0.16);
}

/** Punchy white-noise burst + low transient thump for modern firearms. */
export function playGunShot(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(2600, now);
  filter.frequency.exponentialRampToValueAtTime(320, now + 0.11);

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.32, now);
  nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  noise.connect(filter).connect(nGain).connect(ctx.destination);
  noise.start(now);
  noise.stop(now + 0.13);

  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(190, now);
  osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);
  const oGain = ctx.createGain();
  oGain.gain.setValueAtTime(0.28, now);
  oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
  osc.connect(oGain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.095);
}

/** Heavy low-boom handcannon blast for the early-era Musket. */
export function playMusketShot(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1600, now);
  filter.frequency.exponentialRampToValueAtTime(160, now + 0.28);

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.42, now);
  nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
  noise.connect(filter).connect(nGain).connect(ctx.destination);
  noise.start(now);
  noise.stop(now + 0.31);

  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(130, now);
  osc.frequency.exponentialRampToValueAtTime(32, now + 0.22);
  const oGain = ctx.createGain();
  oGain.gain.setValueAtTime(0.32, now);
  oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
  osc.connect(oGain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.25);
}

/** Bowstring twang scaled by draw charge (0..1). */
export function playBowRelease(chargeRatio = 0.5): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const clamped = Math.max(0, Math.min(1, chargeRatio));

  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(170 + clamped * 130, now);
  osc.frequency.exponentialRampToValueAtTime(75, now + 0.14);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.22 + clamped * 0.1, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.16);
}

/** Crisp hitmarker thud; higher chime on kill or movement-bonus crit. */
export function playHitConfirm(isSpecial = false): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  osc.type = isSpecial ? 'sine' : 'triangle';
  osc.frequency.setValueAtTime(isSpecial ? 780 : 420, now);
  osc.frequency.exponentialRampToValueAtTime(isSpecial ? 1120 : 180, now + 0.07);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(isSpecial ? 0.22 : 0.18, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.085);
}

/** Bright double-harmonic metallic ping when landing a headshot. */
export function playHeadshot(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc1 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(1280, now);
  osc1.frequency.exponentialRampToValueAtTime(1720, now + 0.06);
  const g1 = ctx.createGain();
  g1.gain.setValueAtTime(0.24, now);
  g1.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
  osc1.connect(g1).connect(ctx.destination);
  osc1.start(now);
  osc1.stop(now + 0.12);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(1980, now + 0.025);
  osc2.frequency.exponentialRampToValueAtTime(2460, now + 0.12);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.001, now);
  g2.gain.linearRampToValueAtTime(0.18, now + 0.03);
  g2.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
  osc2.connect(g2).connect(ctx.destination);
  osc2.start(now + 0.025);
  osc2.stop(now + 0.17);
}

/** Low bass sting when the player takes damage. */
export function playPlayerHurt(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(135, now);
  osc.frequency.exponentialRampToValueAtTime(48, now + 0.18);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.26, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.21);
}

/** Ominous low brass/sub-bass swell when a boss enters the battle. */
export function playBossSpawn(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(72, now);
  osc.frequency.linearRampToValueAtTime(55, now + 0.65);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(340, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.28, now + 0.15);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

  osc.connect(filter).connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.72);
}

/** Warm ascending chime when restoring health on melee kill. */
export function playHeal(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(440, now);
  osc.frequency.exponentialRampToValueAtTime(660, now + 0.12);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.15);
}

/** Short airy whoosh when dashing. */
export function playDash(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.setValueAtTime(600, now);
  filter.frequency.exponentialRampToValueAtTime(2200, now + 0.1);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(now);
  src.stop(now + 0.12);
}
