import type { Cue } from '../sim/script';

/** A known winning playthrough for every level. */
export const SOLUTIONS: Record<string, Cue[]> = {
  'fern-1': [{ id: 0, job: 'delver', x: 220, dir: 1 }],
  'fern-2': [
    { id: 0, job: 'bridger', x: 206, dir: 1 },
    { id: 0, job: 'bridger', x: 362, dir: 1, state: 'walk' },
  ],
  'fern-3': [
    { id: 1, job: 'beacon', x: 150, dir: 1 },
    { id: 0, job: 'bridger', x: 256, dir: 1 },
    { id: 1, job: 'recall', t: 520 },
  ],
  'fern-4': [
    { id: 1, job: 'beacon', x: 170, dir: 1 },
    { id: 0, job: 'carver', x: 230, dir: 1 },
    { id: 1, job: 'recall', t: 700 },
  ],
  'fern-5': [
    { id: 0, job: 'climber' },
    { id: 0, job: 'tunneler', x: 352, dir: -1, y: [160, 166] },
    { id: 1, job: 'bridger', x: 224, dir: 1, t: 1000 },
    { id: 2, job: 'tunneler', x: 464, dir: 1 },
  ],
  'kiln-1': [{ id: 0, job: 'bouncer', x: 218, dir: 1 }],
  'kiln-2': [
    { id: 0, job: 'drifter', state: 'fall' },
    { id: 0, job: 'bouncer', state: 'drift' },
  ],
  'kiln-3': [
    { id: 0, job: 'drifter' },
    { id: 0, job: 'carver', x: 458, dir: -1, y: [140, 150] },
    { id: 1, job: 'tunneler', x: 468, dir: 1, y: [140, 150] },
  ],
  'kiln-4': [
    { id: 0, job: 'popper', x: 301, dir: 1 },
    { id: 1, job: 'popper', x: 485, dir: 1, y: [204, 208] },
  ],
  'glimmer-1': [{ id: 0, job: 'beacon', x: 240, dir: 1 }],
  'glimmer-2': [
    { id: 0, job: 'beacon', x: 424, dir: 1, y: [170, 174] },
    { id: 0, job: 'recall', t: 1100 },
  ],
  'glimmer-3': [
    { id: 0, job: 'bouncer', x: 203, dir: 1 },
    { id: 1, job: 'beacon', state: 'flight' },
  ],
  'yester-1': [
    { id: 0, job: 'popper', x: 315, dir: 1 },
    { id: 0, job: 'turnback', t: 620 },
  ],
  'yester-2': [
    { id: 0, job: 'beacon', x: 282, dir: -1, y: [170, 174] },
    { id: 1, job: 'beacon', x: 376, dir: 1, y: [198, 202] },
    { id: 0, job: 'recall', t: 760 },
    { id: 1, job: 'recall', t: 1020 },
  ],
  'yester-3': [
    { id: 0, job: 'beacon', x: 254, dir: 1 },
    { id: 0, job: 'turnback', t: 700 },
  ],
  'yester-4': [
    { id: 1, job: 'beacon', x: 208, dir: 1 },
    { id: 0, job: 'bridger', x: 316, dir: 1 },
    { id: 0, job: 'turnback', t: 760 },
  ],
  'yester-5': [
    { id: 0, job: 'drifter' },
    { id: 0, job: 'delver', x: 160, dir: -1 },
    { id: 0, job: 'bridger', x: 116, dir: 1, y: [186, 192] },
    { id: 0, job: 'turnback', t: 1000 },
  ],
  'yester-6': [
    { id: 0, job: 'beacon', x: 200, dir: 1 },
    { id: 0, job: 'turnback', t: 700 },
    { id: 0, job: 'beacon', x: 274, dir: 1, t: 800 },
    { id: 0, job: 'turnback', t: 1400 },
  ],
  'yester-7': [{ id: 0, job: 'bouncer', x: 204, dir: 1 }],
  'yester-8': [
    { id: 2, job: 'bridger', x: 376, dir: 1 },
    { id: 0, job: 'turnback', t: 700 },
  ],
  'yester-9': [
    { id: 0, job: 'delver', x: 110, dir: -1 },
    { id: 0, job: 'turnback', t: 900 },
  ],
  'yester-10': [
    { id: 0, job: 'beacon', x: 280, dir: 1, y: [194, 198], t: 560 },
    { id: 0, job: 'turnback', t: 860 },
  ],
  'yester-11': [
    { id: 0, job: 'beacon', state: 'wait' },
    { id: 1, job: 'beacon', state: 'wait' },
  ],
  'yester-12': [
    { id: 0, job: 'beacon', x: 194, dir: 1 },
    { id: 0, job: 'turnback', t: 330 },
    { id: 0, job: 'bridger', x: 298, dir: 1 },
    { id: 0, job: 'popper', x: 445, dir: 1, y: [170, 174] },
    { id: 0, job: 'turnback', t: 960 },
  ],
};
