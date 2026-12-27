import type { WorldId } from '../sim/types';

export const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** A melody or bass step: scale step, or null to rest. */
type Line = (number | null)[];
const _ = null;
const mirror = <T>(half: T[]): T[] => [...half, ...half.slice().reverse()];

export interface Score {
  bpm: number;
  /** MIDI note the scale starts from. */
  root: number;
  scale: number[];
  /** One chord per bar, as scale steps. */
  chords: number[][];
  /** Eight bars of eighth notes. */
  tune: Line;
  answer: Line;
  bass: Line;
  /** How far off-beat eighths lean, 0 to 0.33. */
  swing: number;
  lead: 'kalimba' | 'reed' | 'glass' | 'box';
  drum: 'wood' | 'clay' | 'drip' | 'clock';
}

/** Four original pieces, written for this game. */
export const SCORES: Record<WorldId, Score> = {
  // A bouncy walk through wet leaves.
  fern: {
    bpm: 104, root: 55, scale: [0, 2, 4, 7, 9], swing: 0.2, lead: 'kalimba', drum: 'wood',
    chords: [[0, 2, 3], [1, 3, 4], [-1, 1, 3], [0, 2, 4], [0, 2, 3], [-2, 1, 4], [1, 3, 4], [0, 3, 5]],
    tune: [
      5, _, 4, 3, _, 4, 2, _, 3, _, 1, _, 2, 3, _, _, 4, _, 3, 1, _, 3, -1, _, 0, _, 2, _, 4, _, _, _,
      5, _, 4, 3, _, 4, 7, _, 6, _, 4, 6, _, 3, _, _, 4, 3, 1, _, 3, 1, -1, _, 0, _, _, 2, 0, _, _, _,
    ],
    answer: [
      _, _, _, _, _, _, _, 7, _, 8, _, 6, _, _, _, _, _, _, _, _, _, _, _, 5, _, 7, _, 9, _, _, _, _,
      _, _, _, _, _, _, _, 9, _, 8, _, 9, _, _, _, _, _, _, _, _, _, _, _, 8, _, 7, _, 5, _, _, _, _,
    ],
    bass: [0, _, _, 3, _, _, 0, _, 1, _, _, 4, _, _, 1, _, -1, _, _, 3, _, _, -1, _, 0, _, _, 2, _, 3, 2, 1, 0, _, _, 3, _, _, 0, _, -2, _, _, 1, _, _, -2, _, 1, _, _, 4, _, _, 3, _, 0, _, _, 0, _, _, _, _],
  },
  // Warm, dusty and a little sly.
  kiln: {
    bpm: 112, root: 50, scale: [0, 2, 3, 5, 7, 9, 10], swing: 0.12, lead: 'reed', drum: 'clay',
    chords: [[0, 2, 4], [0, 2, 4], [3, 5, 7], [0, 2, 4], [-1, 1, 3], [3, 5, 7], [-1, 1, 3], [0, 2, 4]],
    tune: [
      7, _, _, 6, 4, _, 5, 4, _, 2, _, _, 4, _, _, _, 5, _, _, 4, 3, _, 5, 7, _, 4, _, _, _, _, _, _,
      8, _, _, 6, 8, _, 7, 6, _, 5, _, 3, 5, _, _, _, 6, 5, _, 3, 1, _, 3, 2, _, 0, _, _, _, _, _, _,
    ],
    answer: [
      _, _, _, _, _, _, _, _, _, _, _, _, _, 9, 8, 7, _, _, _, _, _, _, _, _, _, _, _, 11, 9, _, 7, _,
      _, _, _, _, _, _, _, _, _, _, _, _, _, 10, 9, 7, _, _, _, _, _, _, _, _, _, _, _, 7, 9, 11, _, _,
    ],
    bass: [0, _, 0, _, _, 4, _, 0, 0, _, 0, _, _, 4, 2, _, 3, _, 3, _, _, 7, _, 3, 0, _, 0, _, 4, _, 2, 1, -1, _, -1, _, _, 3, _, -1, 3, _, 3, _, _, 5, _, 3, -1, _, -1, _, _, 3, _, 1, 0, _, 0, _, 4, _, 0, _],
  },
  // Slow, wide and slightly unsure of the floor.
  glimmer: {
    bpm: 88, root: 52, scale: [0, 2, 4, 6, 7, 9, 11], swing: 0, lead: 'glass', drum: 'drip',
    chords: [[0, 2, 4, 6], [1, 3, 5], [-2, 0, 2, 4], [0, 2, 4], [2, 4, 6], [1, 3, 5, 7], [-2, 0, 2], [-3, 1, 4]],
    tune: [
      4, _, _, 6, _, _, 7, _, 8, _, _, 5, _, _, _, _, 7, _, _, 4, _, _, 2, _, 4, _, _, _, _, _, _, _,
      6, _, _, 9, _, _, 8, _, 7, _, _, 5, _, 3, _, _, 4, _, _, 2, _, _, 0, _, 1, _, _, _, 4, _, _, _,
    ],
    answer: [
      _, 11, _, _, 9, _, _, _, _, _, 12, _, _, 10, _, _, _, 11, _, _, 9, _, _, _, _, _, 9, _, 11, _, 13, _,
      _, 13, _, _, 11, _, _, _, _, _, 12, _, _, 10, _, _, _, 9, _, _, 11, _, _, _, _, _, 8, _, 11, _, _, _,
    ],
    bass: [0, _, _, _, _, _, 0, _, 1, _, _, _, _, _, 1, _, -2, _, _, _, _, _, -2, _, 0, _, _, _, 4, _, _, _, 2, _, _, _, _, _, 2, _, 1, _, _, _, _, _, 1, _, -2, _, _, _, _, _, -2, _, -3, _, _, _, 1, _, _, _],
  },
  // A music box that turns round halfway: every part is the same played backwards.
  yester: {
    bpm: 96, root: 50, scale: [0, 2, 3, 5, 7, 10], swing: 0, lead: 'box', drum: 'clock',
    chords: mirror([[0, 2, 4], [-1, 1, 3], [2, 4, 5], [0, 2, 4]]),
    tune: mirror<number | null>([4, _, 2, 4, _, 6, _, 4, 5, _, 3, 1, _, 3, _, _, 4, _, 5, 8, _, 7, 5, _, 6, _, _, 4, 2, _, _, _]),
    answer: mirror<number | null>([_, _, _, _, _, _, 8, _, _, 9, _, _, 7, _, _, _, _, _, _, _, 10, _, _, 8, _, _, 10, _, _, _, 12, _]),
    bass: mirror<number | null>([0, _, _, 4, _, _, 0, _, -1, _, _, 3, _, _, -1, _, 2, _, _, 4, _, _, 2, _, 0, _, _, 4, _, 2, 1, _]),
  },
};

type Part = 'pad' | 'bass' | 'arp' | 'drum' | 'tune' | 'answer';
/** Intensity at which each part comes in. */
const ENTER: Record<Part, number> = { pad: 0, arp: 0.05, tune: 0.18, bass: 0.35, drum: 0.5, answer: 0.72 };
const LEVEL: Record<Part, number> = { pad: 0.5, arp: 0.3, tune: 0.62, bass: 0.6, drum: 0.42, answer: 0.6 };

/** Plays a score a bar ahead of time, bringing parts in and out as the level gets busier. */
export class Music {
  private score: Score = SCORES.fern;
  private next?: WorldId;
  private step = 0;
  private at = 0;
  private timer = 0;
  private parts = {} as Record<Part, GainNode>;
  private tone: BiquadFilterNode;

  constructor(
    private ctx: BaseAudioContext,
    out: AudioNode,
    echo: AudioNode,
    private noise: AudioBuffer,
  ) {
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 12000;
    this.tone.connect(out);
    const wet: Record<Part, number> = { pad: 0.5, bass: 0, arp: 0.4, drum: 0.16, tune: 0.4, answer: 0.6 };
    for (const p of Object.keys(ENTER) as Part[]) {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.tone);
      const s = ctx.createGain();
      s.gain.value = wet[p] * 0.5;
      g.connect(s).connect(echo);
      this.parts[p] = g;
    }
    this.setIntensity(0);
  }

  start(): void {
    if (this.timer) return;
    this.at = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.fill(this.ctx.currentTime + 0.35), 100);
  }
  setWorld(w: WorldId): void {
    if (SCORES[w] === this.score) {
      this.next = undefined;
      return;
    }
    if (this.timer) this.next = w;
    else this.score = SCORES[w];
  }
  setIntensity(v: number): void {
    for (const p of Object.keys(ENTER) as Part[]) {
      const on = Math.max(0, Math.min(1, (v - ENTER[p] + 0.06) / 0.12));
      this.parts[p].gain.setTargetAtTime(on * LEVEL[p], this.ctx.currentTime, 0.6);
    }
  }
  /** Muffle the band while the game is paused. */
  duck(on: boolean): void {
    this.tone.frequency.setTargetAtTime(on ? 650 : 12000, this.ctx.currentTime, 0.12);
  }

  /** Schedule every eighth note that starts before `until`. */
  fill(until: number): void {
    // After a hidden tab, skip ahead rather than playing everything missed at once.
    if (this.at < this.ctx.currentTime - 0.5) this.at = this.ctx.currentTime + 0.05;
    while (this.at < until) {
      if (this.next && this.step % 8 === 0) {
        this.score = SCORES[this.next];
        this.next = undefined;
        this.step = 0;
      }
      const eighth = 30 / this.score.bpm;
      this.play(this.step, this.at + (this.step % 2 ? this.score.swing * eighth : 0), eighth);
      this.at += eighth;
      this.step++;
    }
  }

  private hz(step: number, octave: number): number {
    const { root, scale } = this.score;
    const n = scale.length;
    return freq(root + scale[((step % n) + n) % n]! + 12 * (Math.floor(step / n) + octave));
  }

  private play(i: number, t: number, e: number): void {
    const s = this.score;
    const k = i % 64;
    const bar = Math.floor(k / 8);
    const beat = k % 8;
    const round = Math.floor(i / 64);
    const chord = s.chords[bar]!;
    const swell = 0.85 + 0.15 * Math.sin(i * 0.7);

    if (beat === 0) for (const c of chord) this.pad(this.hz(c, 0), t, e * 8.6);
    // The broken chord changes direction every other bar.
    const order = bar % 2 ? [2, 1, 0, 1, 2, 1, 0, 2] : [0, 1, 2, 1, 0, 2, 1, 2];
    const c = chord[order[beat]! % chord.length]!;
    this.pluck('arp', this.hz(c, 1), t, 0.5 * swell * (beat % 2 ? 0.7 : 1), 0.5);

    const b = s.bass[k];
    if (b !== null && b !== undefined) this.bass(this.hz(b, -1), t, e * 1.7);
    // Rest the tune every fourth time round, so it stays welcome.
    const m = s.tune[k];
    if (m !== null && m !== undefined && round % 4 !== 3) this.leadNote('tune', this.hz(m, 1), t, e * 2.4, swell);
    const a = s.answer[k];
    if (a !== null && a !== undefined && round % 2) this.leadNote('answer', this.hz(a, 1), t, e * 2, 0.7);
    this.drums(beat, bar, t, e);
  }

  private env(part: Part, t: number, peak: number, attack: number, dur: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.parts[part]);
    return g;
  }
  private osc(type: OscillatorType, f: number, t: number, dur: number, to: AudioNode, detune = 0): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = detune;
    o.connect(to);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  private pad(f: number, t: number, dur: number): void {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.075, t + dur * 0.35);
    g.gain.linearRampToValueAtTime(0, t + dur);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(1300, t + dur * 0.5);
    lp.frequency.linearRampToValueAtTime(500, t + dur);
    lp.connect(g).connect(this.parts.pad);
    for (const d of [-7, 6]) this.osc('sawtooth', f, t, dur, lp, d);
    this.osc('sine', f / 2, t, dur, lp);
  }
  /** Thumb piano: a sine with a short metallic edge. */
  private pluck(part: Part, f: number, t: number, vel: number, dur: number): void {
    const g = this.env(part, t, 0.34 * vel, 0.003, dur);
    this.osc('sine', f, t, dur, g);
    const edge = this.env(part, t, 0.09 * vel, 0.002, 0.09);
    this.osc('sine', f * 5.4, t, 0.1, edge);
  }
  private leadNote(part: Part, f: number, t: number, dur: number, vel: number): void {
    const { ctx } = this;
    if (this.score.lead === 'kalimba') {
      this.pluck(part, f, t, vel * 1.25, dur * 1.3);
      return this.pluck(part, f * 2, t, vel * 0.25, dur * 0.6);
    }
    if (this.score.lead === 'box') {
      // A steel comb: bright, thin and quickly gone.
      this.pluck(part, f * 2, t, vel * 0.8, dur * 1.9);
      this.osc('sine', f * 11.2, t, 0.06, this.env(part, t, 0.05 * vel, 0.001, 0.05));
      return;
    }
    if (this.score.lead === 'glass') {
      const g = this.env(part, t, 0.28 * vel, 0.02, dur * 2.2);
      const o = this.osc('sine', f, t, dur * 2.2, g);
      const d = ctx.createGain();
      d.gain.setValueAtTime(f * 1.1, t);
      d.gain.exponentialRampToValueAtTime(1, t + dur);
      d.connect(o.frequency);
      this.osc('sine', f * 3.01, t, dur * 2.2, d);
      return;
    }
    // A soft reed with a little late vibrato.
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.15 * vel, t + 0.035);
    g.gain.setTargetAtTime(0.09 * vel, t + 0.06, 0.1);
    g.gain.setTargetAtTime(0, t + dur * 0.75, 0.06);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2;
    lp.frequency.value = f * 3.2;
    lp.connect(g).connect(this.parts[part]);
    const o = this.osc('square', f, t, dur * 1.3, lp);
    const vib = ctx.createGain();
    vib.gain.setValueAtTime(0, t);
    vib.gain.linearRampToValueAtTime(f * 0.012, t + dur);
    vib.connect(o.frequency);
    this.osc('sine', 5.4, t, dur * 1.3, vib);
  }
  private bass(f: number, t: number, dur: number): void {
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(700, t);
    lp.frequency.exponentialRampToValueAtTime(190, t + dur * 0.7);
    lp.connect(this.env('bass', t, 0.4, 0.008, dur));
    this.osc('triangle', f, t, dur, lp);
    this.osc('sine', f, t, dur, lp);
  }
  private hit(f: number, to: number, t: number, dur: number, gain: number): void {
    const o = this.osc('sine', f, t, dur, this.env('drum', t, gain, 0.002, dur));
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.6);
  }
  private shake(t: number, gain: number, f: number, dur: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.Q.value = 1.4;
    hp.frequency.value = f;
    src.connect(hp).connect(this.env('drum', t, gain, 0.004, dur));
    src.start(t, Math.random() * 0.6, dur + 0.05);
  }
  private drums(beat: number, bar: number, t: number, e: number): void {
    const fill = bar === 7 && beat >= 5;
    if (this.score.drum === 'wood') {
      if (beat === 0 || beat === 4) this.hit(120, 48, t, 0.22, 0.5);
      if (beat === 2 || beat === 6 || fill) this.hit(fill ? 500 + beat * 90 : 780, 610, t, 0.06, 0.22);
      this.shake(t, beat % 2 ? 0.1 : 0.05, 6200, 0.05);
    } else if (this.score.drum === 'clay') {
      if (beat === 0 || beat === 3 || beat === 6) this.hit(beat ? 150 : 105, beat ? 90 : 50, t, 0.24, beat ? 0.32 : 0.52);
      if (beat === 4 || fill) this.shake(t, 0.34, 1900, 0.09);
      this.shake(t + e / 2, 0.05, 7200, 0.04);
      this.shake(t, 0.08, 7200, 0.04);
    } else if (this.score.drum === 'clock') {
      if (beat % 2 === 0) this.hit(beat % 4 ? 1500 : 2150, beat % 4 ? 1150 : 1600, t, 0.045, 0.3);
      if (beat === 0) this.hit(98, 46, t, 0.34, 0.44);
      if (beat === 4 && bar % 2) this.hit(98, 46, t, 0.24, 0.26);
      if (fill) this.shake(t, 0.12, 5200, 0.05);
    } else {
      if (beat === 0) this.hit(92, 42, t, 0.4, 0.42);
      if (beat === 5 || (bar % 2 && beat === 3)) this.hit(900 + bar * 60, 1500 + bar * 60, t, 0.06, 0.12);
      if (beat === 4) this.shake(t, 0.12, 3200, 0.16);
    }
  }
}
