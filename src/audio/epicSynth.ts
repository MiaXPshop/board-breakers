import { SfxName } from '../engine/types';

/**
 * Heavy neon-arcade / Hotline Miami / Cyberpunk DSP synthesizer for the 'epic' profile.
 * Serves BOTH as the punchy sub-bass/waveshaper/reverb synth layer over local CC0 samples
 * AND as the 100% seamless silent fallback whenever a sample is unavailable or fails to decode.
 */
export class EpicSynthEngine {
  private distortionCache = new Map<number, Float32Array<ArrayBuffer>>();
  private reverbNode: ConvolverNode | null = null;
  private reverbCtx: AudioContext | null = null;

  public play(
    ctx: AudioContext,
    destination: AudioNode,
    name: SfxName,
    layerOnly = false
  ): void {
    const t = ctx.currentTime;
    const rev = this.getReverb(ctx, destination);
    // When layering on top of a real CC0 sample, slightly attenuate raw synth body while keeping sub/DSP punch
    const scale = layerOnly ? 0.72 : 1.0;

    switch (name) {
      case 'uiClick':
        this.filteredOsc(ctx, destination, 'triangle', 740, 1180, t, 0.06, 0.1 * scale, 2600);
        this.filteredOsc(ctx, destination, 'sine', 1480, 1760, t + 0.01, 0.045, 0.05 * scale, 4000);
        break;

      case 'move':
        this.subPunch(ctx, destination, 145, 58, t, 0.09, 0.16 * scale);
        this.filteredOsc(ctx, destination, 'triangle', 260, 420, t, 0.08, 0.09 * scale, 1400);
        break;

      case 'capture':
        this.subPunch(ctx, destination, 140, 36, t, 0.22, 0.34 * scale);
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 320, 68, t, 0.2, 0.2 * scale, 35, 0.25);
        this.filteredNoise(ctx, destination, rev, t, 0.14, 0.22 * scale, 'bandpass', 1100, 1.4, 0.2);
        break;

      case 'laser':
        // Heavy overdriven plasma heat-vision beam
        this.subPunch(ctx, destination, 120, 44, t, 0.34, 0.28 * scale);
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 1480, 180, t, 0.34, 0.24 * scale, 70, 0.32);
        this.distortedSweep(ctx, destination, rev, 'square', 980, 125, t + 0.015, 0.3, 0.16 * scale, 50, 0.22);
        this.filteredNoise(ctx, destination, rev, t, 0.28, 0.18 * scale, 'bandpass', 2400, 2.2, 0.3);
        break;

      case 'bossLaser':
        // Massive Gaster Blaster / Wall of Flesh overdriven beam
        this.subPunch(ctx, destination, 95, 28, t, 0.46, 0.38 * scale);
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 1120, 95, t, 0.46, 0.28 * scale, 90, 0.4);
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 560, 52, t + 0.02, 0.44, 0.24 * scale, 80, 0.35);
        this.filteredNoise(ctx, destination, rev, t, 0.38, 0.24 * scale, 'highpass', 1200, 0.8, 0.35);
        break;

      case 'sandevistan': {
        // Signature Cyberpunk Edgerunners time-dilation bass-drop!
        this.subPunch(ctx, destination, 125, 28, t, 0.56, 0.45);
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 190, 880, t, 0.14, 0.18, 45, 0.3);
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 1320, 92, t + 0.11, 0.42, 0.26, 65, 0.42);
        // Shimmering detuned neon synth pad tail
        this.filteredOsc(ctx, rev ?? destination, 'triangle', 587.33, 293.66, t + 0.08, 0.48, 0.14, 2400);
        this.filteredOsc(ctx, rev ?? destination, 'sine', 880, 440, t + 0.09, 0.46, 0.12, 3200);
        this.filteredNoise(ctx, destination, rev, t + 0.05, 0.22, 0.16, 'bandpass', 3000, 3.0, 0.35);
        break;
      }

      case 'silentSlash':
        // Razor metallic blade swipe + heavy visceral slash impact
        this.filteredNoise(ctx, destination, rev, t, 0.14, 0.32 * scale, 'highpass', 3600, 1.1, 0.28);
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 2400, 340, t, 0.14, 0.22 * scale, 55, 0.3);
        this.filteredOsc(ctx, rev ?? destination, 'triangle', 3200, 1650, t + 0.015, 0.18, 0.12 * scale, 5500);
        this.subPunch(ctx, destination, 155, 42, t + 0.035, 0.18, 0.34 * scale);
        break;

      case 'shadowStep':
        // Deep haunted shadow-shift whoosh + dark echoing shimmer
        this.subPunch(ctx, destination, 92, 32, t, 0.36, 0.32 * scale);
        this.filteredNoise(ctx, destination, rev, t, 0.34, 0.26 * scale, 'bandpass', 480, 1.8, 0.55);
        this.filteredOsc(ctx, rev ?? destination, 'sine', 246.94, 110, t + 0.02, 0.38, 0.16 * scale, 900);
        this.filteredOsc(ctx, rev ?? destination, 'triangle', 261.63, 116.54, t + 0.04, 0.36, 0.12 * scale, 1100);
        break;

      case 'harpoon':
        // Metallic spear shot + rattling chain clanks + yank!
        this.filteredNoise(ctx, destination, rev, t, 0.09, 0.28, 'highpass', 2800, 1.5, 0.22);
        this.distortedSweep(ctx, destination, rev, 'square', 520, 1340, t, 0.09, 0.2, 45, 0.25);
        // 3 rapid metallic chain clank transients
        [0.08, 0.135, 0.19].forEach((offset, idx) => {
          this.filteredOsc(ctx, destination, 'square', 1950 - idx * 240, 920, t + offset, 0.045, 0.14, 4800);
          this.filteredNoise(ctx, destination, rev, t + offset, 0.04, 0.18, 'bandpass', 4200, 3.2, 0.2);
        });
        this.subPunch(ctx, destination, 160, 48, t + 0.18, 0.18, 0.3);
        break;

      case 'obsidian':
        // Massive heavy stone/crystal slam + resonant purple chime
        this.subPunch(ctx, destination, 105, 26, t, 0.32, 0.42 * scale);
        this.filteredNoise(ctx, destination, rev, t, 0.22, 0.26 * scale, 'lowpass', 520, 1.2, 0.3);
        this.filteredOsc(ctx, rev ?? destination, 'triangle', 1244, 1180, t + 0.02, 0.28, 0.11 * scale, 3600);
        break;

      case 'choke':
        // Menacing dark Force rumble + choked dissonant synth
        this.subPunch(ctx, destination, 76, 36, t, 0.46, 0.36);
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 124, 62, t, 0.46, 0.22, 65, 0.45);
        this.filteredOsc(ctx, rev ?? destination, 'sine', 186, 130, t + 0.05, 0.4, 0.14, 600);
        break;

      case 'revive': {
        // Iconic eerie Halloween piano/synth minor motif with lush reverb
        const notes = [554.37, 440, 554.37, 659.25];
        notes.forEach((freq, idx) => {
          this.filteredOsc(
            ctx,
            rev ?? destination,
            'triangle',
            freq,
            freq,
            t + idx * 0.095,
            0.3,
            0.18 * scale,
            2600
          );
        });
        this.subPunch(ctx, destination, 88, 44, t, 0.4, 0.28 * scale);
        break;
      }

      case 'bossHit':
        this.subPunch(ctx, destination, 130, 30, t, 0.28, 0.44 * scale);
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 240, 52, t, 0.24, 0.26 * scale, 75, 0.32);
        this.filteredNoise(ctx, destination, rev, t, 0.18, 0.26 * scale, 'lowpass', 1400, 1.0, 0.25);
        break;

      case 'dodge':
        // Crisp Sans sidestep zip
        this.filteredOsc(ctx, destination, 'sine', 480, 1560, t, 0.13, 0.16 * scale, 3600);
        this.filteredOsc(ctx, rev ?? destination, 'triangle', 1240, 620, t + 0.06, 0.14, 0.12 * scale, 2800);
        break;

      case 'bossRoar':
        this.subPunch(ctx, destination, 110, 26, t, 0.56, 0.45 * scale);
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 168, 40, t, 0.54, 0.3 * scale, 95, 0.45);
        this.distortedSweep(ctx, destination, rev, 'square', 112, 32, t + 0.04, 0.5, 0.22 * scale, 80, 0.4);
        this.filteredNoise(ctx, destination, rev, t, 0.42, 0.24 * scale, 'lowpass', 720, 1.5, 0.4);
        break;

      case 'victory': {
        // Neon synthwave triumphant power chord arpeggio
        const chord = [293.66, 440, 587.33, 739.99, 880, 1174.66];
        chord.forEach((freq, idx) => {
          this.filteredOsc(
            ctx,
            rev ?? destination,
            'sawtooth',
            freq,
            freq,
            t + idx * 0.085,
            0.42,
            0.14 * scale,
            3400
          );
        });
        this.subPunch(ctx, destination, 146.83, 73.42, t, 0.5, 0.3 * scale);
        break;
      }

      case 'defeat': {
        // Heavy darksynth descending minor doom progression
        const notes = [329.63, 311.13, 261.63, 196.0];
        notes.forEach((freq, idx) => {
          this.distortedSweep(
            ctx,
            destination,
            rev,
            'sawtooth',
            freq,
            freq * 0.92,
            t + idx * 0.14,
            0.34,
            0.18 * scale,
            45,
            0.4
          );
        });
        this.subPunch(ctx, destination, 98, 32, t + 0.28, 0.55, 0.36 * scale);
        break;
      }

      case 'iceFreeze':
        this.filteredOsc(ctx, rev ?? destination, 'triangle', 1860, 2960, t, 0.16, 0.16 * scale, 5200);
        this.filteredOsc(ctx, rev ?? destination, 'sine', 2400, 1100, t + 0.06, 0.26, 0.14 * scale, 4800);
        this.filteredNoise(ctx, destination, rev, t, 0.2, 0.2 * scale, 'highpass', 3200, 1.4, 0.35);
        break;

      case 'explosion':
        this.subPunch(ctx, destination, 120, 24, t, 0.48, 0.45 * scale);
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 180, 38, t, 0.4, 0.28 * scale, 85, 0.38);
        this.filteredNoise(ctx, destination, rev, t, 0.38, 0.3 * scale, 'lowpass', 950, 1.1, 0.35);
        break;

      case 'sniperShot':
        // High-caliber marksman crack + low muzzle punch + reverberant slapback thunder
        this.subPunch(ctx, destination, 215, 42, t, 0.22, 0.38 * scale);
        this.filteredNoise(ctx, destination, rev, t, 0.16, 0.36 * scale, 'highpass', 2200, 0.9, 0.3);
        this.distortedSweep(ctx, destination, rev, 'square', 1550, 145, t, 0.17, 0.26 * scale, 60, 0.25);
        this.filteredNoise(ctx, destination, rev, t + 0.045, 0.26, 0.22 * scale, 'bandpass', 1150, 1.1, 0.42);
        break;

      case 'armCannon':
        // Heavy cybernetic arm-cannon blast: micro-capacitor snap + booming cannon punch + wide concussive tail
        this.filteredOsc(ctx, destination, 'triangle', 620, 1680, t, 0.032, 0.18 * scale, 3200);
        this.subPunch(ctx, destination, 170, 32, t + 0.022, 0.3, 0.44 * scale);
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 520, 68, t + 0.022, 0.24, 0.32 * scale, 80, 0.3);
        this.filteredNoise(ctx, destination, rev, t + 0.022, 0.22, 0.36 * scale, 'bandpass', 1800, 0.85, 0.34);
        this.filteredNoise(ctx, destination, rev, t + 0.09, 0.32, 0.22 * scale, 'lowpass', 1100, 1.0, 0.42);
        break;

      case 'minigun':
        // 3-phase rotary minigun:
        // Phase 1 (0..0.30s): electric motor & 6-barrel cluster spin-up
        this.filteredOsc(ctx, destination, 'sawtooth', 48, 215, t, 0.3, 0.16 * scale, 1400);
        this.filteredOsc(ctx, destination, 'triangle', 96, 430, t, 0.3, 0.11 * scale, 2200);
        this.filteredNoise(ctx, destination, rev, t + 0.02, 0.27, 0.12 * scale, 'bandpass', 1500, 1.8, 0.1);
        // Phase 2 (0.30..1.04s): sustained full-RPM rotary hum + 8 dense heavy gunfire shots
        this.filteredOsc(ctx, destination, 'sawtooth', 215, 210, t + 0.3, 0.74, 0.15 * scale, 1500);
        this.filteredOsc(ctx, destination, 'triangle', 430, 420, t + 0.3, 0.74, 0.1 * scale, 2400);
        [0.3, 0.39, 0.48, 0.57, 0.66, 0.75, 0.84, 0.93].forEach((off) => {
          this.subPunch(ctx, destination, 185, 48, t + off, 0.08, 0.3 * scale);
          this.filteredNoise(ctx, destination, rev, t + off, 0.07, 0.28 * scale, 'bandpass', 2100, 1.1, 0.18);
          this.distortedSweep(ctx, destination, rev, 'sawtooth', 340, 82, t + off, 0.075, 0.18 * scale, 55, 0.12);
        });
        // Phase 3 (1.04..1.34s): smooth rotary barrel spin-down tail
        this.filteredOsc(ctx, destination, 'sawtooth', 210, 44, t + 1.04, 0.3, 0.14 * scale, 1200);
        this.filteredOsc(ctx, destination, 'triangle', 420, 88, t + 1.04, 0.3, 0.09 * scale, 1800);
        break;

      case 'lightning':
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 2200, 280, t, 0.24, 0.24 * scale, 75, 0.35);
        this.filteredNoise(ctx, destination, rev, t, 0.24, 0.26 * scale, 'highpass', 2800, 1.2, 0.35);
        this.subPunch(ctx, destination, 130, 36, t + 0.03, 0.24, 0.3 * scale);
        break;

      case 'webSnap':
        this.filteredOsc(ctx, destination, 'triangle', 840, 240, t, 0.12, 0.18 * scale, 2600);
        this.filteredNoise(ctx, destination, rev, t + 0.02, 0.12, 0.2 * scale, 'bandpass', 2100, 2.0, 0.2);
        break;

      case 'disguise':
        this.filteredNoise(ctx, destination, rev, t, 0.26, 0.24 * scale, 'bandpass', 900, 1.6, 0.45);
        this.filteredOsc(ctx, rev ?? destination, 'sine', 620, 240, t, 0.26, 0.14 * scale, 1800);
        break;

      case 'hypnosis':
        this.filteredOsc(ctx, rev ?? destination, 'sine', 380, 740, t, 0.18, 0.18 * scale, 2200);
        this.filteredOsc(ctx, rev ?? destination, 'triangle', 740, 290, t + 0.14, 0.26, 0.16 * scale, 2000);
        this.subPunch(ctx, destination, 84, 42, t, 0.34, 0.24 * scale);
        break;

      case 'waterWind':
        this.filteredNoise(ctx, destination, rev, t, 0.36, 0.26 * scale, 'bandpass', 1100, 1.2, 0.45);
        this.subPunch(ctx, destination, 110, 40, t, 0.3, 0.24 * scale);
        break;

      case 'buffFestive': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          this.filteredOsc(ctx, rev ?? destination, 'triangle', freq, freq * 1.03, t + idx * 0.07, 0.24, 0.16 * scale, 3600);
        });
        break;
      }

      case 'corpseBite':
        this.subPunch(ctx, destination, 140, 44, t, 0.18, 0.3 * scale);
        this.distortedSweep(ctx, destination, rev, 'sawtooth', 260, 72, t, 0.18, 0.22 * scale, 65, 0.2);
        this.filteredNoise(ctx, destination, rev, t + 0.02, 0.14, 0.22 * scale, 'bandpass', 1400, 1.5, 0.18);
        break;
    }
  }

  private getReverb(ctx: AudioContext, destination: AudioNode): ConvolverNode | null {
    if (typeof ctx.createConvolver !== 'function') return null;
    if (this.reverbNode && this.reverbCtx === ctx) return this.reverbNode;

    try {
      const length = Math.floor(ctx.sampleRate * 0.65);
      const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < length; i++) {
          const decay = Math.pow(1 - i / length, 2.8);
          data[i] = (Math.random() * 2 - 1) * decay;
        }
      }
      const convolver = ctx.createConvolver();
      convolver.buffer = impulse;
      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.42;
      convolver.connect(wetGain);
      wetGain.connect(destination);

      this.reverbNode = convolver;
      this.reverbCtx = ctx;
      return convolver;
    } catch {
      return null;
    }
  }

  private getDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const existing = this.distortionCache.get(amount);
    if (existing) return existing;
    const n = 256;
    const curve = new Float32Array(new ArrayBuffer(n * 4));
    const deg = Math.PI / 180;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    this.distortionCache.set(amount, curve);
    return curve;
  }

  private subPunch(
    ctx: AudioContext,
    destination: AudioNode,
    startFreq: number,
    endFreq: number,
    startTime: number,
    duration: number,
    volume: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(22, startFreq), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(22, endFreq), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private filteredOsc(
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

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  private distortedSweep(
    ctx: AudioContext,
    destination: AudioNode,
    reverb: ConvolverNode | null,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startTime: number,
    duration: number,
    volume: number,
    drive: number,
    reverbSend: number
  ): void {
    const osc = ctx.createOscillator();
    const shaper = ctx.createWaveShaper();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }

    shaper.curve = this.getDistortionCurve(drive);
    shaper.oversample = '2x';

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3400, startTime);
    filter.frequency.exponentialRampToValueAtTime(480, startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(shaper);
    shaper.connect(filter);
    filter.connect(gain);
    gain.connect(destination);

    if (reverb && reverbSend > 0) {
      const send = ctx.createGain();
      send.gain.value = reverbSend;
      gain.connect(send);
      send.connect(reverb);
    }

    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  private filteredNoise(
    ctx: AudioContext,
    destination: AudioNode,
    reverb: ConvolverNode | null,
    startTime: number,
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    freqHz: number,
    q: number,
    reverbSend: number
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
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(destination);

    if (reverb && reverbSend > 0) {
      const send = ctx.createGain();
      send.gain.value = reverbSend;
      gain.connect(send);
      send.connect(reverb);
    }

    src.start(startTime);
    src.stop(startTime + duration + 0.03);
  }
}
