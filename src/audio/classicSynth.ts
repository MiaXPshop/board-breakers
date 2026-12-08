import { SfxName } from '../engine/types';

/**
 * Exact preservation of Board Breakers' original synthesized arcade sound profile ('classic').
 * Routed through the caller's destination GainNode so the independent SFX volume slider works cleanly.
 */
export function playClassicSfx(
  ctx: AudioContext,
  destination: AudioNode,
  name: SfxName
): void {
  const t = ctx.currentTime;

  switch (name) {
    case 'uiClick':
      tone(ctx, destination, 'triangle', 680, 920, t, 0.055, 0.08);
      break;
    case 'move':
      tone(ctx, destination, 'sine', 240, 340, t, 0.075, 0.1);
      break;
    case 'capture':
      tone(ctx, destination, 'sawtooth', 260, 85, t, 0.16, 0.14);
      noiseBurst(ctx, destination, t, 0.09, 0.12, 900);
      break;
    case 'laser':
      tone(ctx, destination, 'sawtooth', 1200, 220, t, 0.28, 0.16);
      tone(ctx, destination, 'square', 840, 140, t + 0.02, 0.24, 0.1);
      break;
    case 'harpoon':
      tone(ctx, destination, 'square', 460, 980, t, 0.09, 0.12);
      tone(ctx, destination, 'sawtooth', 640, 210, t + 0.09, 0.16, 0.14);
      break;
    case 'obsidian':
      tone(ctx, destination, 'triangle', 150, 62, t, 0.2, 0.2);
      noiseBurst(ctx, destination, t, 0.12, 0.12, 420);
      break;
    case 'choke':
      tone(ctx, destination, 'sawtooth', 110, 72, t, 0.34, 0.14);
      tone(ctx, destination, 'sine', 220, 165, t + 0.04, 0.3, 0.1);
      break;
    case 'sandevistan':
      tone(ctx, destination, 'sawtooth', 280, 1520, t, 0.16, 0.13);
      tone(ctx, destination, 'triangle', 1400, 340, t + 0.12, 0.24, 0.13);
      tone(ctx, destination, 'sine', 740, 1180, t + 0.05, 0.22, 0.09);
      break;
    case 'shadowStep':
      tone(ctx, destination, 'sine', 210, 68, t, 0.26, 0.15);
      tone(ctx, destination, 'triangle', 420, 150, t + 0.04, 0.22, 0.1);
      noiseBurst(ctx, destination, t, 0.2, 0.11, 680);
      break;
    case 'silentSlash':
      noiseBurst(ctx, destination, t, 0.11, 0.18, 3200);
      tone(ctx, destination, 'sawtooth', 1480, 260, t, 0.13, 0.14);
      tone(ctx, destination, 'triangle', 620, 190, t + 0.04, 0.14, 0.1);
      break;
    case 'revive':
      tone(ctx, destination, 'triangle', 554, 554, t, 0.14, 0.14);
      tone(ctx, destination, 'triangle', 440, 440, t + 0.11, 0.14, 0.14);
      tone(ctx, destination, 'sine', 659, 880, t + 0.22, 0.28, 0.14);
      break;
    case 'bossHit':
      tone(ctx, destination, 'sawtooth', 190, 58, t, 0.19, 0.18);
      noiseBurst(ctx, destination, t, 0.11, 0.16, 700);
      break;
    case 'dodge':
      tone(ctx, destination, 'sine', 520, 1240, t, 0.12, 0.12);
      tone(ctx, destination, 'triangle', 980, 620, t + 0.08, 0.1, 0.08);
      break;
    case 'bossLaser':
      tone(ctx, destination, 'sawtooth', 960, 160, t, 0.36, 0.16);
      noiseBurst(ctx, destination, t, 0.24, 0.14, 1500);
      break;
    case 'bossRoar':
      tone(ctx, destination, 'sawtooth', 145, 48, t, 0.44, 0.2);
      tone(ctx, destination, 'square', 96, 38, t + 0.05, 0.38, 0.12);
      noiseBurst(ctx, destination, t, 0.32, 0.14, 500);
      break;
    case 'victory': {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        tone(ctx, destination, 'triangle', freq, freq, t + idx * 0.1, 0.22, 0.14);
      });
      break;
    }
    case 'defeat': {
      const notes = [392, 349.23, 311.13, 220];
      notes.forEach((freq, idx) => {
        tone(ctx, destination, 'sawtooth', freq, freq * 0.94, t + idx * 0.13, 0.24, 0.12);
      });
      break;
    }
    case 'iceFreeze':
      tone(ctx, destination, 'triangle', 1760, 2640, t, 0.12, 0.11);
      tone(ctx, destination, 'sine', 2200, 1320, t + 0.05, 0.22, 0.1);
      noiseBurst(ctx, destination, t, 0.16, 0.09, 4200);
      break;
    case 'explosion':
      tone(ctx, destination, 'sawtooth', 160, 36, t, 0.34, 0.2);
      noiseBurst(ctx, destination, t, 0.3, 0.2, 650);
      break;
    case 'sniperShot':
      // High-caliber crack + chest thump + tight outdoor echo tail
      noiseBurst(ctx, destination, t, 0.14, 0.24, 4800);
      tone(ctx, destination, 'sine', 165, 42, t, 0.18, 0.22);
      tone(ctx, destination, 'square', 1420, 145, t, 0.13, 0.16);
      noiseBurst(ctx, destination, t + 0.055, 0.2, 0.11, 1400);
      break;
    case 'armCannon':
      // Heavy cyber arm-cannon: brief capacitor chirp + deep shotgun/cannon blast + sub impact
      tone(ctx, destination, 'triangle', 520, 1380, t, 0.035, 0.12);
      noiseBurst(ctx, destination, t + 0.025, 0.2, 0.26, 2600);
      tone(ctx, destination, 'sine', 145, 34, t + 0.025, 0.26, 0.28);
      tone(ctx, destination, 'sawtooth', 420, 72, t + 0.025, 0.18, 0.2);
      noiseBurst(ctx, destination, t + 0.09, 0.24, 0.14, 980);
      break;
    case 'minigun':
      // Clean 3-phase rotary minigun without digital overload clicks
      tone(ctx, destination, 'sawtooth', 52, 200, t, 0.28, 0.07);
      tone(ctx, destination, 'triangle', 104, 400, t, 0.28, 0.045);
      noiseBurst(ctx, destination, t + 0.03, 0.23, 0.045, 1300);
      tone(ctx, destination, 'sawtooth', 200, 195, t + 0.28, 0.7, 0.065);
      tone(ctx, destination, 'triangle', 400, 390, t + 0.28, 0.7, 0.04);
      [0.28, 0.37, 0.46, 0.55, 0.64, 0.73, 0.82, 0.91].forEach((off) => {
        noiseBurst(ctx, destination, t + off, 0.055, 0.13, 2200);
        tone(ctx, destination, 'sawtooth', 280, 74, t + off, 0.06, 0.11);
        tone(ctx, destination, 'sine', 150, 46, t + off, 0.055, 0.11);
      });
      tone(ctx, destination, 'sawtooth', 195, 46, t + 0.98, 0.28, 0.06);
      tone(ctx, destination, 'triangle', 390, 92, t + 0.98, 0.28, 0.035);
      break;
    case 'lightning':
      tone(ctx, destination, 'sawtooth', 1800, 320, t, 0.18, 0.14);
      tone(ctx, destination, 'square', 1340, 240, t + 0.05, 0.16, 0.11);
      noiseBurst(ctx, destination, t, 0.18, 0.14, 3800);
      break;
    case 'webSnap':
      tone(ctx, destination, 'triangle', 720, 280, t, 0.09, 0.12);
      noiseBurst(ctx, destination, t + 0.03, 0.08, 0.1, 2200);
      break;
    case 'disguise':
      noiseBurst(ctx, destination, t, 0.18, 0.12, 1200);
      tone(ctx, destination, 'sine', 520, 220, t, 0.2, 0.1);
      break;
    case 'hypnosis':
      tone(ctx, destination, 'sine', 420, 680, t, 0.14, 0.12);
      tone(ctx, destination, 'sine', 680, 340, t + 0.12, 0.18, 0.12);
      break;
    case 'waterWind':
      noiseBurst(ctx, destination, t, 0.28, 0.14, 1500);
      tone(ctx, destination, 'sine', 300, 140, t, 0.24, 0.1);
      break;
    case 'buffFestive':
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        tone(ctx, destination, 'triangle', freq, freq * 1.04, t + idx * 0.07, 0.16, 0.12);
      });
      break;
    case 'corpseBite':
      tone(ctx, destination, 'sawtooth', 220, 75, t, 0.16, 0.16);
      noiseBurst(ctx, destination, t + 0.02, 0.11, 0.14, 1400);
      break;
  }
}

function tone(
  ctx: AudioContext,
  destination: AudioNode,
  type: OscillatorType,
  startFreq: number,
  endFreq: number,
  startTime: number,
  duration: number,
  volume: number
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
  if (endFreq !== startFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
  }

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(destination);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

function noiseBurst(
  ctx: AudioContext,
  destination: AudioNode,
  startTime: number,
  duration: number,
  volume: number,
  cutoffHz: number
): void {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoffHz, startTime);

  const gain = ctx.createGain();
  const attack = Math.min(0.004, duration * 0.25);
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + Math.max(0.003, attack));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  src.start(startTime);
  src.stop(startTime + duration + 0.02);
}
