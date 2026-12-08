import { CharacterSfxCue } from '../engine/types';

/**
 * Click-free procedural Web Audio FALLBACK synthesizer for character/boss signature cues.
 * Used ONLY when a live CC0 MP3 sample in `public/audio/sfx/chars/` is unavailable (offline / decode failure / tests).
 * All envelopes use >= 3ms linear attack ramps and clean auto-stop to prevent pops or node leaks.
 */
export function playCharacterFallbackSynth(
  ctx: AudioContext,
  destination: AudioNode,
  cue: CharacterSfxCue
): boolean {
  const t = ctx.currentTime;

  switch (cue) {
    case 'heavy_spinup':
      rampOsc(ctx, destination, 'sawtooth', 52, 220, t, 0.28, 0.14, 1400);
      rampOsc(ctx, destination, 'triangle', 104, 440, t, 0.28, 0.08, 2200);
      return true;

    case 'heavy_sandvich':
      rampNoise(ctx, destination, t, 0.08, 0.14, 'bandpass', 1600, 1.8);
      rampNoise(ctx, destination, t + 0.1, 0.09, 0.14, 'bandpass', 1400, 1.8);
      rampOsc(ctx, destination, 'triangle', 440, 660, t + 0.14, 0.18, 0.11, 2800);
      return true;

    case 'tf2_turret_fire':
      [0, 0.07, 0.14].forEach((off) => {
        rampOsc(ctx, destination, 'square', 680, 220, t + off, 0.05, 0.12, 2600);
        rampNoise(ctx, destination, t + off, 0.045, 0.12, 'bandpass', 2400, 1.4);
      });
      return true;

    case 'sw_saber_blue':
    case 'sw_saber_green':
    case 'sw_saber_red': {
      const base = cue === 'sw_saber_green' ? 185 : cue === 'sw_saber_blue' ? 155 : 112;
      rampOsc(ctx, destination, 'sawtooth', base, base * 1.45, t, 0.22, 0.15, 1800);
      rampOsc(ctx, destination, 'triangle', base * 2, base * 1.1, t + 0.04, 0.2, 0.1, 2200);
      return true;
    }

    case 'sw_blaster':
    case 'av_repulsor':
      rampOsc(ctx, destination, 'sawtooth', cue === 'av_repulsor' ? 1680 : 1240, 220, t, 0.16, 0.14, 3400);
      return true;

    case 'sw_chewbacca':
    case 'ape_war_cry':
    case 'boss_kong':
    case 'boss_godzilla':
    case 'boss_wall':
    case 'boss_eye':
    case 'bo_feral': {
      const pitch = cue === 'boss_godzilla' || cue === 'boss_kong' ? 76 : cue === 'bo_feral' ? 160 : 115;
      rampOsc(ctx, destination, 'sawtooth', pitch * 1.4, pitch * 0.55, t, 0.42, 0.18, 900);
      rampNoise(ctx, destination, t, 0.34, 0.14, 'lowpass', 780, 1.2);
      return true;
    }

    case 'sw_force':
    case 'bo_telekinesis':
      rampNoise(ctx, destination, t, 0.28, 0.16, 'bandpass', cue === 'bo_telekinesis' ? 420 : 680, 1.6);
      rampOsc(ctx, destination, 'sine', 160, 48, t, 0.26, 0.18, 600);
      return true;

    case 'bo_psychic':
    case 'av_strange_portal':
    case 'av_antman_quantum':
    case 'optimus_matrix':
    case 'ape_morris_barrier':
      rampOsc(ctx, destination, 'sine', 520, 880, t, 0.22, 0.12, 3200);
      rampOsc(ctx, destination, 'triangle', 780, 1170, t + 0.05, 0.24, 0.1, 3600);
      return true;

    case 'av_spider_thwip':
      rampNoise(ctx, destination, t, 0.09, 0.16, 'bandpass', 2600, 2.2);
      rampOsc(ctx, destination, 'triangle', 920, 320, t, 0.08, 0.12, 2800);
      return true;

    case 'cyb_transform':
    case 'optimus_axe':
      [0, 0.07, 0.14, 0.21].forEach((off, idx) => {
        rampOsc(ctx, destination, 'square', 240 + idx * 140, 180 + idx * 90, t + off, 0.06, 0.12, 2200);
      });
      return true;

    case 'sk_glitch':
    case 'boss_sans':
      [0, 0.045, 0.09, 0.135].forEach((off, idx) => {
        rampOsc(ctx, destination, 'square', idx % 2 === 0 ? 1180 : 420, idx % 2 === 0 ? 380 : 1420, t + off, 0.04, 0.12, 3600);
      });
      return true;

    case 'sk_saw':
      rampOsc(ctx, destination, 'sawtooth', 320, 680, t, 0.26, 0.14, 2800);
      rampNoise(ctx, destination, t, 0.24, 0.12, 'highpass', 2200, 1.2);
      return true;

    case 'sk_acid':
      rampNoise(ctx, destination, t, 0.26, 0.14, 'highpass', 3200, 1.4);
      return true;

    case 'ape_eagle_screech':
      rampOsc(ctx, destination, 'triangle', 2600, 1450, t, 0.22, 0.13, 4800);
      return true;

    case 'boss_thanos_snap':
      rampNoise(ctx, destination, t, 0.05, 0.2, 'bandpass', 3200, 2.4);
      rampOsc(ctx, destination, 'sine', 140, 32, t + 0.03, 0.36, 0.22, 600);
      return true;

    default:
      return false;
  }
}

function rampOsc(
  ctx: AudioContext,
  destination: AudioNode,
  type: OscillatorType,
  startFreq: number,
  endFreq: number,
  startTime: number,
  duration: number,
  volume: number,
  cutoffHz: number
): void {
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
  if (endFreq !== startFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
  }
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoffHz, startTime);

  const attack = Math.min(0.008, duration * 0.25);
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + Math.max(0.003, attack));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.025);
}

function rampNoise(
  ctx: AudioContext,
  destination: AudioNode,
  startTime: number,
  duration: number,
  volume: number,
  filterType: BiquadFilterType,
  freqHz: number,
  q: number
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
  filter.type = filterType;
  filter.frequency.setValueAtTime(freqHz, startTime);
  filter.Q.value = q;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  src.start(startTime);
  src.stop(startTime + duration + 0.025);
}
