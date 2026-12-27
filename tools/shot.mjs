// Drive the dev build in a real browser and save pictures: node tools/shot.mjs <out-dir> <scene...>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
// A local Playwright if there is one, else the one installed for the machine.
const { chromium } = await import('playwright').catch(() => createRequire('/')('playwright'));
const [out, ...want] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
async function page(w, h, touch = false) {
  const p = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: Number(process.env.DPR ?? 1), hasTouch: touch, isMobile: touch })).newPage();
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
  p.on('pageerror', (e) => errors.push(String(e.stack)));
  await p.goto('http://127.0.0.1:5199/');
  await p.waitForFunction(() => window.game);
  return p;
}
// Play a level's own solution up to a tick, quickly, through the real game object.
const scene = async (p, id, tick) => p.evaluate(async ([id, tick]) => {
  const { SOLUTIONS } = await import('/src/levels/solutions.ts');
  const { Player } = await import('/src/sim/script.ts');
  window.ui.play(id);
  const g = window.game;
  const pl = new Player(SOLUTIONS[id] ?? []);
  while (g.timeline.tick < tick && !g.world.over) {
    pl.act(g.timeline);
    g.world.events.forEach((e) => g.stage.event(e));
    g.world.events = [];
    g.timeline.step().forEach((e) => g.stage.event(e));
    g.stage.update(1 / 30);
  }
  g.stage.dawn = Math.min(1, g.world.saved / g.def.need) * 0.75;
  g.view.glide = undefined;
  const o = g.world.wicks.filter((w) => w.state !== 'gone');
  if (o.length) g.view.x = o.reduce((s, w) => s + w.x, 0) / o.length;
}, [id, tick]);

for (const s of want) {
  const [id, tick, size0] = s.split('@');
  const size = /^\d+x\d+/.test(size0 ?? '') ? size0 : undefined;
  const [w, h] = (size ?? '1280x720').split('x').map(parseFloat);
  const p = await page(w, h, w < 600);
  if (id === 'title') await p.waitForTimeout(Number(tick) || 3000);
  else if (id === 'levels') await p.evaluate(() => window.ui.levels());
  else if (id === 'guide') await p.click('#t-guide');
  else if (id === 'settings') await p.click('#t-set');
  else {
    await scene(p, id, Number(tick));
    await p.waitForTimeout(500);
  }
  if (s.includes('hover')) {
    // Pause and hover the lantern nearest the front, to see an order's preview.
    const at = await p.evaluate(() => { const g = window.game; g.paused = true; const w = g.world.wicks.filter((w) => w.state === 'walk').sort((a, b) => b.x * b.dir - a.x * a.dir)[0]; g.view.x = w.x + 30; g.view.auto = false; g.view.update(0, null); return g.view.toScreen(w.x, w.y - 6); });
    await p.mouse.move(at.x, at.y);
    await p.waitForTimeout(500);
  }
  if (s.includes('end')) await p.waitForSelector('#results:not([hidden])', { timeout: 60000 }).then(() => p.waitForTimeout(1200));
  if (s.includes('scroll')) await p.evaluate(() => document.querySelector('#levels').scrollTo(0, 420));
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/${s.replaceAll('@', '-')}.png` });
  await p.context().close();
}
console.log([...new Set(errors)].join('\n') || 'no console errors');
await browser.close();
