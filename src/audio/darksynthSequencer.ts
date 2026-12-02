import { MusicMood } from './audioSettings';

/**
 * Multi-track procedural Web Audio Darksynth / Synthwave Sequencer
 * (Hotline Miami / Midnight Fight Express vibe):
 * - Overdriven sawtooth 16th-note driving bassline
 * - Punchy synthwave kick + gated-reverb snare + crisp hi-hat
 * - Neon minor-key arpeggio & aggressive boss lead
 * Serves as the 100% seamless silent fallback if a local MP3 fails to load!
 */
export class DarksynthSequencer {
  private ctx: AudioContext | null = null;
  private destination: AudioNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private running = false;
  private mood: MusicMood = 'menu';
  private intense = false;

  // D minor darksynth scale frequencies (Hz)
  private readonly BASS_MENU = [73.42, 73.42, 0, 73.42, 87.31, 0, 65.41, 65.41, 58.27, 58.27, 0, 58.27, 65.41, 0, 73.42, 0];
  private readonly BASS_CHESS = [73.42, 73.42, 146.83, 73.42, 73.42, 87.31, 73.42, 65.41, 58.27, 58.27, 116.54, 58.27, 65.41, 65.41, 82.41, 73.42];
  private readonly BASS_BOSS = [65.41, 65.41, 130.81, 65.41, 77.78, 65.41, 98.0, 65.41, 58.27, 58.27, 116.54, 58.27, 73.42, 73.42, 98.0, 116.54];

  private readonly ARP_MENU = [293.66, 0, 349.23, 440, 0, 523.25, 440, 0, 233.08, 0, 293.66, 349.23, 0, 440, 349.23, 0];
  private readonly ARP_CHESS = [293.66, 349.23, 440, 587.33, 440, 349.23, 329.63, 440, 233.08, 293.66, 349.23, 466.16, 440, 349.23, 329.63, 293.66];
  private readonly ARP_BOSS = [523.25, 622.25, 783.99, 622.25, 587.33, 466.16, 523.25, 392.0, 466.16, 587.33, 698.46, 587.33, 622.25, 523.25, 466.16, 392.0];

  public start(
    ctx: AudioContext,
    destination: AudioNode,
    mood: MusicMood,
    intense: boolean
  ): void {
    this.ctx = ctx;
    this.destination = destination;
    this.mood = mood;
    this.intense = intense;
    if (this.running) {
      this.rescheduleInterval();
      return;
    }
    this.running = true;
    this.step = 0;
    this.rescheduleInterval();
  }

  public setMood(mood: MusicMood, intense: boolean): void {
    const changed = this.mood !== mood || this.intense !== intense;
    this.mood = mood;
    this.intense = intense;
    if (this.running && changed) {
      this.rescheduleInterval();
    }
  }

  public isRunning(): boolean {
    return this.running;
  }

  public stop(): void {
    this.running = false;
    if (this.timer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private getStepMs(): number {
    const bpm =
      this.mood === 'menu'
        ? 108
        : this.mood === 'chess'
          ? 128
          : this.intense
            ? 162
            : 146;
    return (60 / bpm / 4) * 1000;
  }

  private rescheduleInterval(): void {
    if (typeof window === 'undefined') return;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
    }
    const stepMs = this.getStepMs();
    this.timer = window.setInterval(() => this.tick(), stepMs);
  }

  private tick(): void {
    if (!this.running || !this.ctx || !this.destination) return;
    if (this.ctx.state !== 'running') return;

    const t = this.ctx.currentTime + 0.015;
    const idx = this.step % 16;
    this.step += 1;

    // 1. Driving sawtooth darksynth bassline
    const bassSeq =
      this.mood === 'menu'
        ? this.BASS_MENU
        : this.mood === 'chess'
          ? this.BASS_CHESS
          : this.BASS_BOSS;
    const bassFreq = bassSeq[idx];
    if (bassFreq > 0) {
      this.playBass(this.ctx, this.destination, bassFreq, t, this.getStepMs() / 1000);
    }

    // 2. Kick on 4-on-the-floor (plus extra boss syncopation)
    if (idx % 4 === 0 || (this.mood === 'boss' && this.intense && idx === 14)) {
      this.playKick(this.ctx, this.destination, t);
    }

    // 3. Gated-reverb synthwave snare on beats 2 & 4
    if (idx === 4 || idx === 12) {
      this.playSnare(this.ctx, this.destination, t, this.mood === 'menu' ? 0.1 : 0.16);
    }

    // 4. Crisp hi-hat
    if (idx % 2 === 1 || (this.mood === 'boss' && idx % 2 === 0)) {
      this.playHat(this.ctx, this.destination, t, idx % 4 === 2 ? 0.06 : 0.035);
    }

    // 5. Neon arpeggio / intense boss octave lead
    const arpSeq =
      this.mood === 'menu'
        ? this.ARP_MENU
        : this.mood === 'chess'
          ? this.ARP_CHESS
          : this.ARP_BOSS;
    const arpFreq = arpSeq[idx];
    if (arpFreq > 0) {
      const mult = this.mood === 'boss' && this.intense && idx % 2 === 0 ? 2 : 1;
      this.playArp(this.ctx, this.destination, arpFreq * mult, t, this.mood === 'menu' ? 0.05 : 0.08);
    }
  }

  private playBass(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    t: number,
    dur: number
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);

    filter.type = 'lowpass';
    filter.Q.value = 5.5;
    filter.frequency.setValueAtTime(this.mood === 'boss' ? 1100 : 750, t);
    filter.frequency.exponentialRampToValueAtTime(160, t + dur * 0.9);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.92);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(t);
    osc.stop(t + dur);
  }

  private playKick(ctx: AudioContext, dest: AudioNode, t: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.13);

    gain.gain.setValueAtTime(0.32, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  private playSnare(ctx: AudioContext, dest: AudioNode, t: number, vol: number): void {
    const len = Math.floor(ctx.sampleRate * 0.18);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(t);
    src.stop(t + 0.18);
  }

  private playHat(ctx: AudioContext, dest: AudioNode, t: number, vol: number): void {
    const len = Math.floor(ctx.sampleRate * 0.045);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.042);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(t);
    src.stop(t + 0.05);
  }

  private playArp(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    t: number,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = this.mood === 'menu' ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, t);
    filter.frequency.exponentialRampToValueAtTime(600, t + 0.15);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(t);
    osc.stop(t + 0.17);
  }
}
