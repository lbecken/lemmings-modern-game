import '@fontsource/mochiy-pop-one/latin-400.css';
import '@fontsource/zen-maru-gothic/latin-500.css';
import '@fontsource/zen-maru-gothic/latin-700.css';
import './ui/style.css';
import { Game } from './game/game';
import { bindInput } from './input/input';
import { UI } from './ui/ui';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
try {
  const game = new Game(canvas);
  const ui = new UI(game);
  bindInput(game, () => ui.menu());
  addEventListener('pointerdown', () => game.sound.unlock(), { capture: true });
  addEventListener('keydown', () => game.sound.unlock(), { capture: true });
  ui.title();
  const loop = (now: number) => {
    game.frame(now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  document.getElementById('boot')?.remove();
  if (import.meta.env.DEV) Object.assign(window, { game, ui });
} catch (e) {
  console.error(e);
  document.getElementById('boot')!.textContent = 'This game needs WebGL2. Try a current version of Chrome, Edge, Firefox or Safari.';
}
