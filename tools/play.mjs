// Play the game through its real interface, the way a person would: node tools/play.mjs [url] [basics,time,phone]
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
// A local Playwright if there is one, else the one installed for the machine.
const { chromium } = await import('playwright').catch(() => createRequire('/')('playwright'));
const url = process.argv[2] ?? 'http://127.0.0.1:5199/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const open = async (opts) => {
  const p = await (await browser.newContext(opts)).newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.goto(url);
  await p.waitForFunction(() => window.game);
  return p;
};
const step = async (name, f) => { await f(); console.log('ok  ', name); };
const where = (p, id) => p.evaluate((id) => { const g = window.game; const w = g.world.wicks[id]; return w && { ...g.view.toScreen(w.x, w.y - 6), state: w.state, lx: w.x, tick: g.world.tick }; }, id);

const basics = async () => {
  const p = await open({ viewport: { width: 1000, height: 640 } });
  await step('the title plays a demo by itself', async () => {
    const a = await p.evaluate(() => window.game.world.tick);
    await p.waitForTimeout(1200);
    assert(await p.evaluate(() => window.game.world.tick) > a);
  });
  await step('play starts the first unfinished level', async () => {
    await p.click('#t-play');
    assert.equal(await p.textContent('#lname'), 'First steps');
  });
  await step('sound starts on the first click', async () => assert.equal(await p.evaluate(() => window.game.sound.ctx?.state), 'running'));
  await step('pause with the space bar, then give an order while paused', async () => {
    await p.waitForFunction(() => window.game.world.wicks[0]?.state === 'walk' && window.game.world.wicks[0].x > 200, null, { timeout: 30000 });
    await p.keyboard.press('Space');
    assert(await p.evaluate(() => window.game.paused));
    const w = await where(p, 0);
    await p.mouse.move(w.x + 3, w.y + 2);
    await p.waitForFunction(() => window.game.hover !== null);
    assert.equal(await p.textContent('#tip'), 'Delver');
    assert(await p.evaluate(() => window.game.ghost.path.length > 10), 'preview is shown');
    await p.mouse.down();
    await p.mouse.up();
    assert.equal((await where(p, 0)).state, 'delve');
  });
  await step('run at four times speed and win with all four medals', async () => {
    await p.keyboard.press('Space');
    await p.keyboard.press('f');
    await p.keyboard.press('f');
    await p.waitForSelector('#results:not([hidden])', { timeout: 45000 });
    assert.equal(await p.locator('.goals .got').count(), 4);
  });
  await step('next level, then restart with R', async () => {
    await p.click('#r-next');
    assert.equal(await p.textContent('#lname'), 'Stepping up');
    await p.waitForFunction(() => window.game.world.tick > 60, null, { timeout: 30000 });
    await p.keyboard.press('r');
    assert(await p.evaluate(() => window.game.world.tick < 20));
  });
  await step('rewind by holding Z', async () => {
    await p.evaluate(() => { for (let i = 0; i < 300; i++) window.game.timeline.step(); });
    await p.keyboard.down('z');
    await p.waitForTimeout(900);
    await p.keyboard.up('z');
    const t = await p.evaluate(() => [window.game.world.tick, window.game.timeline.end, window.game.paused]);
    assert(t[0] < t[1] - 20, `rewound from ${t[1]} to ${t[0]}`);
    assert(t[2], 'stays paused');
  });
  await step('drag the time bar', async () => {
    const b = await p.locator('#track').boundingBox();
    await p.mouse.move(b.x + b.width * 0.3, b.y + b.height / 2);
    await p.mouse.down();
    await p.mouse.move(b.x + b.width * 0.1, b.y + b.height / 2, { steps: 4 });
    await p.mouse.up();
    const t = await p.evaluate(() => window.game.world.tick);
    assert(t > 30 && t < 90, `tick ${t}`);
  });
  await step('finish early takes two taps, and a lost run offers a rewind', async () => {
    await p.evaluate(() => { for (let i = 0; i < 200; i++) window.game.timeline.step(); });
    // Straight DOM clicks: software rendering is too slow for a two-tap window.
    await p.evaluate(() => document.querySelector('#b-finale').click());
    assert.equal(await p.evaluate(() => window.game.world.finale), 0);
    await p.evaluate(() => document.querySelector('#b-finale').click());
    await p.waitForSelector('#r-fix', { timeout: 30000 });
    await p.click('#r-fix');
    assert(await p.evaluate(() => window.game.paused && !window.game.world.over));
  });
  await step('menu, guide, settings and levels open and close', async () => {
    await p.keyboard.press('Escape');
    assert(await p.isVisible('#p-go'));
    await p.click('#p-guide');
    assert.equal(await p.locator('.guide div').count(), 13);
    await p.click('#g-ok');
    await p.keyboard.press('Escape');
    await p.click('#p-set');
    await p.fill('#s-music', '0.3');
    await p.click('#s-ok');
    await p.keyboard.press('Escape');
    await p.click('#p-levels');
    assert.equal(await p.locator('.level').count(), 24);
    assert.equal(await p.locator('.level.done').count(), 1);
  });
  await step('medals and settings survive a reload', async () => {
    await p.reload();
    await p.waitForFunction(() => window.game);
    await p.click('#t-levels');
    assert.equal(await p.locator('.level.done').count(), 1);
    await p.click('#l-back');
    await p.click('#t-set');
    assert.equal(await p.inputValue('#s-music'), '0.3');
    await p.click('#s-ok');
  });
  await step('toy box opens with every job', async () => {
    await p.click('#t-toy');
    assert.equal(await p.locator('.job').count(), 9);
  });
  await step('previews are quick enough to run while hovering', async () => {
    const ms = await p.evaluate(async () => {
      const { preview } = await import('/src/sim/preview.ts');
      const g = window.game;
      for (let i = 0; i < 1500; i++) g.timeline.step();
      const w = g.world.wicks.find((w) => w.state === 'walk');
      const t = performance.now();
      for (let i = 0; i < 50; i++) preview(g.world, w.id, 'bridger');
      return (performance.now() - t) / 50;
    });
    console.log(`      ${ms.toFixed(2)} ms each with ${await p.evaluate(() => window.game.world.out)} lanterns out`);
    assert(ms < 8);
  });
};

const time = async () => {
  const q = await open({ viewport: { width: 1000, height: 640 } });
  await step('turn back with T: the echo lights the dark and everyone gets home', async () => {
    await q.evaluate(() => window.ui.play('yester-3'));
    assert(await q.isVisible('#b-turn'));
    // Pause at the right moment inside the page: a slow frame must not overshoot it.
    await q.evaluate(() => { const g = window.game; const tick = g.tick; g.tick = function () { tick.call(this); if (!this.world.epoch && this.world.wicks[0]?.x === 252 && this.world.wicks[0].state === 'walk') { this.paused = true; this.acc = 0; } }; });
    await q.keyboard.press('f');
    await q.waitForFunction(() => window.game.paused && !window.game.view.glide, null, { timeout: 30000 });
    const w = await where(q, 0);
    await q.mouse.move(w.x, w.y);
    await q.waitForFunction(() => window.game.hover === 0);
    await q.mouse.down();
    await q.mouse.up();
    assert.equal((await where(q, 0)).state, 'beacon');
    await q.evaluate(() => delete window.game.tick);
    await q.keyboard.press('Space');
    await q.keyboard.press('f');
    await q.waitForFunction(() => window.game.world.tick > 720, null, { timeout: 30000 });
    assert.equal(await q.evaluate(() => window.game.world.saved), 0);
    await q.keyboard.press('t');
    const now = await q.evaluate(() => ({ turns: window.game.world.turns, out: window.game.world.out, rewound: window.game.rewound }));
    assert.deepEqual(now, { turns: 0, out: 0, rewound: false });
    await q.waitForSelector('#results:not([hidden])', { timeout: 45000 });
    assert.equal(await q.locator('.goals .got').count(), 4);
  });
  await step('start again leaves nothing of the old run, also after watching it', async () => {
    const now = () => q.evaluate(() => { const g = window.game; return { mode: g.mode, orders: g.timeline.commands.length, marks: document.querySelectorAll('#marks > *').length, delvers: g.world.jobs.delver, dug: g.world.terrain.get(222, 150) === 0, early: g.world.tick < 60 }; });
    const fresh = { mode: 'play', orders: 0, marks: 0, delvers: 3, dug: false, early: true };
    const run = async () => {
      await q.evaluate(() => window.ui.play('fern-1'));
      await q.evaluate(() => { const g = window.game; while (!(g.world.wicks[0]?.x >= 220)) g.timeline.step(); g.issue({ kind: 'assign', id: 0, job: 'delver' }); for (let i = 0; i < 90; i++) g.timeline.step(); });
      await q.waitForFunction(() => document.querySelectorAll('#marks > *').length === 1);
      assert.equal((await now()).dug, true);
    };
    const finish = async () => { await q.evaluate(() => { const g = window.game; while (!g.world.over) g.timeline.step(); }); await q.waitForSelector('#results:not([hidden])', { timeout: 20000 }); };
    // A few frames, so that a mark which comes back would be seen.
    const settled = async () => { await q.evaluate(() => new Promise((ok) => { let n = 4; const f = () => (n-- ? requestAnimationFrame(f) : ok()); f(); })); return now(); };
    await run();
    await q.click('#b-restart');
    assert.deepEqual(await settled(), fresh);
    await run();
    await q.keyboard.press('r');
    assert.deepEqual(await settled(), fresh);
    await run();
    await q.keyboard.press('Escape');
    await q.click('#p-again');
    assert.deepEqual(await settled(), fresh);
    await run();
    await finish();
    await q.click('#r-again');
    assert.deepEqual(await settled(), fresh);
    await run();
    await finish();
    await q.click('#r-watch');
    await q.waitForFunction(() => window.game.mode === 'watch' && window.game.world.tick > 5);
    await q.click('#b-restart');
    assert.deepEqual(await settled(), fresh);
  });
  await step('a run with a rewind in it wins every medal but one', async () => {
    await q.evaluate(() => window.ui.play('fern-1'));
    await q.evaluate(() => { const g = window.game; for (let i = 0; i < 200; i++) g.timeline.step(); g.seek(150); });
    await q.evaluate(() => { const g = window.game; while (!(g.world.wicks[0].x >= 220)) g.timeline.step(); g.issue({ kind: 'assign', id: 0, job: 'delver' }); g.speed = 4; g.paused = false; });
    await q.waitForSelector('#results:not([hidden])', { timeout: 45000 });
    assert.equal(await q.locator('.goals .got').count(), 3);
    assert.match(await q.textContent('.goals li:not(.got)'), /rewinding/);
  });
  await step('a bounce into the dark lights four cold lamps, and rewinding puts them out', async () => {
    await q.evaluate(() => window.ui.play('yester-7'));
    await q.evaluate(() => { const g = window.game; while (g.world.wicks[0]?.x !== 204) g.timeline.step(); g.paused = true; });
    await q.waitForFunction(() => !window.game.view.glide);
    const w = await where(q, 0);
    await q.mouse.move(w.x, w.y);
    await q.waitForFunction(() => window.game.hover === 0);
    await q.mouse.down();
    await q.mouse.up();
    assert.equal((await where(q, 0)).state, 'bouncer');
    const at = await q.evaluate(() => window.game.world.tick);
    const lit = () => q.evaluate(() => window.game.world.burning.filter(Boolean).length);
    assert.equal(await lit(), 0);
    await q.evaluate(() => { const g = window.game; for (let i = 0; i < 340; i++) g.timeline.step(); });
    assert.equal(await lit(), 4);
    await q.evaluate((t) => window.game.seek(t), at);
    assert.equal(await lit(), 0);
    await q.evaluate(() => { const g = window.game; g.speed = 4; g.paused = false; });
    await q.waitForSelector('#results:not([hidden])', { timeout: 45000 });
    assert.equal(await q.locator('.goals .got').count(), 3);
  });
  await step('when everyone is lost, the level waits for a turn back', async () => {
    await q.evaluate(() => window.ui.play('yester-5'));
    await q.evaluate(() => { const g = window.game; while (g.world.wicks.length < 12) g.timeline.step(); for (const w of g.world.wicks) w.state = 'gone'; g.world.lost = 12; });
    await q.waitForSelector('#b-turn.call', { timeout: 20000 });
    assert.match(await q.textContent('#say'), /Turn back/);
    // It pulses to draw the eye, which the tool takes for a moving target.
    await q.click('#b-turn', { force: true });
    assert.equal(await q.evaluate(() => window.game.world.lost), 0);
  });
};

const phone = async () => {
  const m = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await step('touch: tap a job, tap a lantern', async () => {
    await m.tap('#t-play');
    await m.waitForFunction(() => window.game.world.wicks[0]?.state === 'walk' && !window.game.view.glide, null, { timeout: 30000 });
    await m.tap('#b-pause');
    await m.tap('.job');
    const w = await where(m, 0);
    await m.touchscreen.tap(w.x + 8, w.y - 6);
    await m.waitForTimeout(100);
    assert.equal((await where(m, 0)).state, 'delve');
  });
  await step('nothing spills sideways on a phone', async () => assert(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth)));
};

// The groups don't depend on each other, so they run side by side.
const groups = { basics, time, phone };
await Promise.all((process.argv[3]?.split(',') ?? Object.keys(groups)).map((g) => groups[g]()));
assert.deepEqual(errors, []);
console.log('no page errors');
await browser.close();
