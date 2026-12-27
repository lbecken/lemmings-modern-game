import type { Game } from '../game/game';

/** Mouse, touch and keyboard. Everything ends up as a call on the game. */
export function bindInput(game: Game, menu: () => void): void {
  const c = game.canvas;
  const touches = new Map<number, { x: number; y: number }>();
  let start: { x: number; y: number; id: number } | null = null;
  let dragging = false;
  let pinch = 0;

  const at = (e: PointerEvent | WheelEvent) => {
    const r = c.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const spread = () => {
    const [a, b] = [...touches.values()];
    return a && b ? { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;
  };

  c.addEventListener('pointerdown', (e) => {
    c.setPointerCapture(e.pointerId);
    const p = at(e);
    touches.set(e.pointerId, p);
    if (touches.size === 2) {
      pinch = spread()!.d;
      dragging = true;
      game.setPointer(null);
      return;
    }
    start = { ...p, id: e.pointerId };
    dragging = false;
    game.setPointer({ ...p, touch: e.pointerType === 'touch' });
  });
  c.addEventListener('pointermove', (e) => {
    const p = at(e);
    const old = touches.get(e.pointerId);
    if (old) touches.set(e.pointerId, p);
    if (touches.size === 2) {
      const s = spread()!;
      if (pinch > 0) game.view.zoomAt(s.x, s.y, s.d / pinch);
      if (old) game.view.pan((p.x - old.x) / 2, (p.y - old.y) / 2);
      pinch = s.d;
      return;
    }
    if (start && old && e.pointerId === start.id) {
      const far = Math.hypot(p.x - start.x, p.y - start.y);
      // A drag that begins on a lantern is aiming; anywhere else it moves the view.
      if (!dragging && far > 8 && game.hover === null) dragging = true;
      if (dragging) {
        game.view.pan(p.x - old.x, p.y - old.y);
        game.setPointer(null);
        return;
      }
    }
    game.setPointer({ ...p, touch: e.pointerType === 'touch' });
  });
  const up = (e: PointerEvent) => {
    const p = at(e);
    touches.delete(e.pointerId);
    if (start?.id === e.pointerId) {
      if (!dragging && e.type === 'pointerup' && e.button === 0) {
        game.setPointer({ ...p, touch: e.pointerType === 'touch' });
        game.act();
      }
      start = null;
    }
    if (touches.size === 0) {
      dragging = false;
      pinch = 0;
      game.setPointer(e.pointerType === 'touch' ? null : { ...p, touch: false });
    }
  };
  c.addEventListener('pointerup', up);
  c.addEventListener('pointercancel', up);
  c.addEventListener('pointerleave', (e) => {
    if (!touches.size && e.pointerType !== 'touch') game.setPointer(null);
  });
  c.addEventListener('contextmenu', (e) => e.preventDefault());
  c.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = at(e);
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) game.view.pan(-e.deltaX, 0);
    else game.view.zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)));
  }, { passive: false });

  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') return menu();
    if (game.held || game.mode === 'demo') return;
    const el = document.activeElement;
    if (el instanceof HTMLInputElement) return;
    const n = Number(e.key);
    if (n >= 1 && n <= 9) {
      const j = game.available[n - 1];
      if (j) game.selectJob(j);
      return;
    }
    const pan = 26;
    const keys: Record<string, () => void> = {
      ' ': () => !e.repeat && game.togglePause(),
      f: () => !e.repeat && game.cycleSpeed(),
      r: () => !e.repeat && game.restart(),
      z: () => !e.repeat && game.holdRewind(true),
      t: () => !e.repeat && game.turnBack(),
      '.': () => game.stepOnce(),
      ',': () => { game.paused = true; game.seek(game.timeline.tick - 1); },
      ArrowLeft: () => game.view.pan(pan, 0),
      ArrowRight: () => game.view.pan(-pan, 0),
      ArrowUp: () => game.view.pan(0, pan),
      ArrowDown: () => game.view.pan(0, -pan),
      a: () => game.view.pan(pan, 0),
      d: () => game.view.pan(-pan, 0),
    };
    const run = keys[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!run) return;
    e.preventDefault();
    if (e.key === ' ' && el instanceof HTMLElement) el.blur();
    run();
  });
  addEventListener('keyup', (e) => {
    if (e.key.toLowerCase() === 'z') game.holdRewind(false);
  });
  addEventListener('blur', () => game.holdRewind(false));
}
