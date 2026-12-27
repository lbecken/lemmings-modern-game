/** Play every level's solution, report the result and write a picture of the run to shots/. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { LEVELS } from '../src/levels';
import { SOLUTIONS } from '../src/levels/solutions';
import { buildTerrain } from '../src/sim/raster';
import { Player } from '../src/sim/script';
import { Timeline } from '../src/sim/timeline';
import { World } from '../src/sim/world';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function png(w: number, h: number, rgb: Uint8Array): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (w * 3 + 1) + 1);
  const chunk = (type: string, data: Buffer) => {
    const b = Buffer.concat([Buffer.from(type), data]);
    let c = 0xffffffff;
    for (const v of b) c = crcTable[(c ^ v) & 255]! ^ (c >>> 8);
    const out = Buffer.alloc(b.length + 8);
    out.writeUInt32BE(data.length, 0);
    b.copy(out, 4);
    out.writeUInt32BE((c ^ 0xffffffff) >>> 0, b.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const MATS = [[24, 28, 36], [120, 96, 70], [60, 60, 72], [220, 190, 120], [90, 170, 200]];
mkdirSync('shots', { recursive: true });
const only = process.argv[2];
for (const def of LEVELS) {
  if (only && def.id !== only) continue;
  const [w, h] = def.size;
  const tl = new Timeline(new World(def));
  const p = new Player(SOLUTIONS[def.id] ?? []);
  const trail: [number, number, number][] = [];
  const log: string[] = [];
  while (!tl.world.over && tl.tick < 6000) {
    const n = tl.commands.length;
    p.act(tl);
    for (const c of tl.commands.slice(n)) log.push(JSON.stringify(c));
    for (const e of tl.step()) if (['splat', 'sink', 'lost', 'clink', 'home'].includes(e.kind) && 'id' in e && (e.kind !== 'home' || e.id < 2)) log.push(`${tl.tick}:${e.kind}#${e.id}@${e.x},${e.y}`);
    for (const c of tl.world.wicks) if (c.id < 4 && c.state !== 'gone') trail.push([c.x, c.y - 4, c.id]);
  }
  const W = tl.world;
  const idle = new Timeline(new World(def));
  while (!idle.world.over && idle.tick < 4000) idle.step();
  console.log(`${W.saved >= def.best && p.done ? 'ok  ' : 'FAIL'} ${def.id.padEnd(10)} saved ${W.saved}/${def.count} need ${def.need} best ${def.best} used ${W.used} par ${def.par} ticks ${W.tick}${W.over ? '' : ' (never ended)'} cues ${p.done} | idle saves ${idle.world.saved}`);
  if (only || W.saved < def.best || !p.done) console.log('   ' + log.join('\n   '));
  const rgb = new Uint8Array(w * h * 3);
  const before = buildTerrain(def);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const m = W.terrain.get(x, y) || (before.get(x, y) ? 5 : 0);
      rgb.set(m === 5 ? [58, 48, 42] : MATS[m]!, (y * w + x) * 3);
    }
  const dot = (x: number, y: number, c: number[], r = 0) => {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (x + i >= 0 && x + i < w && y + j >= 0 && y + j < h) rgb.set(c, ((y + j) * w + x + i) * 3);
  };
  for (const [x, y, id] of trail) dot(x, y, [[255, 90, 90], [90, 255, 120], [120, 150, 255], [255, 255, 90]][id]!);
  for (const e of def.hatches) dot(e.x, e.y, [255, 160, 0], 4);
  for (const e of def.hearths) dot(e.x, e.y - 4, [255, 255, 255], 4);
  for (const r of def.water ?? []) for (let x = r.x; x < r.x + r.w; x++) dot(x, r.y, [60, 140, 255]);
  writeFileSync(`shots/${def.id}.png`, png(w, h, rgb));
}
