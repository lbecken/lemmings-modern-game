import type { Job, SimEvent, WorldId } from '../sim/types';
import { JOBS } from '../sim/types';
import { Music, SCORES, freq } from './music';

/** All sound is synthesised: no samples, nothing to load. Effects play in the key of the music. */
export class Sound {
  private ctx?: AudioContext;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private echo!: AudioNode;
  private noise!: AudioBuffer;
  private music?: Music;
  private world: WorldId = 'fern';
  private vol = { music: 0.7, sfx: 0.8 };
  private last = new Map<string, number>();

  /** Browsers only allow sound after a tap or key press, so call this from one. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      this.attach(new AudioContext({ latencyHint: 'interactive' }));
    } catch {
      return;
    }
    this.music?.start();
  }

  attach(ctx: AudioContext | OfflineAudioContext): void {
    this.ctx = ctx as AudioContext;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.ratio.value = 8;
    limit.attack.value = 0.004;
    limit.release.value = 0.18;
    this.master = ctx.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(limit).connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.setVolumes(this.vol);

    // A paper-walled room: a short, dark reverb made from fading noise.
    const len = Math.floor(ctx.sampleRate * 2.4);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let low = 0;
      for (let i = 0; i < len; i++) {
        low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * (i / len));
        d[i] = low * Math.pow(1 - i / len, 3.2);
      }
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    verb.connect(wet).connect(this.master);
    this.echo = verb;

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    this.music = new Music(ctx, this.musicBus, this.echo, this.noise);
    this.music.setWorld(this.world);
  }

  setVolumes(v: { music: number; sfx: number }): void {
    this.vol = v;
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(v.music * v.music * 1.7, this.ctx.currentTime, 0.05);
    this.sfxBus.gain.setTargetAtTime(v.sfx * v.sfx * 2.6, this.ctx.currentTime, 0.05);
  }
  setWorld(w: WorldId): void {
    this.world = w;
    this.music?.setWorld(w);
  }
  /** 0: a quiet menu. 1: every part playing. */
  setIntensity(v: number): void {
    this.music?.setIntensity(v);
  }
  duck(on: boolean): void {
    this.music?.duck(on);
  }
  get player(): Music | undefined {
    return this.music;
  }

  // ---- Building blocks ----

  private tone(o: { f: number; to?: number; t?: number; dur: number; type?: OscillatorType; gain: number; attack?: number; wet?: number; fm?: [ratio: number, depth: number] }): void {
    const { ctx } = this;
    if (!ctx) return;
    const t = ctx.currentTime + (o.t ?? 0);
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.gain, t + (o.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    if (o.fm) {
      const m = ctx.createOscillator();
      const d = ctx.createGain();
      m.frequency.value = o.f * o.fm[0];
      d.gain.setValueAtTime(o.f * o.fm[1], t);
      d.gain.exponentialRampToValueAtTime(0.01, t + o.dur * 0.6);
      m.connect(d).connect(osc.frequency);
      m.start(t);
      m.stop(t + o.dur);
    }
    osc.connect(g).connect(this.sfxBus);
    if (o.wet) this.send(g, o.wet);
    osc.start(t);
    osc.stop(t + o.dur + 0.02);
  }
  private send(from: AudioNode, amount: number): void {
    const s = this.ctx!.createGain();
    s.gain.value = amount * this.vol.sfx * this.vol.sfx * 2;
    from.connect(s).connect(this.echo);
  }
  private hiss(o: { f: number; to?: number; q?: number; t?: number; dur: number; gain: number; type?: BiquadFilterType; wet?: number; attack?: number }): void {
    const { ctx } = this;
    if (!ctx) return;
    const t = ctx.currentTime + (o.t ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(o.f, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.gain, t + (o.attack ?? 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    if (o.wet) this.send(g, o.wet);
    src.start(t, Math.random() * 0.5);
    src.stop(t + o.dur + 0.02);
  }
  /** A note of the current world's scale, so effects always fit the tune. */
  private note(step: number, octave = 0): number {
    const { root, scale } = SCORES[this.world];
    return freq(root + scale[((step % scale.length) + scale.length) % scale.length]! + 12 * (Math.floor(step / scale.length) + octave));
  }
  /** Skip a sound that has just played, so a crowd doesn't turn into noise. */
  private often(key: string, gap: number): boolean {
    const now = this.ctx?.currentTime ?? 0;
    if (now - (this.last.get(key) ?? -9) < gap) return true;
    this.last.set(key, now);
    return false;
  }
  /** A tiny voice: two or three pitched syllables through a vowel filter. */
  private chirp(step: number, kind: 'yes' | 'hm' | 'oh'): void {
    const { ctx } = this;
    if (!ctx) return;
    const bends = { yes: [0, 2], hm: [2, 0, 0], oh: [3, -2] }[kind];
    bends.forEach((b, i) => {
      const t = ctx.currentTime + i * 0.085;
      const f = this.note(step + b, 2);
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f * 0.92, t);
      o.frequency.exponentialRampToValueAtTime(f * (kind === 'oh' ? 0.8 : 1.06), t + 0.08);
      const v = ctx.createBiquadFilter();
      v.type = 'bandpass';
      v.Q.value = 3;
      v.frequency.setValueAtTime(900, t);
      v.frequency.linearRampToValueAtTime(i % 2 ? 1100 : 2100, t + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.23, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      o.connect(v).connect(g).connect(this.sfxBus);
      this.send(g, 0.12);
      o.start(t);
      o.stop(t + 0.12);
    });
  }

  // ---- What the game asks for ----

  event(e: SimEvent): void {
    switch (e.kind) {
      case 'open':
        this.hiss({ f: 500, to: 1800, dur: 0.35, gain: 0.14, wet: 0.2 });
        [0, 2, 4].forEach((s, i) => this.tone({ f: this.note(s, 1), t: 0.1 + i * 0.09, dur: 0.7, gain: 0.12, fm: [2, 0.8], wet: 0.4 }));
        return;
      case 'spawn':
        if (!this.often('spawn', 0.06)) this.tone({ f: this.note(e.id % 5, 2), to: this.note(e.id % 5, 1), dur: 0.12, gain: 0.07, type: 'triangle' });
        return;
      case 'assign': {
        const s = JOBS.indexOf(e.job);
        this.tone({ f: this.note(s, 1), dur: 0.35, gain: 0.13, fm: [3, 0.6], wet: 0.25 });
        return this.chirp(s, 'yes');
      }
      case 'recall':
        return this.chirp(1, 'hm');
      case 'plank':
        // Climbs the scale with each plank; the last three ring out as a warning.
        this.hiss({ f: 1700, q: 3, dur: 0.05, gain: 0.22 });
        return this.tone({ f: this.note(e.n - 1, 1), dur: e.n > 9 ? 0.5 : 0.16, gain: e.n > 9 ? 0.17 : 0.1, type: 'triangle', wet: e.n > 9 ? 0.4 : 0.05 });
      case 'shrug':
        return this.chirp(4, 'hm');
      case 'dig':
        if (this.often('dig', 0.07)) return;
        this.hiss({ f: 700 + Math.random() * 700, to: 320, q: 0.9, dur: 0.11, gain: 0.24 });
        return this.tone({ f: 150, to: 70, dur: 0.08, gain: 0.14 });
      case 'clink':
        this.tone({ f: 2100, dur: 0.4, gain: 0.12, fm: [1.41, 1.2], wet: 0.4 });
        return this.tone({ f: 3300, t: 0.03, dur: 0.25, gain: 0.06, wet: 0.3 });
      case 'launch':
        if (this.often('launch', 0.05)) return;
        this.tone({ f: 170, to: 620, dur: 0.22, gain: 0.2, type: 'triangle' });
        return this.tone({ f: this.note(4, 1), to: this.note(7, 1), t: 0.05, dur: 0.24, gain: 0.08, wet: 0.2 });
      case 'land':
        if (e.drop > 16 && !this.often('land', 0.05)) this.tone({ f: 170, to: 80, dur: 0.07, gain: 0.14 });
        return;
      case 'open-drift':
        return this.hiss({ f: 380, to: 1500, dur: 0.3, gain: 0.16, attack: 0.08, wet: 0.2 });
      case 'splat':
      case 'lost':
        if (this.often('lost', 0.08)) return;
        this.hiss({ f: 1300, to: 260, dur: 0.22, gain: 0.26 });
        return this.chirp(2, 'oh');
      case 'sink':
        if (this.often('lost', 0.08)) return;
        this.hiss({ f: 900, to: 260, q: 2, dur: 0.35, gain: 0.24, wet: 0.2 });
        [0, 1, 2].forEach((i) => this.tone({ f: 260 + i * 90, to: 520 + i * 120, t: 0.12 + i * 0.08, dur: 0.08, gain: 0.09 }));
        return;
      case 'pop':
        if (this.often('pop', 0.04)) return;
        this.tone({ f: 130, to: 34, dur: 0.5, gain: 0.4 });
        this.hiss({ f: 3400, to: 240, q: 0.5, dur: 0.45, gain: 0.34, wet: 0.4, type: 'lowpass' });
        [0, 2, 4, 5, 7].forEach((s, i) => this.tone({ f: this.note(s, 2), t: 0.08 + i * 0.045, dur: 0.4, gain: 0.05, wet: 0.5 }));
        return;
      case 'turnback': {
        // A swell that runs the wrong way, two ticks, and the scale tumbling back down.
        this.hiss({ f: 300, to: 3400, q: 0.8, dur: 0.95, attack: 0.8, gain: 0.3, wet: 0.5 });
        this.tone({ f: this.note(0, 0), to: this.note(0, 2), dur: 0.95, attack: 0.8, gain: 0.14, type: 'triangle', wet: 0.4 });
        [11, 9, 8, 6, 5, 3, 2, 0].forEach((s, i) => this.tone({ f: this.note(s, 1), t: 0.86 + i * 0.075, dur: 0.7, gain: 0.1, fm: [3, 0.7], wet: 0.5 }));
        for (const [t, f] of [[0.86, 2300], [1.16, 1700], [1.46, 2300]] as const) this.tone({ f, to: f * 0.7, t, dur: 0.05, gain: 0.16 });
        return;
      }
      case 'fade':
        [7, 4, 2].forEach((s, i) => this.tone({ f: this.note(s, 2), to: this.note(s - 2, 2), t: i * 0.09, dur: 0.6, gain: 0.07, wet: 0.6 }));
        return;
      case 'lamp':
        // A match, then the glass begins to ring.
        this.hiss({ f: 1200, to: 4200, q: 0.8, dur: 0.22, gain: 0.2, attack: 0.02, wet: 0.2 });
        [0, 4, 7, 9].forEach((s, i) => this.tone({ f: this.note(s, 1), t: 0.1 + i * 0.06, dur: 1.1, gain: 0.11, fm: [2, 0.8], wet: 0.6 }));
        return;
      case 'sit':
        if (!this.often('sit', 0.5)) this.chirp(0, 'oh');
        return;
      case 'home':
        // Each arrival is one step further up the scale.
        [0, 2].forEach((d, i) => this.tone({ f: this.note(((e.saved - 1) % 10) + d, 1), t: i * 0.06, dur: 0.8, gain: 0.13 - i * 0.04, fm: [2, 0.7], wet: 0.5 }));
        return;
      case 'goal':
        [0, 2, 4, 7, 9, 11].forEach((s, i) => this.tone({ f: this.note(s, 1), t: i * 0.07, dur: 1.4, gain: 0.13, fm: [2, 0.9], wet: 0.6 }));
        return;
      case 'over':
        if (e.won) [[0, 0], [2, 0.14], [4, 0.28], [7, 0.44], [4, 0.6], [7, 0.76], [9, 0.76], [12, 0.76]].forEach(([s, t]) => this.tone({ f: this.note(s!, 1), t, dur: 1.5, gain: 0.13, fm: [2, 0.8], wet: 0.6 }));
        else [4, 2, 1, 0].forEach((s, i) => this.tone({ f: this.note(s, 0), t: i * 0.24, dur: 0.9, gain: 0.14, type: 'triangle', wet: 0.5 }));
    }
  }

  ui(kind: 'tick' | 'pick' | 'no' | 'back' | 'medal' | 'rewind', n = 0): void {
    if (kind === 'tick') this.tone({ f: this.note(0, 2), dur: 0.05, gain: 0.05, type: 'triangle' });
    else if (kind === 'pick') this.tone({ f: this.note(n, 1), dur: 0.2, gain: 0.11, type: 'triangle', wet: 0.15 });
    else if (kind === 'no') this.tone({ f: 170, to: 120, dur: 0.14, gain: 0.14, type: 'square' });
    else if (kind === 'back') this.tone({ f: this.note(2, 1), to: this.note(0, 1), dur: 0.16, gain: 0.09, type: 'triangle' });
    else if (kind === 'rewind') { if (!this.often('rewind', 0.07)) this.hiss({ f: 2600, to: 900, q: 4, dur: 0.07, gain: 0.12 }); }
    else [0, 4, 7].forEach((s, i) => this.tone({ f: this.note(s + n * 2, 1), t: i * 0.05, dur: 1, gain: 0.13, fm: [3, 0.8], wet: 0.5 }));
  }
  jobPick(j: Job): void {
    this.ui('pick', JOBS.indexOf(j));
  }
}
