// Render the music and effects offline in a real browser and measure them: node tools/audio.mjs <out-dir> [fern,kiln,glimmer,yester,fx]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
// A local Playwright if there is one, else the one installed for the machine.
const { chromium } = await import('playwright').catch(() => createRequire('/')('playwright'));
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:5199/');
await p.waitForFunction(() => window.game);
const run = (job) => p.evaluate(async (job) => {
  const { Sound } = await import('/src/audio/audio.ts');
  const sr = 44100;
  const ctx = new OfflineAudioContext(2, sr * job.sec, sr);
  const s = new Sound();
  s.setWorld(job.world ?? 'fern');
  s.attach(ctx);
  s.setVolumes({ music: job.event ? 0 : 0.7, sfx: 0.8 });
  s.setIntensity(job.level ?? 0);
  // Half a second in, once the volume controls have settled: at zero they are still fading up.
  if (job.event) ctx.suspend(0.5).then(() => { job.event.ui ? s.ui(job.event.ui, 1) : s.event(job.event); ctx.resume(); });
  else s.player.fill(job.sec);
  const buf = await ctx.startRendering();
  const L = buf.getChannelData(0), R = buf.getChannelData(1);
  let peak = 0, sum = 0, last = 0, clip = 0;
  for (let i = 0; i < L.length; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); peak = Math.max(peak, a); sum += L[i] * L[i]; if (a > 0.003) last = i; if (a > 0.99) clip++; }
  // Loudness over time, and how much energy sits in low, middle and high bands.
  const env = []; const w = Math.floor(L.length / 12);
  for (let k = 0; k < 12; k++) { let e = 0; for (let i = k * w; i < (k + 1) * w; i++) e += L[i] * L[i]; env.push(+Math.sqrt(e / w).toFixed(3)); }
  let lo = 0, a = 0, m = 0, bnd = [0, 0, 0];
  for (let i = 0; i < L.length; i++) { lo += (L[i] - lo) * 0.028; a += (L[i] - a) * 0.25; bnd[0] += lo * lo; bnd[1] += (a - lo) ** 2; bnd[2] += (L[i] - a) ** 2; }
  const t = bnd[0] + bnd[1] + bnd[2] || 1;
  let pcm;
  if (job.wav) { const o = new Int16Array(L.length); for (let i = 0; i < L.length; i++) o[i] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm = Array.from(new Uint8Array(o.buffer)); }
  return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / L.length).toFixed(3), secs: +(last / sr).toFixed(2), clip, env, bands: bnd.map((x) => Math.round((x / t) * 100)), pcm };
}, job);
const only = process.argv[3]?.split(',');
for (const world of ['fern', 'kiln', 'glimmer', 'yester'].filter((w) => !only || only.includes(w)))
  for (const level of [0.24, 0.6, 1]) {
    const r = await run({ world, level, sec: 40 });
    console.log(`music ${world} at ${level}: peak ${r.peak} rms ${r.rms} clipped ${r.clip} low/mid/high ${r.bands} | ${r.env.join(' ')}`);
  }
const at = { x: 0, y: 0, id: 1 };
if (!only || only.includes('fx')) for (const e of [{ kind: 'open' }, { kind: 'spawn' }, { kind: 'assign', job: 'bridger' }, { kind: 'plank', n: 4 }, { kind: 'plank', n: 12 }, { kind: 'dig' }, { kind: 'clink' }, { kind: 'launch' }, { kind: 'land', drop: 40 }, { kind: 'open-drift' }, { kind: 'splat' }, { kind: 'sink' }, { kind: 'pop' }, { kind: 'turnback' }, { kind: 'fade' }, { kind: 'sit' }, { kind: 'lamp' }, { kind: 'home', saved: 3 }, { kind: 'goal' }, { kind: 'over', won: true }, { kind: 'over', won: false }, { ui: 'pick' }, { ui: 'tick' }, { ui: 'no' }, { ui: 'medal' }]) {
  const r = await run({ event: { ...at, ...e }, sec: 4.5 });
  console.log(`fx ${JSON.stringify(e)}: peak ${r.peak} length ${(r.secs - 0.5).toFixed(2)}s clipped ${r.clip}`);
}
await b.close();
