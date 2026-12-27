import { GAME } from '../config';
import type { Game, Result } from '../game/game';
import { MEDALS, type Settings, save } from '../game/save';
import { LEVELS, TOYBOX } from '../levels';
import { JOB_COLOR, PLAIN } from '../render/palette';
import { portrait } from '../render/wickArt';
import { TPS } from '../sim/constants';
import { JOBS, type Job, type WorldId } from '../sim/types';
import { isActive } from '../sim/world';
import { ICON, JOB_ICON, JOB_INFO } from './icons';

const WORLDS: Record<WorldId, { name: string; text: string; bg: string; ink: string }> = {
  fern: { name: 'Fernhollow', text: 'Damp, green and full of ledges. One new job at a time.', bg: '#4a9d88', ink: '#0c2c2c' },
  kiln: { name: 'Kiln Canyon', text: 'Hot air, long drops and a lantern you can jump on.', bg: '#f0876a', ink: '#3c1437' },
  glimmer: { name: 'Glimmerdeep', text: 'Ground that is only there while somebody shines on it.', bg: '#9180dd', ink: '#1c1547' },
  yester: { name: 'Yesterlight', text: 'Time can be turned back, and old light still shines.', bg: '#6c9bd0', ink: '#14233f' },
};

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const medalsHtml = (m: number) => `<div class="medals" aria-label="${MEDALS.filter((b) => m & b).length} of ${MEDALS.length} medals">${MEDALS.map((b) => `<i class="${m & b ? 'got' : ''}"></i>`).join('')}</div>`;

export class UI {
  private jobEls = new Map<Job, HTMLButtonElement>();
  private pips: HTMLElement[] = [];
  private back: 'title' | 'levels' | 'game' = 'title';
  private sayUntil = 0;
  private marks = '';
  private heroAt = 0;
  private hero: 'home' | 'shrug' = 'home';
  /** Lanterns home at the last look, when that changed, and whether we have offered help since. */
  private quiet = { saved: 0, since: 0, told: false };
  /** Things that are said once per level. */
  private told = new Set<string>();

  constructor(private game: Game) {
    this.build();
    game.on.loaded = () => this.loaded();
    game.on.jobChanged = () => this.drawJobs();
    game.on.finished = (r) => this.results(r);
    game.on.frame = () => this.frame();
  }

  private build(): void {
    document.title = GAME.title;
    const root = $('app');
    const btn = (id: string, icon: string, label: string) => `<button class="round" id="${id}" aria-label="${label}" title="${label}">${icon}</button>`;
    root.insertAdjacentHTML(
      'beforeend',
      `<div id="hud" hidden>
        <div class="top">
          <div class="name">${btn('b-menu', ICON.menu, 'Menu (Esc)')}<h2 id="lname"></h2></div>
          <div class="count sheet"><div class="pips" id="pips"></div><span id="tally" role="status"></span></div>
          <div class="tools">${btn('b-rush', ICON.rush, 'Release them faster')}${btn('b-finale', ICON.finale, 'Finish: pop everyone who is left')}${btn('b-speed', '<b>1×</b>', 'Speed (F)')}${btn('b-restart', ICON.restart, 'Start again (R)')}</div>
        </div>
        <p class="say sheet off" id="say"></p>
        <div class="fill"></div>
        <div class="dock">
          <div class="time">${btn('b-rewind', ICON.rewind, 'Hold to rewind (Z)')}
            <div class="track" id="track" role="slider" tabindex="0" aria-label="Time" aria-valuemin="0"><div class="past"></div><div id="marks"></div><div class="knob"></div></div>
            ${btn('b-pause', ICON.pause, 'Pause (Space)')}</div>
          <div class="orders"><div class="jobs" id="jobs"></div><button class="turn" id="b-turn" title="Turn back (T): everyone starts over, the ground stays as it is" hidden>${ICON.turn}<b></b><span>Turn back</span></button></div>
        </div>
      </div>
      <div id="tip" hidden></div>
      <div class="view" id="title"><div><h1>${GAME.title}</h1><p>${GAME.tagline}</p></div>
        <div class="row" id="t-buttons"><button class="big hot" id="t-play">Play</button><button class="big" id="t-levels">Levels</button><button class="big" id="t-toy">Toy box</button><button class="big" id="t-guide">How to play</button><button class="big" id="t-set">Settings</button></div></div>
      <div class="view" id="levels" hidden></div>
      <div class="view veil" id="results" hidden></div>
      <div class="view veil" id="panel" hidden></div>`,
    );

    const g = this.game;
    const click = (id: string, f: () => void) => $(id).addEventListener('click', () => { g.sound.unlock(); f(); });
    click('t-play', () => this.play((LEVELS.find((l) => !((save.data.medals[l.id] ?? 0) & 1)) ?? LEVELS[0]!).id));
    click('t-levels', () => this.levels());
    click('t-toy', () => this.play(TOYBOX.id));
    click('t-guide', () => this.guide());
    click('t-set', () => this.settings());
    click('b-menu', () => this.menu());
    click('b-pause', () => g.togglePause());
    click('b-speed', () => g.cycleSpeed());
    click('b-restart', () => { g.sound.ui('back'); g.restart(); });
    click('b-rush', () => { g.issue({ kind: 'rush', on: !g.world.rush }); g.sound.ui('tick'); });
    click('b-turn', () => g.turnBack());
    let armed = 0;
    click('b-finale', () => {
      // Two taps, so nobody ends a run by accident.
      if (performance.now() - armed < 3500) { armed = 0; g.paused = false; g.issue({ kind: 'finale' }); return; }
      armed = performance.now();
      g.sound.ui('no');
      this.say(`Tap again to pop every ${GAME.one} that is still out.`, 3500);
    });
    const rw = $('b-rewind');
    rw.addEventListener('pointerdown', (e) => { rw.setPointerCapture(e.pointerId); g.sound.unlock(); g.holdRewind(true); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) rw.addEventListener(t, () => g.holdRewind(false));
    rw.addEventListener('keydown', (e) => { if (e.key === 'Enter') g.seek(g.timeline.tick - TPS * 2); });

    const track = $('track');
    const seek = (e: PointerEvent) => {
      const r = track.getBoundingClientRect();
      g.paused = true;
      g.seek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * this.span);
    };
    track.addEventListener('pointerdown', (e) => { track.setPointerCapture(e.pointerId); seek(e); });
    track.addEventListener('pointermove', (e) => { if (track.hasPointerCapture(e.pointerId)) seek(e); });
    track.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -TPS, ArrowRight: TPS }[e.key];
      if (!d) return;
      e.preventDefault();
      e.stopPropagation();
      g.paused = true;
      g.seek(g.timeline.tick + d);
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden && g.mode === 'play') g.paused = true; });
    new ResizeObserver(() => this.layout()).observe(root);
    this.layout();
  }

  /** The timeline covers the run so far, and never less than twenty seconds. */
  private get span(): number {
    return Math.max(this.game.timeline.end, TPS * 20, ...this.game.world.echoEnds);
  }
  private layout(): void {
    const dock = document.querySelector<HTMLElement>('.dock')!;
    const c = this.game.canvas;
    this.game.view.resize(c.clientWidth, c.clientHeight, $('hud').hidden ? (c.clientWidth < 700 ? $('t-buttons').offsetHeight + 60 : 40) : dock.offsetHeight - 14);
  }

  // ---- Views ----

  private show(id: 'title' | 'levels' | 'game'): void {
    this.back = id;
    $('title').hidden = id !== 'title';
    $('levels').hidden = id !== 'levels';
    $('hud').hidden = id !== 'game';
    $('results').hidden = $('panel').hidden = true;
    this.game.held = id === 'levels';
  }
  title(): void {
    this.show('title');
    this.game.nextDemo();
    this.layout();
  }
  play(id: string): void {
    this.show('game');
    this.layout();
    this.game.load(id, 'play');
  }

  levels(): void {
    this.show('levels');
    const total = Object.values(save.data.medals).reduce((n, m) => n + MEDALS.filter((b) => m & b).length, 0);
    const el = $('levels');
    el.innerHTML =
      `<header><button class="round" id="l-back" aria-label="Back to the title">${ICON.rewind}</button><h2>Levels</h2><span>${total} of ${LEVELS.length * MEDALS.length} medals</span></header>` +
      (Object.keys(WORLDS) as WorldId[]).map((w) => {
        const d = WORLDS[w];
        const list = LEVELS.filter((l) => l.world === w).map((l) => {
          const m = save.data.medals[l.id] ?? 0;
          return `<button class="level ${m & 1 ? 'done' : ''}" data-id="${l.id}"><div class="lamp">${LEVELS.indexOf(l) + 1}</div><span>${l.name}</span>${medalsHtml(m)}</button>`;
        });
        return `<section class="world" style="--w-bg:${d.bg};--w-ink:${d.ink}"><h3>${d.name}</h3><p>${d.text}</p><div class="string">${list.join('')}</div></section>`;
      }).join('');
    el.scrollTop = 0;
    $('l-back').onclick = () => { this.game.sound.ui('back'); this.title(); };
    el.querySelectorAll<HTMLButtonElement>('.level').forEach((b) => (b.onclick = () => this.play(b.dataset.id!)));
  }

  private loaded(): void {
    const { game } = this;
    if (game.mode === 'demo') return;
    $('results').hidden = true;
    $('lname').textContent = game.def.name;
    $('pips').innerHTML = Array.from({ length: game.def.count }, (_, i) => `<i class="${i + 1 === game.def.need && game.def.need < game.def.count ? 'goal' : ''}"></i>`).join('');
    $('pips').hidden = game.def.count > 20;
    this.pips = [...$('pips').children] as HTMLElement[];
    // Clear the bar itself too. Emptying only the note of what is on it leaves the old marks standing.
    $('marks').innerHTML = this.marks = '';
    this.told.clear();
    const jobs = $('jobs');
    jobs.innerHTML = '';
    this.jobEls.clear();
    game.available.forEach((j, i) => {
      const b = document.createElement('button');
      b.className = 'job';
      b.style.setProperty('--c', JOB_COLOR[j]);
      b.title = `${JOB_INFO[j].name}: ${JOB_INFO[j].text}`;
      b.innerHTML = `${JOB_ICON[j]}<b></b><kbd>${i + 1}</kbd>`;
      b.onclick = () => { game.sound.unlock(); game.selectJob(j); this.say(`<strong>${JOB_INFO[j].name}.</strong> ${JOB_INFO[j].text}`, 3600); };
      jobs.append(b);
      this.jobEls.set(j, b);
    });
    this.drawJobs();
    this.layout();
    this.say(game.mode === 'watch' ? 'Watching your run.' : game.def.hint, game.mode === 'watch' ? 2500 : 9000);
  }

  private drawJobs(): void {
    for (const [j, b] of this.jobEls) {
      const n = this.game.world.jobs[j];
      b.querySelector('b')!.textContent = n > 90 ? '∞' : String(n);
      b.classList.toggle('on', j === this.game.job);
      b.classList.toggle('none', n <= 0);
      b.setAttribute('aria-label', `${JOB_INFO[j].name}, ${n} left`);
      b.setAttribute('aria-pressed', String(j === this.game.job));
    }
    const { world, def, mode } = this.game;
    const turn = $<HTMLButtonElement>('b-turn');
    turn.hidden = !def.turns;
    turn.querySelector('b')!.textContent = String(world.turns);
    turn.disabled = world.turns <= 0 || mode !== 'play';
    turn.classList.toggle('call', world.stranded);
    turn.setAttribute('aria-label', `Turn back, ${world.turns} left`);
  }
  private once(key: string, html: string, ms: number): void {
    if (this.told.has(key)) return;
    this.told.add(key);
    this.say(html, ms);
  }
  private say(html: string, ms: number): void {
    const el = $('say');
    el.innerHTML = html;
    el.classList.remove('off');
    this.sayUntil = performance.now() + ms;
  }

  private frame(): void {
    const { game } = this;
    this.drawHero();
    if (game.mode === 'demo' || $('hud').hidden) {
      $('tip').hidden = true;
      return;
    }
    const w = game.world;
    this.drawJobs();
    if (performance.now() > this.sayUntil) $('say').classList.add('off');

    if (game.mode === 'play') {
      if (w.stranded) this.once(`stranded ${w.turns}`, w.out ? 'Only your light is left out there. <strong>Turn back</strong> and it becomes an echo, or tap it to send it on.' : `Nobody is left out there. <strong>Turn back</strong> and they all start over. What you ${game.def.lamps ? 'dug, built and lit' : 'dug and built'} stays.`, 9000);
      if (w.wicks.some((c) => c.state === 'wait')) this.once('dark', 'Caught in the dark. They sit and wait until a bright light reaches them.', 5000);
      if (game.rewound && !((save.data.medals[game.def.id] ?? 0) & 8) && game.def !== TOYBOX) this.once('rewound', 'Rewinding is always allowed. One medal is for winning without it.', 4000);
    }

    // Nothing has happened for a while: say what can be done about it.
    if (w.saved !== this.quiet.saved || w.tick < this.quiet.since) this.quiet = { saved: w.saved, since: w.tick, told: false };
    if (!this.quiet.told && game.def !== TOYBOX && w.spawned >= game.def.count && !w.over && !w.stranded && w.tick - Math.max(this.quiet.since, game.timeline.commands.at(-1)?.t ?? 0) > TPS * (w.won ? 20 : 40)) {
      this.quiet.told = true;
      this.say(w.won ? 'You have enough home. The firework button ends the level.' : 'Going round in circles? Rewind and try an earlier order, or start again.', 7000);
    }

    // One pip per lantern: home first, then out, waiting and lost.
    const lost = w.lost;
    const out = w.wicks.filter(isActive).length;
    this.pips.forEach((p, i) => {
      const n = this.pips.length;
      const c = i < w.saved ? 'home' : i < w.saved + out ? 'out' : i >= n - lost ? 'lost' : '';
      const keep = p.classList.contains('goal') ? 'goal ' : '';
      if (p.className !== keep + c) p.className = keep + c;
    });
    const tally = `<strong>${w.saved}</strong> home${game.def === TOYBOX ? '' : `, ${game.def.need} needed`}`;
    if ($('tally').innerHTML !== tally) $('tally').innerHTML = tally;

    $('b-pause').innerHTML = game.paused ? ICON.play : ICON.pause;
    $('b-pause').classList.toggle('on', game.paused);
    $('b-speed').innerHTML = `<b>${game.speed}×</b>`;
    $('b-speed').classList.toggle('on', game.speed > 1);
    $('b-rush').classList.toggle('on', w.rush);
    $('b-rush').hidden = w.spawned >= game.def.count || game.mode !== 'play';
    $('b-finale').hidden = game.mode !== 'play';

    const span = this.span;
    const track = $('track');
    const at = (t: number) => `${Math.min(100, (t / span) * 100)}%`;
    (track.querySelector('.past') as HTMLElement).style.width = at(w.tick);
    (track.querySelector('.knob') as HTMLElement).style.left = at(w.tick);
    track.setAttribute('aria-valuemax', String(Math.round(span / TPS)));
    track.setAttribute('aria-valuenow', String(Math.round(w.tick / TPS)));
    const marks =
      w.echoEnds.map((t) => `<div class="echo" style="left:${at(w.epoch)};width:${at(t - w.epoch)}"></div>`).join('') +
      game.timeline.commands.map((c) => `<div class="mark ${c.kind === 'turnback' ? 'again' : ''}" style="left:${at(c.t)};background:${c.kind === 'assign' ? JOB_COLOR[c.job] : '#fff'}"></div>`).join('');
    if (marks !== this.marks) $('marks').innerHTML = this.marks = marks;

    const tip = $('tip');
    const h = game.hover === null ? undefined : w.wicks[game.hover];
    tip.hidden = !h;
    if (h) {
      const s = game.view.toScreen(h.x, h.y - 23);
      const text = game.isRecall(h) ? 'Call back' : !game.job ? '' : w.jobs[game.job] <= 0 ? `No ${JOB_INFO[game.job].name.toLowerCase()}s left` : w.canAssign(h, game.job) ? JOB_INFO[game.job].name : 'Busy';
      if (tip.textContent !== text) tip.textContent = text;
      tip.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px) translate(-50%, -100%)`;
    }
  }

  // ---- Dialogs ----

  private results(r: Result): void {
    const { game } = this;
    const { def } = game;
    const i = LEVELS.indexOf(def);
    const next = i >= 0 ? LEVELS[i + 1] : undefined;
    const toy = def === TOYBOX;
    this.hero = r.won ? 'home' : 'shrug';
    const goal = (bit: number, text: string) => `<li class="${r.medals & bit ? 'got' : ''} ${r.fresh & bit ? 'new' : ''}"><i></i><span>${text}</span></li>`;
    const head = !r.won ? 'Still too dark' : r.saved === def.count ? 'Everyone is home' : 'The light is back';
    const text = r.won ? `${r.saved} of ${def.count} got home with ${r.used} ${r.used === 1 ? 'order' : 'orders'}.` : `${r.saved} got home and ${def.need} were needed. You can rewind to your last order and change it.`;
    $('results').innerHTML = `<div class="card sheet" role="dialog" aria-label="${head}"><canvas id="hero" width="240" height="240"></canvas><h2>${head}</h2><p>${text}</p>
      ${toy ? '' : `<ul class="goals">${goal(1, `Get ${def.need} home`)}${goal(2, def.best === def.count ? 'Get everyone home' : `Get ${def.best} home, as many as we know how`)}${goal(4, `Win with ${def.par} ${def.par === 1 ? 'order' : 'orders'} or fewer`)}${goal(8, 'Win without rewinding')}</ul>`}
      <div class="row">${r.won && next ? '<button class="big hot" id="r-next">Next level</button>' : ''}${r.won ? '' : '<button class="big hot" id="r-fix">Rewind and fix it</button>'}<button class="big" id="r-again">Try again</button><button class="big" id="r-watch">Watch it</button><button class="big" id="r-levels">Levels</button></div></div>`;
    $('results').hidden = false;
    MEDALS.filter((b) => r.fresh & b).forEach((_, n) => setTimeout(() => game.sound.ui('medal', n), 700 + n * 180));
    const on = (id: string, f: () => void) => { const b = document.getElementById(id); if (b) b.onclick = f; };
    on('r-next', () => this.play(next!.id));
    on('r-fix', () => { $('results').hidden = true; game.mode = 'play'; game.rewindToFix(); this.say('Paused just before your last order. A new order replaces what came after.', 5000); });
    on('r-again', () => this.play(def.id));
    on('r-watch', () => { $('results').hidden = true; game.watch(); });
    on('r-levels', () => this.levels());
    ($('results').querySelector('.hot, .big') as HTMLElement).focus({ preventScroll: true });
  }
  private drawHero(): void {
    const c = document.getElementById('hero') as HTMLCanvasElement | null;
    if (!c || $('results').hidden || performance.now() - this.heroAt < 60) return;
    this.heroAt = performance.now();
    const k = save.data.settings.calm ? 0.25 : (performance.now() / (this.hero === 'home' ? 700 : 1600)) % 1;
    portrait(c, this.hero, k, PLAIN);
  }

  /** Escape: closes what is open, or opens the pause menu. */
  menu(): void {
    if (!$('panel').hidden) return this.close();
    if (!$('levels').hidden) return this.title();
    if (this.back !== 'game' || !$('results').hidden) return;
    this.panel('Paused', `<div class="row"><button class="big hot" id="p-go">Carry on</button><button class="big" id="p-again">Start again</button><button class="big" id="p-levels">Levels</button><button class="big" id="p-guide">How to play</button><button class="big" id="p-set">Settings</button><button class="big" id="p-title">Title</button></div>`);
    $('p-go').onclick = () => this.close();
    $('p-again').onclick = () => { this.close(); this.game.restart(); };
    $('p-levels').onclick = () => this.levels();
    $('p-guide').onclick = () => this.guide();
    $('p-set').onclick = () => this.settings();
    $('p-title').onclick = () => this.title();
  }
  private panel(title: string, html: string): void {
    this.game.held = true;
    this.game.sound.ui('tick');
    const p = $('panel');
    p.innerHTML = `<div class="card sheet" role="dialog" aria-label="${title}"><h2>${title}</h2>${html}</div>`;
    p.hidden = false;
    p.onclick = (e) => { if (e.target === p) this.close(); };
    p.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true });
  }
  private close(): void {
    $('panel').hidden = true;
    this.game.held = false;
    this.game.sound.ui('back');
  }

  private guide(): void {
    this.panel(
      'How to play',
      `<p>The ${GAME.many} walk forwards until something turns them round. Pick a job, then tap a ${GAME.one}. Get enough of them to the big paper house.</p>
      <div class="guide">${JOBS.map((j) => `<div style="--c:${JOB_COLOR[j]}"><i>${JOB_ICON[j]}</i><p><strong>${JOB_INFO[j].name}.</strong> ${JOB_INFO[j].text}</p></div>`).join('')}
      <div style="--c:#cfe4fb"><i>${ICON.turn}</i><p><strong>Turn back.</strong> A move, only in some levels. Everyone starts over from the hatch, but what you dug, built and lit stays. An echo of the last run plays beside you: it touches nothing, and its beacons still shine.</p></div>
      <div style="--c:#fff3da"><i>${ICON.rewind}</i><p><strong>Rewind.</strong> An undo, in every level. It takes your orders back as well. One medal is for winning without it.</p></div>
      <div style="--c:#7f86b8"><i>${ICON.dark}</i><p><strong>The dark.</strong> Nobody walks into it. A bright light, from a beacon, a lamp or an echo, opens the way. Anyone at work carries on regardless.</p></div>
      <div style="--c:#ffd98a"><i>${ICON.lamp}</i><p><strong>Cold lamps.</strong> The first to touch one lights it, even by falling past. It burns for good, also after turning back.</p></div></div>
      <p class="keys"><b>1 to 9</b> jobs, <b>Space</b> pause, <b>Z</b> rewind, <b>T</b> turn back, <b>F</b> speed, <b>R</b> start again, <b>, and .</b> one step back or forward, <b>wheel</b> zoom, <b>drag</b> look around. You can give orders while paused.</p>
      <div class="row"><button class="big hot" id="g-ok">Got it</button></div>`,
    );
    $('g-ok').onclick = () => this.close();
  }

  private settings(): void {
    const s = save.data.settings;
    const range = (k: 'music' | 'sfx', label: string) => `<label for="s-${k}">${label}</label><input type="range" id="s-${k}" min="0" max="1" step="0.05" value="${s[k]}">`;
    const check = (k: 'previews' | 'follow' | 'calm', label: string, small: string) => `<label for="s-${k}">${label}<small>${small}</small></label><input type="checkbox" id="s-${k}" ${s[k] ? 'checked' : ''}>`;
    this.panel(
      'Settings',
      `<div class="set">${range('music', 'Music')}${range('sfx', 'Effects')}
      ${check('previews', 'Show what an order will do', 'A dotted trail before you commit')}
      ${check('follow', 'Follow the crowd', 'The view keeps up until you move it')}
      ${check('calm', 'Less motion', 'No shake, softer flashes')}</div>
      <div class="row"><button class="big hot" id="s-ok">Done</button><button class="big" id="s-reset">Clear medals</button></div>`,
    );
    for (const k of ['music', 'sfx', 'previews', 'follow', 'calm'] as (keyof Settings)[]) {
      const el = $<HTMLInputElement>(`s-${k}`);
      el.oninput = () => {
        Object.assign(s, { [k]: el.type === 'range' ? Number(el.value) : el.checked });
        this.game.applySettings();
        save.write();
      };
      if (k === 'sfx') el.onchange = () => this.game.sound.ui('medal');
    }
    $('s-ok').onclick = () => this.close();
    const reset = $('s-reset');
    reset.onclick = () => {
      if (reset.dataset.sure) { save.reset(); reset.textContent = 'Medals cleared'; } else { reset.dataset.sure = '1'; reset.textContent = 'Tap again to clear'; }
    };
  }
}
