import type { Job } from '../sim/types';

const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

export const JOB_ICON: Record<Job, string> = {
  climber: svg('<path d="M19 3v18M11 20V6M6.5 10.5 11 6l4 4.5"/>'),
  drifter: svg('<path d="M3.5 11a8.5 8.5 0 0 1 17 0zM3.5 11 12 20.5 20.5 11M12 11v9.5"/>'),
  beacon: svg('<circle cx="12" cy="12" r="3.6" fill="currentColor"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"/>'),
  bridger: svg('<path d="M3 20h5v-5h5v-5h5V5h3.5"/>'),
  tunneler: svg('<path d="M3 12h13M12 7.5l4.5 4.5-4.5 4.5M21 4v16"/>'),
  carver: svg('<path d="M5 5l12 12M17 9.5V17H9.5M4 21h17"/>'),
  delver: svg('<path d="M12 3v13M7 11.5l5 5 5-5M4 21h16"/>'),
  bouncer: svg('<path d="M5 21h14M7 17.5h10M8 14l8-0M12 10V3M8.5 6 12 2.8 15.5 6"/>'),
  popper: svg('<path d="M12 2.5l2 6 5.5-3-2.6 5.6 5.1 2-5.7 1.6 2 5.8-5-3.4L10 21.5l-.8-6L3 16.5l4-4.3L2.8 8l6.1.6z"/>'),
};

export const ICON = {
  pause: svg('<path d="M8 5v14M16 5v14"/>'),
  play: svg('<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>'),
  rewind: svg('<path d="M11 6l-7 6 7 6zM20 6l-7 6 7 6z" fill="currentColor"/>'),
  fast: svg('<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z" fill="currentColor"/>'),
  restart: svg('<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4 3.5v4.5h4.5"/>'),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  rush: svg('<path d="M12 3v9M8 8.5l4 4 4-4M6 16h12M8 20.5h8"/>'),
  dark: svg('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" fill="currentColor"/>'),
  lamp: svg('<path d="M12 2.5v4M8.5 6.5h7M9 18.5h6"/><path d="M12 6.5c5.5 0 5.5 12 0 12s-5.5-12 0-12z" fill="currentColor"/>'),
  turn: svg('<path d="M5.2 8.2A8 8 0 1 1 4 12M4.6 3.8v4.6h4.6M12 7.5V12l3 2.2"/>'),
  finale: svg('<path d="M12 13v8M12 13C12 8 8 7 5 8M12 13c0-5 4-6 7-5M12 13c0-4-1-7-4-9M12 13c0-4 1-7 4-9"/>'),
};

export const JOB_INFO: Record<Job, { name: string; text: string }> = {
  climber: { name: 'Climber', text: 'Scales walls from now on. An overhang knocks it off.' },
  drifter: { name: 'Drifter', text: 'Floats down from any height. Rising air lifts it.' },
  beacon: { name: 'Beacon', text: 'Stands still, turns the others round and lights up glimmerstone. Tap to call it back.' },
  bridger: { name: 'Bridger', text: 'Lays twelve planks, up and forwards. The last three ring.' },
  tunneler: { name: 'Tunneler', text: 'Digs straight ahead until it is through.' },
  carver: { name: 'Carver', text: 'Cuts a ramp downwards that others can walk.' },
  delver: { name: 'Delver', text: 'Digs straight down.' },
  bouncer: { name: 'Bouncer', text: 'Stretches its wings tight and throws everyone who steps or falls on them. Tap to call it back.' },
  popper: { name: 'Popper', text: 'Goes off after a moment and takes a round bite out of the ground. It is lost.' },
};
